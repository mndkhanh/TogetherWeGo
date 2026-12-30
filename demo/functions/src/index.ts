/**
 * The demo's only server code: bank accounts, bank-transfer payments and the SePay webhook.
 * Everything else talks to Firestore directly under its security rules.
 *
 *   paymentAccounts/{uid}                         your bank account and SePay key hash (you read it)
 *   groups/{g}/settlements/{s}                    a bank-transfer payment (members read it)
 *   groups/{g}/settlements/{s}/private/bank       where to send it (only payer and payee read it)
 *   paymentCodes/{code}                           code => settlement, for the webhook (server only)
 *   sepayTransfers/{uid}_{sepayId}                every transfer SePay told us about (owner reads)
 *   groups/{g}/summary/balances                   running balances, so pages needn't read all history
 *   groups/{g}/reminders/{debtor}_{creditor}      reminder emails sent about a debt (members read it)
 *
 * The functions below are the only writers of these documents.
 */
import { createHash, randomBytes, randomInt } from "node:crypto"

import { initializeApp } from "firebase-admin/app"
import { getAuth } from "firebase-admin/auth"
import {
  FieldValue,
  getFirestore,
  Timestamp,
  type DocumentData,
  type Transaction,
} from "firebase-admin/firestore"
import { setGlobalOptions } from "firebase-functions/v2"
import { onDocumentWritten } from "firebase-functions/v2/firestore"
import { HttpsError, onCall, onRequest, type CallableRequest } from "firebase-functions/v2/https"
import { onSchedule } from "firebase-functions/v2/scheduler"
import { logger } from "firebase-functions"
import { z } from "zod"

import { inEmulator, mailSecrets, sendReminder } from "./mail.js"
import { deliver, notifyChange } from "./notify.js"
export { assistant } from "./assistant.js"
export { listAiAccess, setAiAccess } from "./admin.js"
export { monthInsight, monthlyInsights, runInsightsNow } from "./insights.js"
import { bankByBin } from "../../src/shared/banks.js"
import { expenseShares, formatVnd, netBalances, simplifyDebts } from "../../src/shared/money.js"
import { autoReminderDue, manualReminderAllowed, MIN_REMINDER } from "../../src/shared/reminders.js"
import {
  findPaymentCodes,
  PAYMENT_CODE_ALPHABET,
  PAYMENT_CODE_LENGTH,
  PAYMENT_CODE_PREFIX,
} from "../../src/shared/payment-code.js"

initializeApp()
const db = getFirestore()

setGlobalOptions({ region: "asia-southeast1", maxInstances: 5 })

const MAX_AMOUNT = 10_000_000_000

// ---------- Helpers ----------

function signedIn(request: CallableRequest): string {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.")
  return uid
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) {
    throw new HttpsError("invalid-argument", result.error.issues[0]?.message ?? "Invalid input.")
  }
  return result.data
}

async function isMember(groupId: string, uid: string): Promise<boolean> {
  return (await db.doc(`groups/${groupId}/members/${uid}`).get()).exists
}

function hashSepayKey(key: string): string {
  return createHash("sha256").update(key).digest("hex")
}

function newPaymentCode(): string {
  let code = PAYMENT_CODE_PREFIX
  for (let i = 0; i < PAYMENT_CODE_LENGTH; i++) {
    code += PAYMENT_CODE_ALPHABET[randomInt(PAYMENT_CODE_ALPHABET.length)]
  }
  return code
}

// ---------- Bank account ----------

const bankAccountSchema = z.object({
  bankBin: z.string().refine((bin) => bankByBin(bin) !== undefined, "Choose a bank from the list."),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4,25}$/, "Account numbers are 4 to 25 letters and digits."),
  holderName: z
    .string()
    .trim()
    .min(2, "Enter the name on the account.")
    .max(60)
    // Banks show holder names in capitals without accents, and so does the QR code.
    .regex(/^[A-Za-z ]+$/, "Write the name without accents, as your bank shows it."),
})

