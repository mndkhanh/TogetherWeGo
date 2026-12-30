/**
 * In-app notifications (the bell): users/{uid}/notifications/{id}, written here only, read and
 * marked read by their owner. Each change that matters to someone else gets one per person it
 * affects, never to whoever made the change. Payments also email both sides ("the money
 * arrived"), so nobody has to ask "did you get it?".
 *
 * Triggers can run twice for one change: a notification's id comes from the event, and the
 * email goes only when that notification is first created, so nothing arrives twice.
 */
import { getAuth } from "firebase-admin/auth"
import { FieldValue, getFirestore, type DocumentData } from "firebase-admin/firestore"
import { logger } from "firebase-functions"

import { sendPaid, type Paid } from "./mail.js"
import { expenseShares, formatVnd } from "../../src/shared/money.js"

export type NotificationKind =
  | "expense-added"
  | "expense-changed"
  | "expense-deleted"
  | "expense-restored"
  | "reminder"
  | "paid"
  | "payment-removed"
  /** The assistant's note on last month (insights.ts); groupId is "", it opens My money. */
  | "insight"

export interface Notice {
  kind: NotificationKind
  groupId: string
  /** Who did it: a member's uid, or "auto" for the weekly reminder. */
  by: string
  title: string
  body: string
  /** Which tab of the group it's about. */
  tab: "expenses" | "balances"
}

/** Creates the notification unless it's already there. True when it was new. */
export async function deliver(uid: string, id: string, notice: Notice): Promise<boolean> {
  try {
    await getFirestore()
      .doc(`users/${uid}/notifications/${id}`)
      .create({ ...notice, createdAt: FieldValue.serverTimestamp(), readAt: null })
    return true
  } catch (err) {
    // ALREADY_EXISTS: this event was handled before.
    if ((err as { code?: number }).code === 6) return false
    throw err
  }
}

interface GroupInfo {
  name: string
  members: Set<string>
  names: Map<string, string>
}

async function groupInfo(groupId: string): Promise<GroupInfo> {
  const group = getFirestore().doc(`groups/${groupId}`)
  const [g, members] = await Promise.all([group.get(), group.collection("members").get()])
  return {
    name: String(g.get("name") ?? "your group"),
    members: new Set((g.get("memberIds") as string[] | undefined) ?? []),
    names: new Map(members.docs.map((m) => [m.id, String(m.get("name") ?? "Someone")])),
  }
}

const people = (d?: DocumentData) =>
  d
    ? new Set<string>([d.paidBy as string, ...((d.participants as string[]) ?? [])])
    : new Set<string>()

const sharesOf = (d: DocumentData) =>
  expenseShares({
    amount: d.amount,
    paidBy: d.paidBy,
    participants: d.participants,
    weights: d.weights ?? null,
  })

/** "your share 150.000 ₫", or "you paid 90.000 ₫" for a payer who isn't in the split. */
function shareLine(d: DocumentData, uid: string): string {
  const share = sharesOf(d).get(uid)
  if (share !== undefined) return `your share ${formatVnd(share)}`
  return `you paid ${formatVnd(d.amount)}`
}

const sameTime = (a: unknown, b: unknown) =>
  (a as { isEqual?: (o: unknown) => boolean } | undefined)?.isEqual?.(b) ?? a === b

/** Called by the balance triggers for every change to an expense, payment or bank transfer. */
export async function notifyChange(
  collection: string,
  groupId: string,
  eventId: string,
  before: DocumentData | undefined,
  after: DocumentData | undefined,
) {
  if (collection === "expenses") return notifyExpense(groupId, eventId, before, after)
  if (collection === "payments") return notifyPayment(groupId, eventId, before, after)
  if (collection === "settlements") return notifySettlement(groupId, eventId, before, after)
}

