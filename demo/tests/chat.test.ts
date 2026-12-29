import { describe, expect, it } from "vitest"

import {
  chatTitle,
  checkDraft,
  checkEntry,
  photoNumber,
  historyText,
  todayInVietnam,
  type DraftGroup,
  type ProposedExpense,
} from "../src/shared/chat"

const group: DraftGroup = {
  id: "g1",
  name: "Đà Lạt trip",
  members: [
    { uid: "minh", name: "Minh Nguyễn" },
    { uid: "lan", name: "Lan Trần" },
    { uid: "ha", name: "Hà" },
  ],
}

const proposal = (over: Partial<ProposedExpense> = {}): ProposedExpense => ({
  group_id: "g1",
  description: "  Lẩu gà lá é  ",
  amount: 600000,
  paid_by: "minh",
  participants: ["minh", "lan", "ha"],
  split: "equal",
  values: null,
  spent_on: "2026-12-27",
  reference: null,
  ...over,
})

const TODAY = "2026-12-30"

describe("checkDraft", () => {
  it("turns a good proposal into a draft the form would save", () => {
    const check = checkDraft(proposal(), group, TODAY)
    expect(check).toEqual({
      ok: true,
      draft: {
        type: "expense",
        groupId: "g1",
        groupName: "Đà Lạt trip",
        description: "Lẩu gà lá é",
        amount: 600000,
        paidBy: "minh",
        participants: ["minh", "lan", "ha"],
        split: "equal",
        weights: null,
        spentOn: "2026-12-27",
        reference: null,
        names: { minh: "Minh Nguyễn", lan: "Lan Trần", ha: "Hà" },
      },
    })
  })

  it("defaults the date to today and accepts people by exact name", () => {
    const check = checkDraft(
      proposal({ spent_on: null, paid_by: "lan trần", participants: ["Lan Trần", "minh"] }),
      group,
      TODAY,
    )
    expect(check.ok && check.draft).toMatchObject({
      spentOn: TODAY,
      paidBy: "lan",
      participants: ["lan", "minh"],
    })
  })

  it("stores shares in halves, as the form does", () => {
    const check = checkDraft(
      proposal({ split: "shares", participants: ["minh", "lan"], values: [1, 1.5] }),
      group,
      TODAY,
    )
    expect(check.ok && check.draft.weights).toEqual([2, 3])
    expect(checkDraft(proposal({ split: "shares", values: [1, 1.25, 1] }), group, TODAY).ok).toBe(
      false,
    )
  })

  it("needs exact amounts to add up to the total", () => {
    const good = checkDraft(
      proposal({ split: "amounts", values: [300000, 200000, 100000] }),
      group,
      TODAY,
    )
    expect(good.ok && good.draft.weights).toEqual([300000, 200000, 100000])
    const bad = checkDraft(
      proposal({ split: "amounts", values: [300000, 200000, 0] }),
      group,
      TODAY,
    )
    expect(bad.ok).toBe(false)
    const short = checkDraft(
      proposal({ split: "amounts", values: [300000, 200000, 50000] }),
      group,
      TODAY,
    )
    expect(short).toEqual({
      ok: false,
      problem: "The amounts add up to 550000, not the total 600000.",
    })
  })

  it("refuses what the rules would refuse", () => {
    const refused = [
      proposal({ description: "   " }),
      proposal({ amount: 0 }),
      proposal({ amount: 12.5 }),
      proposal({ amount: 20_000_000_000 }),
      proposal({ paid_by: "stranger" }),
      proposal({ participants: [] }),
      proposal({ participants: ["minh", "stranger"] }),
      proposal({ spent_on: "2026-12-31" }),
      proposal({ spent_on: "2026-02-30" }),
      proposal({ split: "shares", values: [1, 1] }),
    ]
    for (const p of refused) expect(checkDraft(p, group, TODAY).ok).toBe(false)
  })

  it("keeps a trimmed reference, and drops duplicate people", () => {
    const check = checkDraft(
      proposal({ reference: "  TWG8F2K bun cha ", participants: ["minh", "minh", "lan"] }),
      group,
      TODAY,
    )
    expect(check.ok && check.draft).toMatchObject({
      reference: "TWG8F2K bun cha",
      participants: ["minh", "lan"],
    })
  })
})