/** Saves where people pay you. Moving to another account turns SePay off: its key was for the old one. */
export const savePaymentAccount = onCall(async (request) => {
  const uid = signedIn(request)
  const input = parse(bankAccountSchema, request.data)
  const ref = db.doc(`paymentAccounts/${uid}`)
  return db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data()
    const moved =
      current?.bankBin !== input.bankBin || current?.accountNumber !== input.accountNumber
    tx.set(
      ref,
      {
        bankBin: input.bankBin,
        accountNumber: input.accountNumber,
        holderName: input.holderName.toUpperCase(),
        updatedAt: FieldValue.serverTimestamp(),
        ...(moved || !current ? { sepay: null } : {}),
      },
      { merge: true },
    )
    return { sepayTurnedOff: Boolean(moved && current?.sepay) }
  })
})

/** Payments already confirmed keep their record; new ones can't be made to you. */
export const removePaymentAccount = onCall(async (request) => {
  const uid = signedIn(request)
  await db.doc(`paymentAccounts/${uid}`).delete()
  return {}
})

// ---------- SePay key ----------

/**
 * A new webhook key for your SePay account. Returned once; only its hash is kept. Making a new
 * one replaces the old, which stops working straight away.
 */
export const createSepayKey = onCall(async (request) => {
  const uid = signedIn(request)
  const ref = db.doc(`paymentAccounts/${uid}`)
  const account = (await ref.get()).data()
  if (!account) throw new HttpsError("failed-precondition", "Save your bank account first.")
  if (!bankByBin(account.bankBin)?.sepay) {
    throw new HttpsError("failed-precondition", "SePay can't watch accounts at this bank yet.")
  }
  const key = `twg_${randomBytes(32).toString("base64url")}`
  await ref.update({
    sepay: {
      keyHash: hashSepayKey(key),
      keyHint: key.slice(-4),
      connectedAt: FieldValue.serverTimestamp(),
      lastEventAt: null,
    },
  })
  return { apiKey: key }
})

export const disableSepay = onCall(async (request) => {
  const uid = signedIn(request)
  await db.doc(`paymentAccounts/${uid}`).update({ sepay: null })
  return {}
})

// ---------- Paying by bank transfer ----------

const startSchema = z.object({
  groupId: z.string().min(1).max(64),
  to: z.string().min(1).max(128),
  amount: z.number().int().positive().max(MAX_AMOUNT),
})

/**
 * Starts a bank-transfer payment from you to someone in the group: a payment code for the
 * transfer note, and their bank details, which only the two of you can read.
 */
export const startSettlement = onCall(async (request) => {
  const uid = signedIn(request)
  const { groupId, to, amount } = parse(startSchema, request.data)
  if (to === uid) throw new HttpsError("invalid-argument", "You can't pay yourself.")
  const [payerIn, payeeIn] = await Promise.all([isMember(groupId, uid), isMember(groupId, to)])
  if (!payerIn || !payeeIn)
    throw new HttpsError("permission-denied", "You're not both in this group.")

  // Only for money you owe them, so joining a group isn't a way to collect everyone's bank
  // details. Same sums the app shows (src/shared/money.ts).
  const owed = await owedBetween(groupId, uid, to)
  if (owed === 0) {
    throw new HttpsError("failed-precondition", "You don't owe them anything right now.")
  }
  if (amount > owed) {
    throw new HttpsError("invalid-argument", "That's more than you owe them.")
  }

  // One payment in progress per pair: show that one again rather than piling up new ones.
  const existing = await db
    .collection(`groups/${groupId}/settlements`)
    .where("from", "==", uid)
    .where("to", "==", to)
    .where("status", "==", "pending")
    .limit(1)
    .get()
  if (!existing.empty) return { settlementId: existing.docs[0]!.id }

  const account = (await db.doc(`paymentAccounts/${to}`).get()).data()
  if (!account) {
    throw new HttpsError("failed-precondition", "They haven't added a bank account yet.")
  }

  const settlement = db.collection(`groups/${groupId}/settlements`).doc()
  // A code is unique for good: retry on the (very unlikely) clash.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newPaymentCode()
    try {
      await db.runTransaction(async (tx) => {
        const codeRef = db.doc(`paymentCodes/${code}`)
        if ((await tx.get(codeRef)).exists) throw new Error("code-taken")
        tx.create(codeRef, { groupId, settlementId: settlement.id, to })
        tx.create(settlement, {
          from: uid,
          to,
          amount,
          code,
          status: "pending",
          via: null,
          paidAmount: null,
          createdAt: FieldValue.serverTimestamp(),
          confirmedAt: null,
        })
        tx.create(settlement.collection("private").doc("bank"), {
          from: uid,
          to,
          bankBin: account.bankBin,
          accountNumber: account.accountNumber,
          holderName: account.holderName,
        })
      })
      return { settlementId: settlement.id }
    } catch (e) {
      if ((e as Error).message !== "code-taken") throw e
    }
  }
  throw new HttpsError("internal", "Couldn't make a payment code. Try again.")
})

