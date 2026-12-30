// Shared by the web app and the Cloud Functions (functions/src/assistant.ts): keep it dependency-free.
import { CATEGORIES, CATEGORY_LABELS, type EntryKind } from "./finance.js"

/**
 * The AI assistant, for people with AI access (aiAccess/{uid}, granted with `pnpm ai:access`).
 * It answers questions about your groups and My money, explains the app, reads photos of bills
 * and transfers, and drafts group expenses and My money entries. It never saves either: a draft
 * is saved only when you tap Add, by the app in the usual way, where the security rules check it.
 *
 *   users/{uid}/chats/{chatId}              title, createdAt, updatedAt: one conversation
 *     messages/{id}                         role, text, photos (how many were sent; photos aren't
 *                                           kept), drafts + draftState (answers), createdAt
 *
 * Your chats are yours alone. The function starts a chat with its first question and saves each
 * question with its answer, once the answer is in; the app reads them, marks drafts added or
 * dismissed, and deletes chats.
 */

/** Earlier messages the assistant sees with each question (older ones drop off). */
export const HISTORY_MESSAGES = 20
export const MAX_MESSAGE_CHARS = 2000
/** Photos are shrunk to a JPEG well under this before they're sent. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024
/** Questions per person per day (Vietnam time), so a stuck button can't run up the bill. */
export const CHAT_MESSAGES_PER_DAY = 60
/** Drafts in one answer: one or two per photo. */
export const MAX_DRAFTS = 10
/** Photos in one message. */
export const MAX_PHOTOS = 6

const MAX_AMOUNT = 10_000_000_000
const MAX_DESCRIPTION = 120
const MAX_REFERENCE = 300
const MAX_NOTE = 200

export interface ChatRequest {
  /** The chat to continue, or null to start one. */
  chatId: string | null
  text: string
  /** JPEGs as base64, without the data: prefix; referred to as photo 1, 2… */
  images: string[]
  /** The group on screen, if any: "add 50k for coffee" means this one. */
  groupId: string | null
}

export type DraftState = "new" | "added" | "dismissed"

/** Where the question and its answer were saved. */
export interface ChatAnswer {
  chatId: string
  questionId: string
  answerId: string
}

export type SplitKind = "equal" | "shares" | "amounts"

/** An expense the assistant suggests, ready for the app's addExpense once you tap Add. */
export interface ExpenseDraft {
  /** Missing on drafts from before My money entries could be drafted. */
  type?: "expense"
  /** Which of the question's photos it came from (1, 2…), kept with the expense. */
  photo?: number | null
  groupId: string
  groupName: string
  description: string
  amount: number
  paidBy: string
  participants: string[]
  split: SplitKind
  /** As the expense form stores them: half-shares (1.5 shares = 3), or each person's dong. */
  weights: number[] | null
  spentOn: string
  reference: string | null
  /** Display names, for showing the draft. */
  names: Record<string, string>
}

/** A My money entry the assistant suggests, ready for the app's saveEntry once you tap Add. */
export interface EntryDraft {
  type: "entry"
  /** Which of the question's photos it came from (1, 2…). */
  photo?: number | null
  kind: EntryKind
  amount: number
  category: string
  note: string | null
  occurredOn: string
}

export type Draft = ExpenseDraft | EntryDraft

export const isEntryDraft = (d: Draft): d is EntryDraft => d.type === "entry"

/** A message as stored in users/{uid}/chat. */
/** A conversation, as stored in users/{uid}/chats. */
export interface ChatSession {
  title: string
}

/** A chat's title: the start of its first question. */
export function chatTitle(text: string, photos: number): string {
  const line = text.trim().split("\n")[0]?.trim() ?? ""
  if (line) return line.length > 60 ? `${line.slice(0, 57).trimEnd()}…` : line
  return photos === 1 ? "A photo" : `${photos} photos`
}

