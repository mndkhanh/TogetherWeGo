/**
 * The AI assistant (see src/shared/chat.ts), for people with AI access.
 *
 *   aiAccess/{uid}     grantedAt, day, count: who may use it, and today's count (server only;
 *                      you can read yours, so the app knows to show the assistant)
 *
 *   users/{uid}/chats/{chatId}/messages/{id}  your chats (see src/shared/chat.ts)
 *
 * One call is one question, in a chat or starting one. This reads the chat's last messages and
 * asks OpenAI's Responses API with `store: false`, so OpenAI doesn't keep the conversation. Once
 * the answer is in, the question and the answer are saved together (a failed question leaves
 * nothing behind, and the app offers to try again). The model looks things up with the tools
 * below, which read only groups the caller is in and the caller's own My money. propose_expense
 * and propose_entry check a draft but save nothing: the app shows it, and saving is the
 * person's own write, checked by the security rules.
 *
 * The key is a secret (`firebase functions:secrets:set OPENAI_API_KEY`; in the emulator,
 * functions/.secret.local).
 */
import { FieldValue, getFirestore, type Timestamp } from "firebase-admin/firestore"
import { logger } from "firebase-functions"
import { defineSecret, defineString } from "firebase-functions/params"
import { HttpsError, onCall } from "firebase-functions/v2/https"
import { z } from "zod"

import {
  assistantInstructions,
  CHAT_MESSAGES_PER_DAY,
  checkDraft,
  checkEntry,
  HISTORY_MESSAGES,
  historyText,
  MAX_DRAFTS,
  MAX_MESSAGE_CHARS,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  chatTitle,
  photoNumber,
  todayInVietnam,
  type ChatAnswer,
  type ChatDoc,
  type DraftGroup,
  type Draft,
  type ProposedEntry,
  type ProposedExpense,
} from "../../src/shared/chat.js"
import {
  addMonths,
  CATEGORIES,
  CATEGORY_LABELS,
  monthRange,
  summarize,
  TREND_MONTHS,
  type Entry,
  type GroupExpense,
} from "../../src/shared/finance.js"
import { expenseShares, simplifyDebts } from "../../src/shared/money.js"

export const openaiKey = defineSecret("OPENAI_API_KEY")
const openaiModel = defineString("OPENAI_MODEL", { default: "gpt-5.4-mini" })
// Another Responses-compatible endpoint, or a local stand-in for trying the assistant offline.
const openaiBaseUrl = defineString("OPENAI_BASE_URL", { default: "https://api.openai.com/v1" })

const CALL_TIMEOUT_MS = 40_000
/** Model calls per question: look things up, maybe draft, then answer. */
const MAX_ROUNDS = 6
const UNAVAILABLE = "The assistant can't answer right now. Try again in a moment."

const input = z
  .object({
    text: z
      .string()
      .trim()
      .max(MAX_MESSAGE_CHARS, `Keep a message under ${MAX_MESSAGE_CHARS} characters.`),
    // JPEGs, base64 without the data: prefix (the app redraws every photo as one).
    images: z
      .array(
        z
          .string()
          .max(Math.ceil((MAX_PHOTO_BYTES * 4) / 3), "That photo is too big. Try a smaller one.")
          .regex(/^\/9j\/[A-Za-z0-9+/]+=*$/, "Send the photos as JPEGs."),
      )
      .max(MAX_PHOTOS, `Send up to ${MAX_PHOTOS} photos at a time.`),
    groupId: z.string().min(1).max(128).nullable(),
    chatId: z
      .string()
      .regex(/^[A-Za-z0-9]{1,40}$/)
      .nullable(),
  })
  .refine((q) => q.text || q.images.length > 0, "Ask something first.")

// ---------- What the tools read ----------

interface GroupInfo extends DraftGroup {
  net: Record<string, number>
}

async function loadGroups(uid: string): Promise<GroupInfo[]> {
  const db = getFirestore()
  const groups = await db.collection("groups").where("memberIds", "array-contains", uid).get()
  return Promise.all(
    groups.docs.map(async (g) => {
      const [members, summary] = await Promise.all([
        g.ref.collection("members").get(),
        g.ref.collection("summary").doc("balances").get(),
      ])
      return {
        id: g.id,
        name: String(g.get("name") ?? "A group"),
        members: members.docs.map((m) => ({ uid: m.id, name: String(m.get("name") ?? "Someone") })),
        net: (summary.get("net") as Record<string, number> | undefined) ?? {},
      }
    }),
  )
}