/**
 * What `from` owes `to` in the group's settle-up plan right now; 0 if nothing. Counted afresh
 * from the whole history (not the stored balances, which can lag a second behind), and the
 * stored balances are refreshed on the way.
 */
async function owedBetween(groupId: string, from: string, to: string): Promise<number> {
  const net = await recomputeBalances(groupId)
  return simplifyDebts(net).find((t) => t.from === from && t.to === to)?.amount ?? 0
}

// ---------- Running balances ----------

/**
 * groups/{g}/summary/balances: each member's net balance (+ the group owes them) and their
 * share of all spending, plus a few counts. Pages read this one document instead of the
 * group's whole history. It's recounted from scratch whenever an expense, payment or
 * confirmed bank transfer changes, so it can't drift.
 *
 * Two recounts can overlap. Each one notes when it read the history (`readTime`, the oldest of
 * its three reads), and only replaces a recount that read earlier: the last change's recount
 * reads after that change, so it always wins.
 */
async function recomputeBalances(groupId: string): Promise<Map<string, number>> {
  const group = db.doc(`groups/${groupId}`)
  const [expenses, payments, settlements] = await Promise.all([
    group.collection("expenses").get(),
    group.collection("payments").get(),
    group.collection("settlements").where("status", "==", "confirmed").get(),
  ])
  const readTime = [expenses.readTime, payments.readTime, settlements.readTime].reduce((a, b) =>
    a.toMillis() <= b.toMillis() ? a : b,
  )
  // Deleted expenses stay in the group's history but count for nothing.
  const live = expenses.docs.filter((d) => !d.get("deletedAt"))
  const asExpenses = live.map((d) => {
    const e = d.data()
    return {
      amount: e.amount as number,
      paidBy: e.paidBy as string,
      participants: e.participants as string[],
      weights: (e.weights as number[] | undefined) ?? null,
    }
  })
  const net = netBalances(asExpenses, [
    ...payments.docs.map((d) => {
      const p = d.data()
      return { from: p.from, to: p.to, amount: p.amount }
    }),
    ...settlements.docs.map((d) => {
      const s = d.data()
      return { from: s.from, to: s.to, amount: s.paidAmount ?? s.amount }
    }),
  ])
  const spent = new Map<string, number>()
  for (const e of asExpenses) {
    for (const [who, share] of expenseShares(e)) spent.set(who, (spent.get(who) ?? 0) + share)
  }

  const ref = group.collection("summary").doc("balances")
  await db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data()
    const seen = current?.readTime as Timestamp | undefined
    if (seen && seen.toMillis() >= readTime.toMillis()) return
    tx.set(ref, {
      net: Object.fromEntries([...net].filter(([, v]) => v !== 0)),
      spent: Object.fromEntries(spent),
      expenseCount: live.length,
      paymentCount: payments.size + settlements.size,
      readTime,
      updatedAt: FieldValue.serverTimestamp(),
    })
  })
  return net
}

