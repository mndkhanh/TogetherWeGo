// Shared with the tests: keep it dependency-free.
/**
 * The assistant's note on a finished month (functions/src/insights.ts): the facts are worked out
 * here, in code, so every number in the note is right; the model only picks what's worth saying
 * and puts it in a sentence or two.
 */
import {
  addMonths,
  budgetLabel,
  budgetStatus,
  CATEGORY_LABELS,
  monthOf,
  myShare,
  summarize,
  type Budgets,
  type Entry,
  type GroupExpense,
  type Month,
} from "./finance.js"

/** A group expense you're in, with what it was for and the group's name. */
export interface DescribedExpense extends GroupExpense {
  description: string
  groupName: string
}

export interface MonthFacts {
  month_name: string
  previous_month_name: string
  money_in: number
  money_out: number
  left_over: number
  previous_month: { money_in: number; money_out: number }
  /** Each place money went this month or last, with the change in percent (null: none last month). */
  where_it_went: {
    category: string
    this_month: number
    previous_month: number
    change_percent: number | null
  }[]
  biggest_group_expenses: { group: string; what: string; your_share: number; date: string }[]
  biggest_own_spending: { category: string; note: string | null; amount: number; date: string }[]
  budgets: {
    for: string
    budget: number
    spent: number
    state: "over" | "nearly used up" | "fine"
  }[]
}

/** "November 2026" */
export function monthName(month: Month): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
}

const label = (category: string) =>
  category === "groups" ? "Your share in groups" : (CATEGORY_LABELS.out[category] ?? category)

/**
 * What happened in `month` against the month before. Pass entries and group expenses covering
 * both months. Null when there's nothing in `month` to talk about.
 */
export function monthFacts(
  month: Month,
  entries: Entry[],
  groupExpenses: DescribedExpense[],
  uid: string,
  budgets: Budgets,
): MonthFacts | null {
  const now = summarize(month, entries, groupExpenses, uid)
  const before = summarize(addMonths(month, -1), entries, groupExpenses, uid)
  if (now.income === 0 && now.totalSpent === 0) return null

  const categories = new Set([
    ...now.spending.map((s) => s.category),
    ...before.spending.map((s) => s.category),
  ])
  const amountIn = (s: typeof now, category: string) =>
    s.spending.find((x) => x.category === category)?.amount ?? 0
  const where = [...categories]
    .map((category) => {
      const thisMonth = amountIn(now, category)
      const previous = amountIn(before, category)
      return {
        category: label(category),
        this_month: thisMonth,
        previous_month: previous,
        change_percent: previous > 0 ? Math.round(((thisMonth - previous) / previous) * 100) : null,
      }
    })
    .sort((a, b) => b.this_month - a.this_month)

  const inMonth = (date: string) => monthOf(date) === month
  const groupRows = groupExpenses
    .filter((e) => inMonth(e.spentOn))
    .map((e) => ({
      group: e.groupName,
      what: e.description,
      your_share: myShare(e, uid),
      date: e.spentOn,
    }))
    .filter((e) => e.your_share > 0)
    .sort((a, b) => b.your_share - a.your_share)
    .slice(0, 6)
  const ownRows = entries
    .filter((e) => e.kind === "out" && inMonth(e.occurredOn))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((e) => ({
      category: label(e.category),
      note: e.note ?? null,
      amount: e.amount,
      date: e.occurredOn,
    }))

  return {
    month_name: monthName(month),
    previous_month_name: monthName(addMonths(month, -1)),
    money_in: now.income,
    money_out: now.totalSpent,
    left_over: now.net,
    previous_month: { money_in: before.income, money_out: before.totalSpent },
    where_it_went: where,
    biggest_group_expenses: groupRows,
    biggest_own_spending: ownRows,
    budgets: budgetStatus(now, budgets).map((b) => ({
      for: budgetLabel(b.key),
      budget: b.budget,
      spent: b.spent,
      state: b.state === "over" ? "over" : b.state === "near" ? "nearly used up" : "fine",
    })),
  }
}

/** The longest a note may be, in characters (the model is asked for far less). */
export const MAX_INSIGHT_CHARS = 400

export const INSIGHT_INSTRUCTIONS = `You write a short note about someone's money last month, for the top of their private "My money" page in TogetherWeGo, an app for splitting costs with friends in Vietnam.

You get the month's facts as JSON. Write one or two sentences, at most 45 words, in plain English, speaking to them as "you".
- Pick the one or two things most worth knowing: a big change against the month before (say which category and by how much), a budget they went over or nearly used up, or what drove their spending (name the group or the kind of thing, from the expense descriptions, e.g. "mostly group dinners in Đà Lạt trip").
- Use only the numbers and names in the facts; never invent or estimate. Round percentages to whole numbers. Write amounts like 1.250.000 ₫.
- Be plain and friendly, not preachy: no advice unless a budget was gone over, no exclamation marks, no greeting, no emoji, no markdown.
- If the month was quiet or unremarkable, say so briefly with one number.`