const dateOf = (value: unknown) =>
  value && typeof (value as Timestamp).toDate === "function"
    ? todayInVietnam((value as Timestamp).toDate())
    : null

/** The tools the model can call. Each returns plain JSON for the model to read. */
function makeTools(uid: string, groups: GroupInfo[], drafts: Draft[], photos: number) {
  const db = getFirestore()
  const nameIn = (g: GroupInfo) => (who: string) =>
    who === uid ? "you" : (g.members.find((m) => m.uid === who)?.name ?? "someone who left")
  const find = (groupId: string) => groups.find((g) => g.id === groupId)
  const notFound = { error: "No such group among theirs. Call get_groups for the ids." }

  return {
    get_groups() {
      return groups.map((g) => {
        const name = nameIn(g)
        const net = new Map(Object.entries(g.net))
        return {
          id: g.id,
          name: g.name,
          members: g.members.map((m) => ({
            id: m.uid,
            name: m.uid === uid ? `${m.name} (you)` : m.name,
          })),
          your_balance: g.net[uid] ?? 0,
          balance_meaning: "positive: the group owes you; negative: you owe",
          settle_up: simplifyDebts(net).map((t) => ({
            from: name(t.from),
            to: name(t.to),
            amount: t.amount,
          })),
        }
      })
    },

    async get_expenses(args: {
      group_id: string
      from: string | null
      to: string | null
      search: string | null
    }) {
      const g = find(args.group_id)
      if (!g) return notFound
      const name = nameIn(g)
      const ref = db.collection("groups").doc(g.id)
      const [expenses, payments, settlements] = await Promise.all([
        ref.collection("expenses").orderBy("spentOn", "desc").limit(400).get(),
        ref.collection("payments").orderBy("createdAt", "desc").limit(20).get(),
        ref.collection("settlements").where("status", "==", "confirmed").limit(20).get(),
      ])
      const search = args.search?.trim().toLowerCase()
      const matched = expenses.docs
        .map((d) => d.data())
        .filter((e) => !e.deletedAt)
        .filter((e) => (!args.from || e.spentOn >= args.from) && (!args.to || e.spentOn <= args.to))
        .filter((e) => !search || String(e.description).toLowerCase().includes(search))
      const rows = matched.map((e) => {
        const shares = expenseShares({
          amount: e.amount,
          paidBy: e.paidBy,
          participants: e.participants,
          weights: e.weights ?? null,
        })
        return {
          date: e.spentOn as string,
          description: e.description as string,
          amount: e.amount as number,
          paid_by: name(e.paidBy),
          people: (e.participants as string[]).map(name),
          split: (e.split as string | undefined) ?? "equal",
          your_share: shares.get(uid) ?? 0,
        }
      })
      return {
        group: g.name,
        expense_count: rows.length,
        total_spent: rows.reduce((sum, r) => sum + r.amount, 0),
        your_share_total: rows.reduce((sum, r) => sum + r.your_share, 0),
        expenses: rows.slice(0, 60),
        more_not_shown: Math.max(0, rows.length - 60),
        recent_payments: [
          ...payments.docs.map((d) => {
            const p = d.data()
            return {
              date: dateOf(p.createdAt),
              from: name(p.from),
              to: name(p.to),
              amount: p.amount,
              how: "recorded by hand (cash)",
            }
          }),
          ...settlements.docs.map((d) => {
            const s = d.data()
            return {
              date: dateOf(s.confirmedAt ?? s.createdAt),
              from: name(s.from),
              to: name(s.to),
              amount: s.paidAmount ?? s.amount,
              how: "bank transfer",
            }
          }),
        ],
      }
    },

    async get_my_money(args: { month: string | null }) {
      const month =
        args.month && /^\d{4}-\d{2}$/.test(args.month) ? args.month : todayInVietnam().slice(0, 7)
      const from = monthRange(addMonths(month, 1 - TREND_MONTHS)).from
      const to = monthRange(month).to
      const [entries, shared] = await Promise.all([
        db
          .collection(`users/${uid}/entries`)
          .where("occurredOn", ">=", from)
          .where("occurredOn", "<=", to)
          .get(),
        db
          .collectionGroup("expenses")
          .where("participants", "array-contains", uid)
          .where("spentOn", ">=", from)
          .where("spentOn", "<=", to)
          .get(),
      ])
      const mine: Entry[] = entries.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Entry, "id">),
      }))
      const groupExpenses: GroupExpense[] = shared.docs
        .filter((d) => !d.get("deletedAt"))
        .map((d) => {
          const e = d.data()
          return {
            groupId: d.ref.parent.parent?.id ?? "",
            amount: e.amount,
            paidBy: e.paidBy,
            participants: e.participants,
            weights: e.weights ?? null,
            spentOn: e.spentOn,
            deleted: false,
          } as GroupExpense
        })
      const s = summarize(month, mine, groupExpenses, uid)
      const label = (category: string) =>
        category === "groups"
          ? "Your share in groups"
          : (CATEGORY_LABELS.out[category] ?? CATEGORY_LABELS.in[category] ?? category)
      return {
        month,
        money_in: s.income,
        money_out: s.totalSpent,
        of_which_your_own: s.personalSpent,
        of_which_your_share_in_groups: s.groupShare,
        left_over: s.net,
        where_it_went: s.spending.map((x) => ({ category: label(x.category), amount: x.amount })),
        last_six_months: s.trend.map((t) => ({
          month: t.month,
          money_in: t.moneyIn,
          money_out: t.moneyOut,
        })),
        share_by_group: [...s.shareByGroup].map(([id, amount]) => ({
          group: groups.find((g) => g.id === id)?.name ?? "a group you left",
          amount,
        })),
        entries_this_month: mine
          .filter((e) => e.occurredOn.startsWith(month))
          .slice(0, 50)
          .map((e) => ({
            date: e.occurredOn,
            kind: e.kind === "in" ? "money in" : "money out",
            category: CATEGORY_LABELS[e.kind][e.category] ?? e.category,
            amount: e.amount,
            note: e.note ?? null,
          })),
      }
    },

    propose_entry(args: ProposedEntry) {
      if (drafts.length >= MAX_DRAFTS) return { error: "That's enough drafts for one answer." }
      const check = checkEntry(args)
      if (!check.ok) return { problem: check.problem }
      drafts.push({ ...check.draft, photo: photoNumber(args.photo, photos) })
      return {
        shown_to_user: true,
        note: "Shown as a card. Nothing is saved to My money until they tap Add on it.",
      }
    },

    propose_expense(args: ProposedExpense) {
      const g = find(args.group_id)
      if (!g) return notFound
      if (drafts.length >= MAX_DRAFTS) return { error: "That's enough drafts for one answer." }
      const check = checkDraft(args, g)
      if (!check.ok) return { problem: check.problem }
      drafts.push({ ...check.draft, photo: photoNumber(args.photo, photos) })
      return {
        shown_to_user: true,
        note: "Shown as a card. Nothing is saved until they tap Add on it.",
      }
    },
  }
}