/** Who made a change, for "new since your last visit"; null when it can't be told. */
function changedBy(before: DocumentData | undefined, after: DocumentData | undefined) {
  if (after?.status === "confirmed" && before?.status !== "confirmed") {
    return after.via === "payee" ? (after.to as string) : null
  }
  // Deleting only marks the expense, saying who. (Bringing it back sets editedBy.)
  if (after?.deletedBy && !before?.deletedBy) return after.deletedBy as string
  return ((after?.editedBy ?? (after ?? before)?.createdBy) as string | undefined) ?? null
}

/** The latest change to the group's money, kept apart from the recount (never goes backwards). */
async function noteChange(groupId: string, by: string | null, at: Timestamp) {
  const ref = db.doc(`groups/${groupId}/summary/activity`)
  await db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data()
    const last = current?.at as Timestamp | undefined
    if (last && last.toMillis() >= at.toMillis()) return
    tx.set(ref, { at, by })
  })
}

const onMoneyChange = (collection: string) =>
  onDocumentWritten(
    // Payments email both sides when the money arrives (notify.ts).
    { document: `groups/{groupId}/${collection}/{docId}`, secrets: mailSecrets },
    async (event) => {
      const before = event.data?.before.data()
      const after = event.data?.after.data()
      // Bank transfers count once confirmed; starting or cancelling one changes nothing.
      if (collection === "settlements") {
        const counted = (d?: DocumentData) =>
          d?.status === "confirmed" ? `${d.from}>${d.to}:${d.paidAmount ?? d.amount}` : null
        if (counted(before) === counted(after)) return
      }
      const groupId = event.params.groupId
      // The group itself may be gone (nothing deletes groups today, but don't recreate one).
      if (!(await db.doc(`groups/${groupId}`).get()).exists) return
      await Promise.all([
        recomputeBalances(groupId),
        noteChange(
          groupId,
          changedBy(before, after),
          // The write's own commit time: exact, so two quick changes keep their order.
          event.data?.after.updateTime ?? Timestamp.fromDate(new Date(event.time)),
        ),
        // The bell and payment emails mustn't hold up or undo the recount.
        notifyChange(collection, groupId, event.id, before, after).catch((err: unknown) =>
          logger.error("Notifications failed", { groupId, collection, error: String(err) }),
        ),
      ])
    },
  )

export const balancesOnExpense = onMoneyChange("expenses")
export const balancesOnPayment = onMoneyChange("payments")
export const balancesOnSettlement = onMoneyChange("settlements")

/**
 * For groups whose balances were never stored (they had no changes since this was added): any
 * member can ask for a count. Cheap to refuse when it's already there.
 */
export const refreshBalances = onCall(async (request) => {
  const uid = signedIn(request)
  const { groupId } = parse(z.object({ groupId: z.string().min(1).max(64) }), request.data)
  if (!(await isMember(groupId, uid))) {
    throw new HttpsError("permission-denied", "You're not in this group.")
  }
  if (!(await db.doc(`groups/${groupId}/summary/balances`).get()).exists) {
    await recomputeBalances(groupId)
  }
  return {}
})

// ---------- Reminder emails ----------
// Everyone who owes money gets them: there's no opting out. What keeps them fair is the limits
// (real debts of 1.000 ₫ or more, once a day by hand, once a week automatically).

