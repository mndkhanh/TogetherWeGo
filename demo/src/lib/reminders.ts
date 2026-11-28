import { collection, doc, serverTimestamp, setDoc, Timestamp } from "firebase/firestore"

import { useLive, type Live } from "@/lib/data"
import { db } from "@/lib/firebase"
import { callFunction } from "@/lib/payments"

/**
 * Reminder emails about what people owe. Sending goes through the `remindDebtor` function
 * (functions/src/index.ts), which works out the debt and limits how often; the switches below
 * are written directly under the security rules.
 */

export interface ReminderState {
  from: string
  to: string
  lastAt: Date | null
  /** Who sent the last one: the person owed, or "auto" for the weekly email. */
  lastBy: string | null
}

const toDate = (v: unknown) => (v instanceof Timestamp ? v.toDate() : null)

/** The reminders sent in a group, by "debtor_creditor". */
export function useReminders(groupId: string): Live<Map<string, ReminderState>> {
  const live = useLive(
    `reminders:${groupId}`,
    () => collection(db, "groups", groupId, "reminders"),
    (_id, d): ReminderState => ({
      from: d.from,
      to: d.to,
      lastAt: toDate(d.lastAt),
      lastBy: d.lastBy ?? null,
    }),
  )
  if (!live.data) return { data: undefined, error: live.error }
  return { data: new Map(live.data.map((r) => [`${r.from}_${r.to}`, r])), error: null }
}

/** Emails `debtor` that they owe you. Returns the amount the email said. */
export async function remindDebtor(groupId: string, debtor: string): Promise<number> {
  const { amount } = await callFunction<{ groupId: string; debtor: string }, { amount: number }>(
    "remindDebtor",
    { groupId, debtor },
  )
  return amount
}

/** Whether you've turned on weekly reminder emails to whoever owes you in the group. */
export function useAutoReminders(groupId: string, uid: string): Live<boolean> {
  const live = useLive(
    `auto-reminders:${groupId}:${uid}`,
    () => doc(db, "groups", groupId, "autoReminders", uid),
    (_id, d) => d.on === true,
  )
  return { data: live.data ? (live.data[0] ?? false) : undefined, error: live.error }
}

export function setAutoReminders(groupId: string, uid: string, on: boolean) {
  return setDoc(doc(db, "groups", groupId, "autoReminders", uid), {
    on,
    updatedAt: serverTimestamp(),
  })
}

/** Whether you get reminder emails at all (yes unless you turned them off). */
export function useReminderEmails(uid: string): Live<boolean> {
  const live = useLive(
    `notification-prefs:${uid}`,
    () => doc(db, "notificationPrefs", uid),
    (_id, d) => d.reminderEmails !== false,
  )
  return { data: live.data ? (live.data[0] ?? true) : undefined, error: live.error }
}

export function setReminderEmails(uid: string, on: boolean) {
  return setDoc(doc(db, "notificationPrefs", uid), {
    reminderEmails: on,
    updatedAt: serverTimestamp(),
  })
}