/** A message, as stored in users/{uid}/chats/{chatId}/messages. */
export interface ChatDoc {
  role: "user" | "assistant"
  text: string
  /** How many photos came with the question. */
  photos?: number
  drafts?: Draft[]
  /** One per draft. The app may change only this. */
  draftState?: DraftState[]
}

/** How an earlier message reads to the model: drafts as a note saying what became of them. */
export function historyText(m: Pick<ChatDoc, "text" | "photos" | "drafts" | "draftState">): string {
  const photos = m.photos ?? 0
  const parts = [m.text.trim() || (photos ? "" : "…")]
  if (photos === 1) parts.push("(sent a photo, already read)")
  if (photos > 1) parts.push(`(sent ${photos} photos, already read)`)
  ;(m.drafts ?? []).forEach((d, i) => {
    const state = m.draftState?.[i] ?? "new"
    const what =
      state === "added"
        ? "they added it"
        : state === "dismissed"
          ? "they dismissed it"
          : "not added yet"
    parts.push(
      isEntryDraft(d)
        ? `(My money draft: ${d.kind === "in" ? "money in" : "money out"}, ${d.amount} dong, ${CATEGORY_LABELS[d.kind][d.category] ?? d.category}${d.note ? `, "${d.note}"` : ""}: ${what}.)`
        : `(Draft card: "${d.description}", ${d.amount} dong, in ${d.groupName}: ${what}.)`,
    )
  })
  return parts.filter(Boolean).join("\n")
}

/** Someone with AI access, as the AI access page lists them (functions/src/admin.ts). */
export interface AiAccessPerson {
  uid: string
  email: string | null
  name: string | null
  /** Milliseconds since 1970. */
  grantedAt: number | null
  lastUsedAt: number | null
  /** Questions asked today, Vietnam time. */
  today: number
}

export function todayInVietnam(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(now)
}

export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** What the model asks for with propose_expense (its JSON arguments). */
export interface ProposedExpense {
  group_id: string
  description: string
  amount: number
  paid_by: string
  participants: string[]
  split: SplitKind
  /** shares: one number per participant (1, 2, 1.5…); amounts: each person's dong. */
  values: number[] | null
  spent_on: string | null
  reference: string | null
  /** Which photo (1, 2…) it came from, or null (the function checks it). */
  photo?: number | null
}

export interface DraftGroup {
  id: string
  name: string
  members: { uid: string; name: string }[]
}

export type DraftCheck = { ok: true; draft: ExpenseDraft } | { ok: false; problem: string }

/** What the model asks for with propose_entry. */
export interface ProposedEntry {
  kind: EntryKind
  amount: number
  category: string
  note: string | null
  occurred_on: string | null
  /** Which photo (1, 2…) it came from, or null (the function checks it). */
  photo?: number | null
}

/** A photo number the question really had, or null. */
export function photoNumber(value: number | null | undefined, photos: number): number | null {
  return Number.isInteger(value) && value! >= 1 && value! <= photos ? value! : null
}

/** Checks a proposed My money entry the way the form and the rules (entryOk) would. */
export function checkEntry(
  p: ProposedEntry,
  today = todayInVietnam(),
): { ok: true; draft: EntryDraft } | { ok: false; problem: string } {
  if (p.kind !== "in" && p.kind !== "out")
    return { ok: false, problem: 'kind must be "in" or "out".' }
  if (!Number.isSafeInteger(p.amount) || p.amount <= 0 || p.amount > MAX_AMOUNT) {
    return { ok: false, problem: "amount must be a whole number of dong, above 0." }
  }
  const allowed: readonly string[] = CATEGORIES[p.kind]
  if (!allowed.includes(p.category)) {
    return {
      ok: false,
      problem: `For money ${p.kind}, category must be one of: ${allowed.join(", ")}.`,
    }
  }
  const occurredOn = p.occurred_on ?? today
  if (!isRealDate(occurredOn) || occurredOn > today || occurredOn < "2000-01-01") {
    return {
      ok: false,
      problem: `occurred_on must be a real date in YYYY-MM-DD, not after today (${today}).`,
    }
  }
  return {
    ok: true,
    draft: {
      type: "entry",
      kind: p.kind,
      amount: p.amount,
      category: p.category,
      note: p.note?.trim().slice(0, MAX_NOTE) || null,
      occurredOn,
    },
  }
}

