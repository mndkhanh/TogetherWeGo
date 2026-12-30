// Shared with the tests: keep it dependency-free.
/**
 * My money: your own income and spending (users/{uid}/entries), plus your share of what your
 * groups spent, month by month. Amounts are whole dong.
 */
import { expenseShares, type ExpenseLike } from "./money.js"

export type EntryKind = "in" | "out"

/** Same lists as firestore.rules (entryOk). */
export const CATEGORIES = {
  in: ["salary", "freelance", "gift", "refund", "other"],
  out: ["food", "transport", "home", "bills", "shopping", "health", "fun", "travel", "other"],
} as const satisfies Record<EntryKind, readonly string[]>

export type Category = (typeof CATEGORIES)[EntryKind][number]

export const CATEGORY_LABELS: Record<EntryKind, Record<string, string>> = {
  in: {
    salary: "Pay",
    freelance: "Side work",
    gift: "Gift",
    refund: "Refund",
    other: "Other income",
  },
  out: {
    food: "Food and drink",
    transport: "Getting around",
    home: "Home and rent",
    bills: "Bills",
    shopping: "Shopping",
    health: "Health",
    fun: "Going out",
    travel: "Travel",
    other: "Other",
  },
}

export interface Entry {
  id: string
  kind: EntryKind
  amount: number
  category: string
  note: string | null
  /** YYYY-MM-DD */
  occurredOn: string
}

/** A group expense you're part of, with the group it's in. */
export interface GroupExpense extends ExpenseLike {
  groupId: string
  spentOn: string
  deleted: boolean
}

/** "2026-12" */
export type Month = string

export const monthOf = (isoDate: string): Month => isoDate.slice(0, 7)

export function addMonths(month: Month, n: number): Month {
  const [y, m] = month.split("-").map(Number) as [number, number]
  const index = y * 12 + (m - 1) + n
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`
}

/** The first day of a month and of the next one, for date-range queries. */
export function monthRange(month: Month): { from: string; to: string } {
  return { from: `${month}-01`, to: `${addMonths(month, 1)}-01` }
}

/** Your share of one expense (0 if you weren't in it, or it was deleted). */
export function myShare(expense: GroupExpense, uid: string): number {
  if (expense.deleted || !expense.participants.includes(uid)) return 0
  return expenseShares(expense).get(uid) ?? 0
}

export interface MonthTotals {
  month: Month
  moneyIn: number
  moneyOut: number
}

export interface FinanceSummary {
  month: Month
  income: number
  /** Your own entries, money out. */
  personalSpent: number
  /** Your share of what your groups spent. */
  groupShare: number
  totalSpent: number
  /** What's left: income minus everything spent. Negative when you spent more. */
  net: number
  /** Biggest first: your categories, and "groups" for your share in groups. */
  spending: { category: string; amount: number }[]
  /** The six months up to and including this one, oldest first. */
  trend: MonthTotals[]
  /** This month's share per group. */
  shareByGroup: Map<string, number>
}

export const TREND_MONTHS = 6

/**
 * One month's picture from your entries and your groups' expenses. Pass at least the last six
 * months of both, for the trend.
 */
export function summarize(
  month: Month,
  entries: Entry[],
  groupExpenses: GroupExpense[],
  uid: string,
): FinanceSummary {
  const months = Array.from({ length: TREND_MONTHS }, (_, i) =>
    addMonths(month, i - TREND_MONTHS + 1),
  )
  const trend = new Map<Month, MonthTotals>(
    months.map((m) => [m, { month: m, moneyIn: 0, moneyOut: 0 }]),
  )
  const categories = new Map<string, number>()
  const shareByGroup = new Map<string, number>()
  let income = 0
  let personalSpent = 0
  let groupShare = 0

  for (const entry of entries) {
    const m = monthOf(entry.occurredOn)
    const bucket = trend.get(m)
    if (entry.kind === "in") {
      if (bucket) bucket.moneyIn += entry.amount
      if (m === month) income += entry.amount
    } else {
      if (bucket) bucket.moneyOut += entry.amount
      if (m === month) {
        personalSpent += entry.amount
        categories.set(entry.category, (categories.get(entry.category) ?? 0) + entry.amount)
      }
    }
  }
  for (const expense of groupExpenses) {
    const share = myShare(expense, uid)
    if (share === 0) continue
    const m = monthOf(expense.spentOn)
    const bucket = trend.get(m)
    if (bucket) bucket.moneyOut += share
    if (m === month) {
      groupShare += share
      shareByGroup.set(expense.groupId, (shareByGroup.get(expense.groupId) ?? 0) + share)
    }
  }

  const spending = [...categories].map(([category, amount]) => ({ category, amount }))
  if (groupShare > 0) spending.push({ category: "groups", amount: groupShare })
  spending.sort((a, b) => b.amount - a.amount)

  const totalSpent = personalSpent + groupShare
  return {
    month,
    income,
    personalSpent,
    groupShare,
    totalSpent,
    net: income - totalSpent,
    spending,
    trend: [...trend.values()],
    shareByGroup,
  }
}

// ---------- Budgets ----------

/**
 * What a monthly budget can be set for: a money-out category, your share of group spending
 * (group expenses have no category), or everything going out. Same list as firestore.rules
 * (budgetsOk).
 */
export const BUDGET_KEYS = [...CATEGORIES.out, "groups", "total"] as const
export type BudgetKey = (typeof BUDGET_KEYS)[number]
/** Monthly limits in dong (users/{uid}/budgets/monthly); a key that's missing has none. */
export type Budgets = Partial<Record<BudgetKey, number>>
/** The most a budget can be. */
export const MAX_BUDGET = 10_000_000_000
/** From this share of a budget on, it's "nearly used up". */
export const NEAR_BUDGET = 0.8

export function budgetLabel(key: string): string {
  if (key === "total") return "All money out"
  if (key === "groups") return "Your share in groups"
  return CATEGORY_LABELS.out[key] ?? key
}

export interface BudgetStatus {
  key: BudgetKey
  budget: number
  spent: number
  /** Budget minus spent; negative when over. */
  left: number
  /** spent / budget: 1 is exactly used up. */
  used: number
  state: "ok" | "near" | "over"
}

/** How far each budget you set is used up in the summary's month. Total first, then by `BUDGET_KEYS`. */
export function budgetStatus(summary: FinanceSummary, budgets: Budgets): BudgetStatus[] {
  const spentOn = (key: BudgetKey) =>
    key === "total"
      ? summary.totalSpent
      : key === "groups"
        ? summary.groupShare
        : (summary.spending.find((s) => s.category === key)?.amount ?? 0)
  const order: BudgetKey[] = ["total", ...BUDGET_KEYS.filter((k) => k !== "total")]
  return order.flatMap((key) => {
    const budget = budgets[key]
    if (!budget || budget <= 0) return []
    const spent = spentOn(key)
    const used = spent / budget
    return [
      {
        key,
        budget,
        spent,
        left: budget - spent,
        used,
        state: spent > budget ? "over" : used >= NEAR_BUDGET ? "near" : "ok",
      },
    ]
  })
}
