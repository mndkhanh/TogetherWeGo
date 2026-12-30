import { describe, expect, it } from "vitest"

import {
  addMonths,
  monthRange,
  myShare,
  summarize,
  type Entry,
  type GroupExpense,
} from "../src/shared/finance"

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