describe("checkEntry", () => {
  it("drafts a My money entry the rules would accept", () => {
    expect(
      checkEntry(
        { kind: "out", amount: 65000, category: "food", note: "  Lunch  ", occurred_on: null },
        TODAY,
      ),
    ).toEqual({
      ok: true,
      draft: {
        type: "entry",
        kind: "out",
        amount: 65000,
        category: "food",
        note: "Lunch",
        occurredOn: TODAY,
      },
    })
  })

  it("keeps categories to the kind, as the rules do", () => {
    const pay = { kind: "in", amount: 25_000_000, note: null, occurred_on: "2026-12-05" } as const
    expect(checkEntry({ ...pay, category: "salary" }, TODAY).ok).toBe(true)
    expect(checkEntry({ ...pay, category: "food" }, TODAY)).toEqual({
      ok: false,
      problem: "For money in, category must be one of: salary, freelance, gift, refund, other.",
    })
  })

  it("refuses bad amounts and dates", () => {
    const base = { kind: "out", category: "bills", note: null } as const
    expect(checkEntry({ ...base, amount: 0, occurred_on: null }, TODAY).ok).toBe(false)
    expect(checkEntry({ ...base, amount: 1.5, occurred_on: null }, TODAY).ok).toBe(false)
    expect(checkEntry({ ...base, amount: 100, occurred_on: "2026-12-31" }, TODAY).ok).toBe(false)
    expect(checkEntry({ ...base, amount: 100, occurred_on: "30/12/2026" }, TODAY).ok).toBe(false)
  })
})

describe("historyText", () => {
  it("tells the model about photos and what became of drafts", () => {
    const check = checkDraft(proposal(), group, TODAY)
    if (!check.ok) throw new Error(check.problem)
    const { draft } = check
    expect(historyText({ text: "", photos: 1 })).toBe("(sent a photo, already read)")
    expect(historyText({ text: "Sort these", photos: 3 })).toBe(
      "Sort these\n(sent 3 photos, already read)",
    )
    expect(historyText({ text: "Here it is.", drafts: [draft], draftState: ["added"] })).toBe(
      'Here it is.\n(Draft card: "Lẩu gà lá é", 600000 dong, in Đà Lạt trip: they added it.)',
    )
    const lunch = checkEntry(
      { kind: "out", amount: 65000, category: "food", note: "Lunch", occurred_on: null },
      TODAY,
    )
    if (!lunch.ok) throw new Error(lunch.problem)
    expect(historyText({ text: "Done.", drafts: [lunch.draft], draftState: ["new"] })).toBe(
      'Done.\n(My money draft: money out, 65000 dong, Food and drink, "Lunch": not added yet.)',
    )
  })
})

describe("todayInVietnam", () => {
  it("is already tomorrow in Vietnam late in the evening UTC", () => {
    expect(todayInVietnam(new Date("2026-12-29T18:30:00Z"))).toBe("2026-12-30")
  })
})

describe("chatTitle", () => {
  it("is the start of the first question", () => {
    expect(chatTitle("  Who do I owe?\nand more", 0)).toBe("Who do I owe?")
    expect(chatTitle("x".repeat(80), 0)).toBe(`${"x".repeat(57)}…`)
  })

  it("names the photos when there's no text", () => {
    expect(chatTitle("", 1)).toBe("A photo")
    expect(chatTitle("  ", 3)).toBe("3 photos")
  })
})

describe("photoNumber", () => {
  it("keeps only a photo the question really had", () => {
    expect(photoNumber(2, 3)).toBe(2)
    expect(photoNumber(4, 3)).toBeNull()
    expect(photoNumber(0, 3)).toBeNull()
    expect(photoNumber(1.5, 3)).toBeNull()
    expect(photoNumber(null, 3)).toBeNull()
    expect(photoNumber(1, 0)).toBeNull()
  })
})
