import { describe, expect, it } from "vitest"

import {
  addMonths,
  budgetLabel,
  budgetStatus,
  monthRange,
  myShare,
  summarize,
  type Entry,
  type GroupExpense,
} from "../src/shared/finance"
import { monthFacts, type DescribedExpense } from "../src/shared/insight"

const entry = (over: Partial<Entry>): Entry => ({
  id: Math.random().toString(36),
  kind: "out",
  amount: 100_000,
  category: "food",
  note: null,
  occurredOn: "2026-12-05",
  ...over,
})

const expense = (over: Partial<GroupExpense>): GroupExpense => ({
  groupId: "trip",
  amount: 300_000,
  paidBy: "lan",
  participants: ["me", "lan", "minh"],
  spentOn: "2026-12-10",
  deleted: false,
  ...over,
})

describe("months", () => {
  it("steps across years", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01")
    expect(addMonths("2026-01", -1)).toBe("2025-12")
    expect(addMonths("2026-07", -5)).toBe("2026-02")
  })
  it("gives the range for date queries", () => {
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2027-01-01" })
  })
})

describe("myShare", () => {
  it("is your part of the split, whoever paid", () => {
    expect(myShare(expense({}), "me")).toBe(100_000)
    expect(myShare(expense({ weights: [2, 1, 1] }), "me")).toBe(150_000)
  })
  it("is nothing for expenses you weren't in, or that were deleted", () => {
    expect(myShare(expense({ participants: ["lan", "minh"] }), "me")).toBe(0)
    expect(myShare(expense({ deleted: true }), "me")).toBe(0)
  })
})

describe("summarize", () => {
  const entries = [
    entry({ kind: "in", category: "salary", amount: 25_000_000 }),
    entry({ category: "home", amount: 4_500_000 }),
    entry({ category: "food", amount: 300_000 }),
    entry({ category: "food", amount: 200_000, occurredOn: "2026-11-20" }),
  ]
  const groupExpenses = [
    expense({}),
    expense({ groupId: "coffee", amount: 90_000, participants: ["me", "lan"] }),
    expense({ spentOn: "2026-10-02" }),
    expense({ deleted: true }),
  ]
  const s = summarize("2026-12", entries, groupExpenses, "me")

  it("adds up this month", () => {
    expect(s.income).toBe(25_000_000)
    expect(s.personalSpent).toBe(4_800_000)
    expect(s.groupShare).toBe(145_000)
    expect(s.totalSpent).toBe(4_945_000)
    expect(s.net).toBe(25_000_000 - 4_945_000)
  })

  it("splits spending by category, groups included, biggest first", () => {
    expect(s.spending).toEqual([
      { category: "home", amount: 4_500_000 },
      { category: "food", amount: 300_000 },
      { category: "groups", amount: 145_000 },
    ])
    expect(s.shareByGroup.get("trip")).toBe(100_000)
    expect(s.shareByGroup.get("coffee")).toBe(45_000)
  })

  it("covers the last six months, oldest first", () => {
    expect(s.trend.map((t) => t.month)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ])
    expect(s.trend[3]).toEqual({ month: "2026-10", moneyIn: 0, moneyOut: 100_000 })
    expect(s.trend[4]).toEqual({ month: "2026-11", moneyIn: 0, moneyOut: 200_000 })
    expect(s.trend[5]).toEqual({ month: "2026-12", moneyIn: 25_000_000, moneyOut: 4_945_000 })
  })
})

describe("budgets", () => {
  const month = summarize(
    "2026-12",
    [
      entry({ amount: 1_800_000, category: "food" }),
      entry({ amount: 600_000, category: "fun" }),
      entry({ amount: 50_000, category: "transport" }),
      entry({ kind: "in", amount: 20_000_000, category: "salary" }),
    ],
    [expense({ amount: 900_000 })],
    "me",
  )

  it("says how much of each budget is used, total first", () => {
    const status = budgetStatus(month, { food: 2_000_000, fun: 500_000, total: 5_000_000 })
    expect(status.map((s) => [s.key, s.spent, s.left, s.state])).toEqual([
      ["total", 2_750_000, 2_250_000, "ok"],
      ["food", 1_800_000, 200_000, "near"],
      ["fun", 600_000, -100_000, "over"],
    ])
  })

  it("counts group expenses toward the groups budget, not a category", () => {
    const [groups] = budgetStatus(month, { groups: 250_000 })
    expect(groups).toMatchObject({ key: "groups", spent: 300_000, state: "over" })
  })

  it("lists a budget with nothing spent, and leaves out unset ones", () => {
    expect(budgetStatus(month, { health: 300_000, travel: 0 })).toEqual([
      { key: "health", budget: 300_000, spent: 0, left: 300_000, used: 0, state: "ok" },
    ])
    expect(budgetLabel("total")).toBe("All money out")
    expect(budgetLabel("groups")).toBe("Your share in groups")
    expect(budgetLabel("food")).toBe("Food and drink")
  })
})

describe("the month's note", () => {
  const trip = (over: Partial<DescribedExpense>): DescribedExpense => ({
    ...expense(over),
    description: "Dinner",
    groupName: "Đà Lạt trip",
    ...over,
  })

  it("compares each category with the month before, from code, not the model", () => {
    const facts = monthFacts(
      "2026-12",
      [
        entry({ amount: 1_000_000, category: "food", occurredOn: "2026-11-10" }),
        entry({ amount: 1_300_000, category: "food", occurredOn: "2026-12-03", note: "Phở" }),
        entry({ kind: "in", amount: 20_000_000, category: "salary", occurredOn: "2026-12-01" }),
      ],
      [
        trip({ amount: 1_500_000, description: "Lẩu gà lá é" }),
        trip({ amount: 300_000, spentOn: "2026-11-20" }),
        trip({ amount: 600_000, participants: ["lan", "minh"] }),
      ],
      "me",
      { food: 1_200_000 },
    )!
    expect(facts.month_name).toBe("December 2026")
    expect(facts.previous_month_name).toBe("November 2026")
    expect(facts.money_out).toBe(1_800_000)
    expect(facts.previous_month.money_out).toBe(1_100_000)
    expect(facts.where_it_went).toEqual([
      {
        category: "Food and drink",
        this_month: 1_300_000,
        previous_month: 1_000_000,
        change_percent: 30,
      },
      {
        category: "Your share in groups",
        this_month: 500_000,
        previous_month: 100_000,
        change_percent: 400,
      },
    ])
    // Only expenses you're in, this month, biggest share first.
    expect(facts.biggest_group_expenses).toEqual([
      { group: "Đà Lạt trip", what: "Lẩu gà lá é", your_share: 500_000, date: "2026-12-10" },
    ])
    expect(facts.biggest_own_spending[0]).toMatchObject({ note: "Phở", amount: 1_300_000 })
    expect(facts.budgets).toEqual([
      { for: "Food and drink", budget: 1_200_000, spent: 1_300_000, state: "over" },
    ])
  })

  it("has nothing to say about an empty month", () => {
    const old = entry({ occurredOn: "2026-11-02" })
    expect(monthFacts("2026-12", [old], [], "me", {})).toBeNull()
  })

  it("gives no percentage when there was nothing the month before", () => {
    const facts = monthFacts("2026-12", [entry({ category: "travel" })], [], "me", {})!
    expect(facts.where_it_went[0]).toMatchObject({ category: "Travel", change_percent: null })
  })
})