const nullableString = { type: ["string", "null"] }

/** Strict function schemas: every property listed and required; optional ones are nullable. */
const TOOL_DEFINITIONS = [
  {
    type: "function",
    name: "get_groups",
    description:
      "Their groups: ids, names, members (ids and names), their balance in each, and who should pay whom to settle up.",
    strict: true,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    type: "function",
    name: "get_expenses",
    description:
      "A group's expenses (newest first, deleted ones left out) with each one's payer, people and their share, totals, and recent payments.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        group_id: { type: "string" },
        from: { ...nullableString, description: "First date, YYYY-MM-DD, or null" },
        to: { ...nullableString, description: "Last date, YYYY-MM-DD, or null" },
        search: { ...nullableString, description: "Words in the description, or null" },
      },
      required: ["group_id", "from", "to", "search"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "get_my_money",
    description:
      "Their private My money for a month: money in, money out (their own plus their share of group expenses), left over, categories, the last six months, share by group, and that month's entries.",
    strict: true,
    parameters: {
      type: "object",
      properties: { month: { ...nullableString, description: "YYYY-MM, or null for this month" } },
      required: ["month"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "propose_expense",
    description:
      "Show a draft expense for them to check and add. Saves nothing. Use member ids from get_groups.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        group_id: { type: "string" },
        description: { type: "string", description: "What it was for, short (max 120 characters)" },
        amount: { type: "integer", description: "Total in whole dong" },
        paid_by: { type: "string", description: "Member id of who paid" },
        participants: {
          type: "array",
          items: { type: "string" },
          description: "Member ids of who's in",
        },
        split: { type: "string", enum: ["equal", "shares", "amounts"] },
        values: {
          type: ["array", "null"],
          items: { type: "number" },
          description:
            "null for equal. shares: one number per participant (1, 2, 1.5). amounts: each participant's dong, adding up to amount.",
        },
        spent_on: { ...nullableString, description: "YYYY-MM-DD, or null for today" },
        reference: { ...nullableString, description: "A transfer message or bill number, or null" },
        photo: {
          type: ["integer", "null"],
          description: "Which photo of this message it comes from (1, 2…), or null",
        },
      },
      required: [
        "group_id",
        "description",
        "amount",
        "paid_by",
        "participants",
        "split",
        "values",
        "spent_on",
        "reference",
        "photo",
      ],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "propose_entry",
    description:
      "Show a draft My money entry (their own income, or personal spending not shared with a group) for them to check and add. Saves nothing.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["in", "out"], description: "in: money in; out: money out" },
        amount: { type: "integer", description: "Whole dong" },
        category: {
          type: "string",
          enum: [...new Set([...CATEGORIES.in, ...CATEGORIES.out])],
          description: `in: ${CATEGORIES.in.join(", ")}. out: ${CATEGORIES.out.join(", ")}.`,
        },
        note: { ...nullableString, description: "A few words (max 200 characters), or null" },
        occurred_on: { ...nullableString, description: "YYYY-MM-DD, or null for today" },
        photo: {
          type: ["integer", "null"],
          description: "Which photo of this message it comes from (1, 2…), or null",
        },
      },
      required: ["kind", "amount", "category", "note", "occurred_on", "photo"],
      additionalProperties: false,
    },
  },
]

