import { describe, expect, it } from "vitest"

import {
  AUTO_AFTER_MS,
  AUTO_EVERY_MS,
  autoReminderDue,
  manualReminderAllowed,
  timeAgo,
} from "../src/shared/reminders"

const DAY = 24 * 3600_000
const t0 = Date.UTC(2026, 10, 1)

describe("reminders by hand", () => {
  it("go at most once a day", () => {
    expect(manualReminderAllowed(null, t0)).toEqual({ ok: true })
    expect(manualReminderAllowed(t0, t0 + DAY - 1)).toEqual({ ok: false, at: t0 + DAY })
    expect(manualReminderAllowed(t0, t0 + DAY)).toEqual({ ok: true })
  })
})

describe("weekly reminders", () => {
  it("wait 3 days after a debt appears, then go at most once a week", () => {
    const fresh = { firstSeenAt: t0, lastAt: null }
    expect(autoReminderDue(fresh, t0 + AUTO_AFTER_MS - 1)).toBe(false)
    expect(autoReminderDue(fresh, t0 + AUTO_AFTER_MS)).toBe(true)
    const sent = { firstSeenAt: t0, lastAt: t0 + 3 * DAY }
    expect(autoReminderDue(sent, t0 + 3 * DAY + AUTO_EVERY_MS - 1)).toBe(false)
    expect(autoReminderDue(sent, t0 + 3 * DAY + AUTO_EVERY_MS)).toBe(true)
  })

  it("count a reminder sent by hand, so nobody gets two in a week", () => {
    expect(autoReminderDue({ firstSeenAt: t0, lastAt: t0 + 4 * DAY }, t0 + 5 * DAY)).toBe(false)
  })
})

describe("timeAgo", () => {
  it("says it plainly", () => {
    expect(timeAgo(t0, t0 + 20_000)).toBe("just now")
    expect(timeAgo(t0, t0 + 5 * 60_000)).toBe("5 min ago")
    expect(timeAgo(t0, t0 + 3600_000)).toBe("1 hour ago")
    expect(timeAgo(t0, t0 + 2 * DAY)).toBe("2 days ago")
  })
})