/** Emails `debtor` that they owe `creditor` `amount` in the group. */
async function emailReminder(
  groupId: string,
  debtor: string,
  creditor: string,
  amount: number,
  automatic: boolean,
) {
  const group = db.doc(`groups/${groupId}`)
  const [groupDoc, debtorDoc, creditorDoc, account, expenses, user] = await Promise.all([
    group.get(),
    group.collection("members").doc(debtor).get(),
    group.collection("members").doc(creditor).get(),
    db.doc(`paymentAccounts/${creditor}`).get(),
    // Few per person; sorted here rather than needing another index.
    group.collection("expenses").where("participants", "array-contains", debtor).get(),
    getAuth().getUser(debtor),
  ])
  if (!user.email) throw new HttpsError("failed-precondition", "They have no email address.")
  const recent = expenses.docs
    .map((d) => d.data())
    .filter((e) => !e.deletedAt)
    .sort((a, b) => String(b.spentOn).localeCompare(String(a.spentOn)))
    .slice(0, 3)
    .map((e) => ({
      description: String(e.description),
      spentOn: String(e.spentOn),
      share:
        expenseShares({
          amount: e.amount,
          paidBy: e.paidBy,
          participants: e.participants,
          weights: e.weights ?? null,
        }).get(debtor) ?? 0,
    }))
  const creditorName = String(creditorDoc.get("name") ?? "A friend")
  const groupName = String(groupDoc.get("name") ?? "your group")
  await sendReminder({
    to: user.email,
    debtorName: String(debtorDoc.get("name") ?? "there"),
    creditorName,
    groupName,
    groupId,
    creditorId: creditor,
    amount,
    recent,
    canPayByBank: account.exists,
    automatic,
  })
  // And on the bell, in case the email goes unread.
  await deliver(debtor, `reminder-${groupId}-${creditor}-${Date.now()}`, {
    kind: "reminder",
    groupId,
    by: automatic ? "auto" : creditor,
    title: automatic ? `Reminder: you owe ${creditorName}` : `${creditorName} reminded you`,
    body: `${groupName} · you owe ${formatVnd(amount)}`,
    tab: "balances",
  })
}

const reminderRef = (groupId: string, debtor: string, creditor: string) =>
  db.doc(`groups/${groupId}/reminders/${debtor}_${creditor}`)

/**
 * You remind someone who owes you, by email. Only for what the group's settle-up plan says
 * they owe you (worked out here, not taken from the app), at least 1.000 ₫, once a day.
 */
export const remindDebtor = onCall({ secrets: mailSecrets }, async (request) => {
  const uid = signedIn(request)
  const { groupId, debtor } = parse(
    z.object({ groupId: z.string().min(1).max(64), debtor: z.string().min(1).max(128) }),
    request.data,
  )
  if (debtor === uid) throw new HttpsError("invalid-argument", "You can't remind yourself.")
  const [youIn, theyIn] = await Promise.all([isMember(groupId, uid), isMember(groupId, debtor)])
  if (!youIn || !theyIn) throw new HttpsError("permission-denied", "You're not both in this group.")

  const amount = await owedBetween(groupId, debtor, uid)
  if (amount < MIN_REMINDER) {
    throw new HttpsError(
      "failed-precondition",
      amount === 0
        ? "They don't owe you anything right now."
        : `They owe you ${formatVnd(amount)}, too little for a reminder.`,
    )
  }
  const ref = reminderRef(groupId, debtor, uid)
  const sent = (await ref.get()).data()
  const now = Date.now()
  const allowed = manualReminderAllowed(
    (sent?.lastAt as Timestamp | undefined)?.toMillis() ?? null,
    now,
  )
  if (!allowed.ok) {
    throw new HttpsError(
      "resource-exhausted",
      "You already reminded them today. Try again tomorrow.",
    )
  }

  try {
    await emailReminder(groupId, debtor, uid, amount, false)
  } catch (err) {
    if (err instanceof HttpsError) throw err
    logger.error("Reminder email failed", { groupId, error: String(err) })
    throw new HttpsError("unavailable", "The email couldn't be sent. Try again in a while.")
  }
  await ref.set(
    {
      from: debtor,
      to: uid,
      amount,
      firstSeenAt: sent?.firstSeenAt ?? Timestamp.fromMillis(now),
      lastAt: Timestamp.fromMillis(now),
      lastBy: uid,
      count: FieldValue.increment(1),
    },
    { merge: true },
  )
  return { amount }
})

