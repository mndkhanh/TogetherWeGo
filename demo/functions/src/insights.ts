/**
 * The assistant's note on a finished month, at the top of My money: "You spent 30% more on food
 * than in November, mostly group dinners in Đà Lạt trip."
 *
 *   users/{uid}/insights/{YYYY-MM}   month, text (null: nothing to say), createdAt, hiddenAt?
 *
 * Written once per person per month, only for people with AI access: by `monthlyInsights` at
 * 8:00 on the 1st (with a bell notification), or by `monthInsight` when someone opens My money
 * and last month's note isn't there yet (say they got AI access mid-month). The facts are worked
 * out in code (src/shared/insight.ts); the model only puts them in words.
 */
import { FieldValue, getFirestore } from "firebase-admin/firestore"
import { logger } from "firebase-functions"
import { HttpsError, onCall } from "firebase-functions/v2/https"
import { onSchedule } from "firebase-functions/v2/scheduler"

import { ask, openaiKey, openaiModel, outputText, useAllowance } from "./assistant.js"
import { inEmulator } from "./mail.js"
import { loadBudgets, loadMoney } from "./money-data.js"
import { deliver } from "./notify.js"
import { todayInVietnam } from "../../src/shared/chat.js"
import { addMonths, monthRange, type Month } from "../../src/shared/finance.js"
import {
  INSIGHT_INSTRUCTIONS,
  MAX_INSIGHT_CHARS,
  monthFacts,
  monthName,
  type DescribedExpense,
} from "../../src/shared/insight.js"

// Set here: this module is imported before index.ts calls setGlobalOptions (see assistant.ts).
const region = "asia-southeast1"

/** The month that just ended, in Vietnam. */
const lastMonth = (): Month => addMonths(todayInVietnam().slice(0, 7), -1)

/**
 * Writes the note on `month` unless it's there already. Returns its text: null when the month
 * had nothing in it (that's stored too, so nobody asks the model twice).
 */
export async function writeInsight(uid: string, month: Month, key: string) {
  const db = getFirestore()
  const ref = db.doc(`users/${uid}/insights/${month}`)
  const existing = await ref.get()
  if (existing.exists)
    return { text: (existing.get("text") as string | null) ?? null, fresh: false }

  const [{ entries, groupExpenses }, budgets, groups] = await Promise.all([
    loadMoney(uid, monthRange(addMonths(month, -1)).from, monthRange(month).to),
    loadBudgets(uid),
    db.collection("groups").where("memberIds", "array-contains", uid).get(),
  ])
  const names = new Map(groups.docs.map((g) => [g.id, String(g.get("name") ?? "a group")]))
  const described: DescribedExpense[] = groupExpenses.map((e) => ({
    ...e,
    groupName: names.get(e.groupId) ?? "a group you left",
  }))
  const facts = monthFacts(month, entries, described, uid, budgets)

  let text: string | null = null
  if (facts) {
    const body = await ask(key, {
      model: openaiModel.value(),
      store: false,
      instructions: INSIGHT_INSTRUCTIONS,
      input: [{ role: "user", content: JSON.stringify(facts) }],
      reasoning: { effort: "low" },
      max_output_tokens: 1500,
    })
    text =
      outputText(body.output ?? [])
        .slice(0, MAX_INSIGHT_CHARS)
        .trim() || null
    if (!text) throw new Error("The model wrote no note.")
  }
  // create: if another call wrote it meanwhile, keep that one.
  await ref.create({ month, text, createdAt: FieldValue.serverTimestamp() }).catch((err) => {
    if ((err as { code?: number }).code !== 6) throw err
  })
  return { text, fresh: true }
}

/** Last month's note for you, if it isn't written yet. Counts as one question for the day. */
export const monthInsight = onCall(
  { region, secrets: [openaiKey], timeoutSeconds: 60 },
  async (request): Promise<{ month: Month }> => {
    const uid = request.auth?.uid
    if (!uid) throw new HttpsError("unauthenticated", "Sign in first.")
    const month = lastMonth()
    const done = await getFirestore().doc(`users/${uid}/insights/${month}`).get()
    if (done.exists) return { month }
    const key = openaiKey.value()
    if (!key) throw new HttpsError("failed-precondition", "The AI assistant isn't set up yet.")
    // Refuses without AI access, or once today's questions are used up.
    await useAllowance(uid)
    try {
      await writeInsight(uid, month, key)
    } catch (err) {
      logger.error("monthInsight failed", { uid, month, err: String(err) })
      throw new HttpsError("unavailable", "Couldn't write last month's note. Try again later.")
    }
    return { month }
  },
)

/** Everyone with AI access gets a note on the month that ended, and a bell notification for it. */
async function runMonthlyInsights() {
  const key = openaiKey.value()
  if (!key) return
  const month = lastMonth()
  const people = await getFirestore().collection("aiAccess").select().get()
  let written = 0
  // One at a time: a few dozen people, and it keeps well inside the model's rate limits.
  for (const person of people.docs) {
    try {
      const { text, fresh } = await writeInsight(person.id, month, key)
      if (!text || !fresh) continue
      written++
      await deliver(person.id, `insight-${month}`, {
        kind: "insight",
        groupId: "",
        by: "auto",
        title: `Your ${monthName(month)}`,
        body: text,
        tab: "expenses",
      })
    } catch (err) {
      logger.error("monthly note failed", { uid: person.id, month, err: String(err) })
    }
  }
  logger.info("monthly notes", { month, people: people.size, written })
}

export const monthlyInsights = onSchedule(
  {
    schedule: "0 8 1 * *",
    timeZone: "Asia/Ho_Chi_Minh",
    region,
    secrets: [openaiKey],
    timeoutSeconds: 540,
  },
  runMonthlyInsights,
)

/** For trying the 1st-of-the-month run in the emulators. */
export const runInsightsNow = inEmulator
  ? onCall({ region, secrets: [openaiKey] }, async () => {
      await runMonthlyInsights()
      return {}
    })
  : undefined