// ---------- Talking to OpenAI ----------

interface OutputItem {
  type?: string
  name?: string
  call_id?: string
  arguments?: string
  content?: { type?: string; text?: string }[]
}

function outputText(output: OutputItem[]): string {
  return output
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .filter((part) => part.type === "output_text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n")
    .trim()
}

function safeJson(value: string | undefined): unknown {
  try {
    return value === undefined ? null : JSON.parse(value)
  } catch {
    return null
  }
}

async function ask(key: string, request: Record<string, unknown>) {
  const response = await fetch(`${openaiBaseUrl.value().replace(/\/+$/, "")}/responses`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    body: JSON.stringify(request),
  })
  const body = (await response.json()) as {
    output?: OutputItem[]
    usage?: { total_tokens?: number }
    error?: { message?: string }
  }
  if (!response.ok) {
    throw new Error(`OpenAI answered ${response.status}: ${body.error?.message ?? "no detail"}`)
  }
  return body
}

/** Counts this question against today's allowance, or refuses when there's no access or none left. */
async function useAllowance(uid: string) {
  const db = getFirestore()
  const ref = db.doc(`aiAccess/${uid}`)
  const today = todayInVietnam()
  await db.runTransaction(async (tx) => {
    const access = await tx.get(ref)
    if (!access.exists) {
      throw new HttpsError(
        "permission-denied",
        "The AI assistant isn't turned on for your account.",
      )
    }
    const count = access.get("day") === today ? Number(access.get("count") ?? 0) : 0
    if (count >= CHAT_MESSAGES_PER_DAY) {
      throw new HttpsError(
        "resource-exhausted",
        `That's ${CHAT_MESSAGES_PER_DAY} questions today. Try again tomorrow.`,
      )
    }
    tx.update(ref, { day: today, count: count + 1, lastUsedAt: FieldValue.serverTimestamp() })
  })
}