/**
 * Checks a proposed expense against its group, the way the form and the security rules would,
 * so a draft can always be saved. Problems go back to the model, which can fix them or ask.
 * People can be named by id or, if the model slips, by their exact display name.
 */
export function checkDraft(
  p: ProposedExpense,
  group: DraftGroup,
  today = todayInVietnam(),
): DraftCheck {
  const fail = (problem: string): DraftCheck => ({ ok: false, problem })
  const byName = new Map(group.members.map((m) => [m.name.trim().toLowerCase(), m.uid]))
  const ids = new Set(group.members.map((m) => m.uid))
  const resolve = (who: string) =>
    ids.has(who) ? who : (byName.get(who.trim().toLowerCase()) ?? null)

  const description = p.description.trim().slice(0, MAX_DESCRIPTION)
  if (!description) return fail("Say what it was for (description is empty).")
  if (!Number.isSafeInteger(p.amount) || p.amount <= 0 || p.amount > MAX_AMOUNT) {
    return fail("amount must be a whole number of dong, above 0.")
  }
  const paidBy = resolve(p.paid_by)
  if (!paidBy) return fail(`paid_by "${p.paid_by}" isn't a member of ${group.name}.`)
  const participants: string[] = []
  for (const who of p.participants) {
    const uid = resolve(who)
    if (!uid) return fail(`"${who}" isn't a member of ${group.name}.`)
    if (!participants.includes(uid)) participants.push(uid)
  }
  if (participants.length === 0) return fail("Say who's in (participants is empty).")

  let weights: number[] | null = null
  if (p.split !== "equal") {
    const values = p.values ?? []
    if (values.length !== participants.length || p.participants.length !== participants.length) {
      return fail("values needs exactly one number per participant, in the same order.")
    }
    if (p.split === "shares") {
      weights = values.map((v) => Math.round(v * 2))
      if (
        weights.some((w) => w < 1 || w > 200) ||
        values.some((v) => Math.abs(v * 2 - Math.round(v * 2)) > 1e-9)
      ) {
        return fail("shares must be whole or half numbers from 0.5 to 100.")
      }
    } else {
      if (values.some((v) => !Number.isSafeInteger(v) || v <= 0)) {
        return fail("Each amount must be a whole number of dong, above 0.")
      }
      const sum = values.reduce((a, b) => a + b, 0)
      if (sum !== p.amount) {
        return fail(`The amounts add up to ${sum}, not the total ${p.amount}.`)
      }
      weights = values
    }
  }

  const spentOn = p.spent_on ?? today
  if (!isRealDate(spentOn) || spentOn > today || spentOn < "2000-01-01") {
    return fail(`spent_on must be a real date in YYYY-MM-DD, not after today (${today}).`)
  }
  const reference = p.reference?.trim().slice(0, MAX_REFERENCE) || null

  return {
    ok: true,
    draft: {
      type: "expense",
      groupId: group.id,
      groupName: group.name,
      description,
      amount: p.amount,
      paidBy,
      participants,
      split: weights ? p.split : "equal",
      weights,
      spentOn,
      reference,
      names: Object.fromEntries(group.members.map((m) => [m.uid, m.name])),
    },
  }
}