/**
 * Every morning (9:00 in Vietnam, so never at night): for each person who turned on weekly
 * reminders in a group, email whoever has owed them at least 1.000 ₫ for 3 days or more, at most
 * once a week per debt. A debt that's paid is forgotten, so a new one starts the wait again.
 */
export const weeklyReminders = onSchedule(
  { schedule: "every day 09:00", timeZone: "Asia/Ho_Chi_Minh", secrets: mailSecrets },
  async () => {
    await runAutoReminders(Date.now())
  },
)

/**
 * Tests only: runs the daily check now, as if at `now`. Exists in the emulator alone; production
 * has no such function.
 */
export const runRemindersNow = inEmulator
  ? onCall(async (request) => {
      const { now } = parse(z.object({ now: z.number() }), request.data)
      await runAutoReminders(now)
      return {}
    })
  : undefined

async function runAutoReminders(now: number) {
  const switches = await db.collectionGroup("autoReminders").where("on", "==", true).get()
  const counted = new Map<string, Map<string, number>>()
  let sent = 0
  for (const s of switches.docs) {
    const groupId = s.ref.parent.parent?.id
    const creditor = s.id
    if (!groupId || !(await isMember(groupId, creditor))) continue
    if (!counted.has(groupId)) counted.set(groupId, await recomputeBalances(groupId))
    const owed = simplifyDebts(counted.get(groupId)!).filter(
      (t) => t.to === creditor && t.amount >= MIN_REMINDER,
    )

    // Debts that are gone (paid, or too small now) start afresh next time.
    const known = await db
      .collection(`groups/${groupId}/reminders`)
      .where("to", "==", creditor)
      .get()
    await Promise.all(
      known.docs
        .filter((d) => !owed.some((t) => t.from === d.get("from")))
        .map((d) => d.ref.delete()),
    )

    for (const t of owed) {
      const ref = reminderRef(groupId, t.from, creditor)
      const state = (await ref.get()).data()
      if (!state) {
        // First seen today: the wait starts now.
        await ref.set({
          from: t.from,
          to: creditor,
          amount: t.amount,
          firstSeenAt: Timestamp.fromMillis(now),
          lastAt: null,
          lastBy: null,
          count: 0,
        })
        continue
      }
      const due = autoReminderDue(
        {
          firstSeenAt: (state.firstSeenAt as Timestamp).toMillis(),
          lastAt: (state.lastAt as Timestamp | null)?.toMillis() ?? null,
        },
        now,
      )
      if (!due || !(await isMember(groupId, t.from))) {
        await ref.update({ amount: t.amount })
        continue
      }
      try {
        await emailReminder(groupId, t.from, creditor, t.amount, true)
        sent++
        await ref.update({
          amount: t.amount,
          lastAt: Timestamp.fromMillis(now),
          lastBy: "auto",
          count: FieldValue.increment(1),
        })
      } catch (err) {
        // One bad address mustn't stop the others; tomorrow's run tries again.
        logger.error("Weekly reminder failed", { groupId, error: String(err) })
      }
    }
  }
  logger.info("Weekly reminders done", { switches: switches.size, sent })
}

// ---------- SePay webhook ----------

/**
 * SePay's transfer notification. Lenient on purpose: its "Gửi thử" test and some banks send
 * empty fields, numbers as text or nulls, and a strict check would refuse the whole request.
 * Only the fields used below matter; anything that isn't a real incoming transfer is ignored.
 */
const optionalText = (max: number) =>
  z
    .union([z.string().max(max), z.number()])
    .nullish()
    .transform((v) => (v == null ? "" : String(v)))

const sepaySchema = z.object({
  id: z.coerce.number().int().nonnegative(),
  gateway: optionalText(100),
  transactionDate: optionalText(40),
  accountNumber: optionalText(40),
  subAccount: optionalText(40),
  code: optionalText(100),
  content: optionalText(1000),
  transferType: optionalText(10),
  transferAmount: z.coerce.number().nonnegative().max(1e15),
  referenceCode: optionalText(100),
  description: optionalText(2000),
})