export const assistant = onCall(
  {
    // Set here, not left to setGlobalOptions in index.ts: this module is imported (and this
    // function defined) before that line runs.
    region: "asia-southeast1",
    secrets: [openaiKey],
    timeoutSeconds: 180,
    memory: "512MiB",
  },
  async (request): Promise<ChatAnswer> => {
    const uid = request.auth?.uid
    if (!uid) throw new HttpsError("unauthenticated", "Sign in first.")
    const parsed = input.safeParse(request.data)
    if (!parsed.success) {
      throw new HttpsError("invalid-argument", parsed.error.issues[0]?.message ?? "Invalid input.")
    }
    const key = openaiKey.value()
    if (!key) throw new HttpsError("failed-precondition", "The AI assistant isn't set up yet.")
    await useAllowance(uid)

    const db = getFirestore()
    const [groups, me] = await Promise.all([loadGroups(uid), db.doc(`users/${uid}`).get()])
    const onScreen = groups.find((g) => g.id === parsed.data.groupId) ?? null
    const { text: question, images, chatId } = parsed.data
    const drafts: Draft[] = []
    const tools = makeTools(uid, groups, drafts, images.length)
    const run = async (name: string, args: unknown): Promise<unknown> => {
      if (!(name in tools) || typeof args !== "object" || args === null) {
        return { error: "Unknown tool or bad arguments." }
      }
      try {
        return await (tools as Record<string, (a: unknown) => unknown>)[name]!(args)
      } catch (error) {
        logger.error("Assistant tool failed", { uid, name, error: (error as Error).message })
        return { error: "That lookup failed." }
      }
    }

    // Carry on a chat of yours, or start one.
    const chatRef = chatId
      ? db.doc(`users/${uid}/chats/${chatId}`)
      : db.collection(`users/${uid}/chats`).doc()
    if (chatId && !(await chatRef.get()).exists) {
      throw new HttpsError("not-found", "That chat was deleted. Start a new one.")
    }
    const messages = chatRef.collection("messages")
    const earlier = chatId
      ? await messages.orderBy("createdAt", "desc").limit(HISTORY_MESSAGES).get()
      : { docs: [] }
    const conversation: unknown[] = [
      ...earlier.docs.reverse().map((d) => {
        const m = d.data() as ChatDoc
        return { role: m.role === "assistant" ? "assistant" : "user", content: historyText(m) }
      }),
      {
        role: "user",
        content: [
          { type: "input_text", text: question || (images.length > 1 ? "(photos)" : "(a photo)") },
          // Numbered, so each draft can say which photo it came from.
          ...images.flatMap((image, i) => [
            ...(images.length > 1 ? [{ type: "input_text", text: `Photo ${i + 1}:` }] : []),
            {
              type: "input_image",
              detail: "high",
              image_url: `data:image/jpeg;base64,${image}`,
            },
          ]),
        ],
      },
    ]
    const base = {
      model: openaiModel.value(),
      store: false,
      // With store: false, the model's reasoning comes back encrypted so it can be sent again
      // alongside its tool calls.
      include: ["reasoning.encrypted_content"],
      instructions: assistantInstructions({
        name: String(me.get("name") ?? "this person"),
        today: todayInVietnam(),
        groupOnScreen: onScreen && { id: onScreen.id, name: onScreen.name },
      }),
      tools: TOOL_DEFINITIONS,
    }

    let text = ""
    let tokens = 0
    try {
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const last = round === MAX_ROUNDS - 1
        const body = await ask(key, {
          ...base,
          input: conversation,
          ...(last && { tool_choice: "none" }),
        })
        tokens += body.usage?.total_tokens ?? 0
        const output = body.output ?? []
        conversation.push(...output)
        const calls = output.filter((item) => item.type === "function_call")
        if (calls.length === 0 || last) {
          text = outputText(output)
          break
        }
        for (const call of calls) {
          const result = await run(call.name ?? "", safeJson(call.arguments))
          conversation.push({
            type: "function_call_output",
            call_id: call.call_id,
            output: JSON.stringify(result),
          })
        }
      }
    } catch (error) {
      logger.error("Assistant failed", { uid, error: (error as Error).message })
      throw new HttpsError("unavailable", UNAVAILABLE)
    }
    logger.info("Assistant answered", { uid, tokens, drafts: drafts.length })

    if (!text && drafts.length === 0) throw new HttpsError("unavailable", UNAVAILABLE)

    // The question, then the answer a moment later, so they sort in that order.
    const asked = new Date()
    const batch = db.batch()
    const questionRef = messages.doc()
    const answerRef = messages.doc()
    batch.set(
      chatRef,
      chatId
        ? { updatedAt: asked }
        : { title: chatTitle(question, images.length), createdAt: asked, updatedAt: asked },
      { merge: true },
    )
    batch.set(questionRef, {
      role: "user",
      text: question,
      ...(images.length > 0 && { photos: images.length }),
      createdAt: asked,
    } satisfies ChatDoc & { createdAt: Date })
    batch.set(answerRef, {
      role: "assistant",
      text: text || "Here's a draft. Check it and tap Add.",
      ...(drafts.length > 0 && { drafts, draftState: drafts.map(() => "new" as const) }),
      createdAt: new Date(asked.getTime() + 1),
    } satisfies ChatDoc & { createdAt: Date })
    await batch.commit()
    return { chatId: chatRef.id, questionId: questionRef.id, answerId: answerRef.id }
  },
)