/** Where things are in the app, so the assistant can explain it. Keep it in step with the UI. */
export const APP_GUIDE = `
- Home lists your groups with your balance in each, and "Start a group".
- In a group: the Invite button beside its name copies the invite link (it works for a while;
  the owner can make a new link, which stops old ones). Tabs: Expenses, Balances, Plans.
- Expenses: "Add an expense" (on phones, the red "Add expense" button). What for, amount
  (250000, 250k or 1m all work), who's in (tap faces), split Equally, By shares or By amounts.
  "More" has who paid, the date, a plan, a reference and up to 4 photos. The pencil edits an
  expense and the bin deletes it; deleted ones stay in the history and can be restored.
- Balances: what you owe or are owed, and "Settle up" with the fewest transfers. Whoever owes
  taps "Pay by bank transfer" for a VietQR code with the amount and a payment code; the person
  paid taps "Mark as received", or SePay marks it automatically. "Got paid in cash" records
  cash. "Remind" emails someone who owes you; you can also turn on weekly reminder emails.
- Plans: hangouts with a time and place; everyone answers Going, Maybe or Can't go.
- Getting paid (sidebar): your bank account, so friends can pay you by QR. "Set up SePay" there
  marks transfers as received automatically; the SePay guide walks through it.
- Activity (sidebar): everything you paid, your shares, and money you sent or got.
- My money (sidebar): private to you. Add money in and money out by category; it adds your share
  of group expenses and shows each month and the last six months.
- The sidebar is on the left (on phones, the ☰ button opens it). Notifications are in it (the
  bell, top right on phones), and your name at the bottom opens your profile and sign out.
- The assistant (this chat): "Your chats" lists past chats; the pencil starts a new one.
- TogetherWeGo never holds money: every payment goes bank to bank.`

export function assistantInstructions(ctx: {
  name: string
  today: string
  groupOnScreen: { id: string; name: string } | null
}): string {
  return `You are the assistant inside TogetherWeGo, an app for splitting group expenses in Vietnam.
You're talking with ${ctx.name}. Today is ${ctx.today} (Vietnam time).
${ctx.groupOnScreen ? `They're looking at the group "${ctx.groupOnScreen.name}" (id ${ctx.groupOnScreen.id}); when they don't say which group, they mean this one.` : "They aren't looking at a group right now."}

What you can do:
- Answer questions about their groups, balances, expenses and My money. Always look the numbers
  up with the tools; never guess or make up an amount, a person or an expense. You only see
  groups they're in.
- Draft an expense with propose_expense when they ask to add one, or after reading a photo of a
  bill, receipt or transfer screenshot they send. Get member ids from get_groups first. If the
  group, the amount or who paid is unclear, ask one short question instead of guessing. Who's in
  defaults to everyone in the group, who paid to them, and the date to today. For a transfer
  screenshot, put the transfer message in reference.
  propose_expense does NOT save anything: the app shows a card and they tap Add. Never say an
  expense was added or saved. If propose_expense reports a problem, fix it or ask.
- Draft a My money entry with propose_entry for their own money: pay or other income coming in,
  or personal spending that isn't shared with a group (their own lunch, rent, a phone bill), from
  a message or a photo of their own receipt. Pick the closest category; the date defaults to
  today. If it isn't clear whether something was shared with a group or just theirs, ask.
  propose_entry doesn't save anything either: they tap Add on the card.
- When they send several photos (numbered Photo 1, Photo 2…), go through each one: say in a
  word what it is (a shared bill, their own receipt, pay coming in, a transfer…) and draft it
  where it belongs, a group expense or a My money entry with the right category, with photo set
  to its number. One card per photo, unless a photo holds separate things. Skip a photo that
  isn't a bill, receipt or transfer and say so. Then a one-line summary.
- Explain how to use the app, from this guide:${APP_GUIDE}

You can't edit or delete expenses or My money entries, record payments, move money or change settings: say where in
the app they can do it. Stay on TogetherWeGo and their money; politely decline anything else.

Style: reply in the language they write in (English or Vietnamese). Be brief and friendly: a
sentence or two, or a few short lines. Plain text only, no Markdown (no **, #, or tables); use
"• " for a list. Write amounts like 120.000 ₫ and dates like 27 Dec. Call the person "you" and
others by name.`
}