async function notifyExpense(
  groupId: string,
  eventId: string,
  before: DocumentData | undefined,
  after: DocumentData | undefined,
) {
  if (!after) return // Expenses are only marked deleted, never erased.
  let kind: NotificationKind
  let by: string | undefined
  if (!before) {
    if (after.deletedBy) return
    kind = "expense-added"
    by = after.createdBy
  } else if (!before.deletedBy && after.deletedBy) {
    kind = "expense-deleted"
    by = after.deletedBy
  } else if (before.deletedBy && !after.deletedBy) {
    kind = "expense-restored"
    by = after.editedBy
  } else if (!after.deletedBy && after.editedAt && !sameTime(before.editedAt, after.editedAt)) {
    kind = "expense-changed"
    by = after.editedBy
  } else {
    return
  }
  if (!by) return

  const info = await groupInfo(groupId)
  const who = info.names.get(by) ?? "Someone"
  const what = String(after.description)
  const affected = new Set([...people(before), ...people(after)])
  const verb = {
    "expense-added": "added",
    "expense-changed": "changed",
    "expense-deleted": "deleted",
    "expense-restored": "brought back",
  }[kind as "expense-added"]

  await Promise.all(
    [...affected]
      .filter((uid) => uid !== by && info.members.has(uid))
      .map((uid) => {
        const inIt = people(after).has(uid)
        const detail =
          kind === "expense-deleted"
            ? `${formatVnd(after.amount)} no longer counts`
            : kind === "expense-changed" && !inIt
              ? "you're no longer in it"
              : kind === "expense-changed"
                ? `now ${shareLine(after, uid)}`
                : shareLine(after, uid)
        return deliver(uid, eventId, {
          kind,
          groupId,
          by,
          title: `${who} ${verb} ${what}`,
          body: `${info.name} · ${detail}`,
          tab: "expenses",
        })
      }),
  )
}

/** Cash payments: recorded (or removed) by the person who got the money. */
async function notifyPayment(
  groupId: string,
  eventId: string,
  before: DocumentData | undefined,
  after: DocumentData | undefined,
) {
  const p = after ?? before
  if (!p || (before && after)) return
  const by = String(p.createdBy)
  const info = await groupInfo(groupId)
  const payee = info.names.get(String(p.to)) ?? "Someone"
  const payer = String(p.from)
  if (payer === by || !info.members.has(payer)) return
  const amount = formatVnd(p.amount)

  if (after) {
    const fresh = await deliver(payer, eventId, {
      kind: "paid",
      groupId,
      by,
      title: `${payee} recorded your cash payment`,
      body: `${info.name} · ${amount} ✓`,
      tab: "balances",
    })
    if (fresh) {
      await email(payer, {
        role: "payer",
        recipientName: info.names.get(payer) ?? "there",
        otherName: payee,
        groupName: info.name,
        groupId,
        amount: p.amount,
        how: "cash",
      })
    }
  } else {
    await deliver(payer, eventId, {
      kind: "payment-removed",
      groupId,
      by,
      title: `${payee} removed a cash payment`,
      body: `${info.name} · ${amount} no longer counts`,
      tab: "balances",
    })
  }
}

/** Bank transfers, once confirmed: by the bank (SePay, both sides told) or by the payee. */
async function notifySettlement(
  groupId: string,
  eventId: string,
  before: DocumentData | undefined,
  after: DocumentData | undefined,
) {
  if (!after || after.status !== "confirmed" || before?.status === "confirmed") return
  const info = await groupInfo(groupId)
  const payer = String(after.from)
  const payee = String(after.to)
  const amount: number = after.paidAmount ?? after.amount
  const byBank = after.via !== "payee"
  const nameOf = (uid: string) => info.names.get(uid) ?? "Someone"

  const tell = async (uid: string, role: Paid["role"]) => {
    if (!info.members.has(uid)) return
    const other = role === "payer" ? nameOf(payee) : nameOf(payer)
    const fresh = await deliver(uid, eventId, {
      kind: "paid",
      groupId,
      by: byBank ? "bank" : payee,
      title: role === "payee" ? `${other} paid you` : `${other} got your bank transfer`,
      body: `${info.name} · ${formatVnd(amount)} ✓`,
      tab: "balances",
    })
    if (fresh) {
      await email(uid, {
        role,
        recipientName: nameOf(uid),
        otherName: other,
        groupName: info.name,
        groupId,
        amount,
        how: byBank ? "bank" : "confirmed",
      })
    }
  }
  // The payee confirming by hand already knows; the bank telling us is news to both.
  await Promise.all([tell(payer, "payer"), ...(byBank ? [tell(payee, "payee")] : [])])
}

/** One failed email mustn't undo the rest: logged, not thrown. */
async function email(uid: string, p: Omit<Paid, "to">) {
  try {
    const user = await getAuth().getUser(uid)
    if (user.email) await sendPaid({ ...p, to: user.email })
  } catch (err) {
    logger.error("Payment email failed", { groupId: p.groupId, error: String(err) })
  }
}
