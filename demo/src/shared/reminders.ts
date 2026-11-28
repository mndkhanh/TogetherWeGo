// Shared by the web app and the Cloud Functions (functions/src/index.ts): keep it dependency-free.
/**
 * When people get emailed about what they owe. Reminders are for real debts only, never more
 * than once a day by hand, and automatic ones are gentle: a few days after the debt appears,
 * then at most once a week, until it's paid.
 */

/** Smaller debts aren't worth an email (or a bank transfer). */
export const MIN_REMINDER = 1_000

const DAY = 24 * 3600_000

/** Between two reminders for the same debt, sent by hand. */
export const MANUAL_COOLDOWN_MS = DAY

/** An automatic reminder waits this long after the debt first appeared… */
export const AUTO_AFTER_MS = 3 * DAY

/** …and this long after the last reminder, by hand or automatic. */
export const AUTO_EVERY_MS = 7 * DAY

/** Whether a reminder by hand may go now; if not, when it can. */
export function manualReminderAllowed(
  lastAt: number | null,
  now: number,
): { ok: true } | { ok: false; at: number } {
  if (lastAt === null || now - lastAt >= MANUAL_COOLDOWN_MS) return { ok: true }
  return { ok: false, at: lastAt + MANUAL_COOLDOWN_MS }
}

/** Whether the daily check should email about a debt it first saw at `firstSeenAt`. */
export function autoReminderDue(
  state: { firstSeenAt: number; lastAt: number | null },
  now: number,
): boolean {
  if (now - state.firstSeenAt < AUTO_AFTER_MS) return false
  return state.lastAt === null || now - state.lastAt >= AUTO_EVERY_MS
}

/** "just now", "3 hours ago", "2 days ago". */
export function timeAgo(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? "" : "s"} ago`
}