type Outcome = "matched" | "unmatched" | "duplicate" | "ignored"

/**
 * SePay calls this when money arrives in a watched account. The URL is public, so nothing in
 * the request is trusted until the API key matches someone, and that key can only confirm
 * payments owed to its owner. SePay retries until it gets a 2xx, so retries are recorded once.
 */
export const sepayWebhook = onRequest({ cors: false }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ success: false })
    return
  }
  const key = /^Apikey\s+(\S{20,200})$/i.exec(req.get("authorization") ?? "")?.[1]
  const owner = key
    ? (
        await db
          .collection("paymentAccounts")
          .where("sepay.keyHash", "==", hashSepayKey(key))
          .limit(1)
          .get()
      ).docs[0]
    : undefined
  if (!owner) {
    res.status(401).json({ success: false })
    return
  }
  const parsed = sepaySchema.safeParse(req.body)
  if (!parsed.success) {
    // Which fields were wrong, never their values (they're someone's bank transfer).
    logger.warn("SePay webhook: unexpected body", {
      owner: owner.id,
      contentType: req.get("content-type") ?? null,
      keys: req.body && typeof req.body === "object" ? Object.keys(req.body) : typeof req.body,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })),
    })
    res.status(400).json({ success: false })
    return
  }
  const outcome = await handleTransfer(owner.id, owner.data(), parsed.data)
  logger.info("SePay webhook", { owner: owner.id, sepayId: parsed.data.id, outcome })
  res.status(200).json({ success: true, outcome })
})

async function handleTransfer(
  uid: string,
  account: DocumentData,
  input: z.infer<typeof sepaySchema>,
): Promise<Outcome> {
  await db
    .doc(`paymentAccounts/${uid}`)
    .update({ "sepay.lastEventAt": FieldValue.serverTimestamp() })

  // Only real money coming in (SePay's test has no id), to the account this key was made for.
  if (input.transferType !== "in") return "ignored"
  if (input.id <= 0 || !Number.isSafeInteger(input.transferAmount) || input.transferAmount <= 0) {
    return "ignored"
  }
  if (input.accountNumber !== account.accountNumber && input.subAccount !== account.accountNumber) {
    return "ignored"
  }

  return db.runTransaction(async (tx) => {
    const transferRef = db.doc(`sepayTransfers/${uid}_${input.id}`)
    if ((await tx.get(transferRef)).exists) return "duplicate"

    const match = await findSettlement(tx, uid, input)
    const record = {
      owner: uid,
      sepayId: input.id,
      amount: input.transferAmount,
      content: input.content,
      transferredAt: input.transactionDate,
      receivedAt: FieldValue.serverTimestamp(),
      status: match ? "matched" : "unmatched",
      settlementPath: match?.path ?? null,
    }
    tx.create(transferRef, record)
    if (!match) return "unmatched"
    // Real money moved, so this confirms even a payment someone had cancelled.
    tx.update(match, {
      status: "confirmed",
      via: "sepay",
      paidAmount: input.transferAmount,
      confirmedAt: FieldValue.serverTimestamp(),
    })
    return "matched"
  })
}

/** The first not-yet-confirmed payment to this owner whose code is in the transfer note. */
async function findSettlement(tx: Transaction, uid: string, input: z.infer<typeof sepaySchema>) {
  if (input.transferAmount > MAX_AMOUNT) return null
  const codes = findPaymentCodes([input.code, input.content, input.description].join(" "))
  for (const code of codes) {
    const index = (await tx.get(db.doc(`paymentCodes/${code}`))).data()
    if (!index || index.to !== uid) continue
    const ref = db.doc(`groups/${index.groupId}/settlements/${index.settlementId}`)
    const settlement = (await tx.get(ref)).data()
    if (settlement && settlement.status !== "confirmed") return ref
  }
  return null
}
