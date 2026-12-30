import {
  collection,
  doc,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore"

import { useLive, type Live } from "@/lib/data"
import { db } from "@/lib/firebase"

/**
 * Your notifications (the bell): what others did that concerns you, written by the functions
 * (functions/src/notify.ts). You can only read them and mark them read.
 */
export interface Notification {
  id: string
  kind:
    | "expense-added"
    | "expense-changed"
    | "expense-deleted"
    | "expense-restored"
    | "reminder"
    | "paid"
    | "payment-removed"
    /** The assistant's note on last month: opens My money. */
    | "insight"
  groupId: string
  title: string
  body: string
  tab: "expenses" | "balances"
  /** Null for a moment while the server stamps it. */
  createdAt: Date | null
  read: boolean
}

/** How many the bell keeps: older ones aren't shown. */
export const NOTIFICATIONS_SHOWN = 30

export function useNotifications(uid: string): Live<Notification[]> {
  return useLive(
    `notifications:${uid}`,
    () =>
      query(
        collection(db, "users", uid, "notifications"),
        orderBy("createdAt", "desc"),
        limit(NOTIFICATIONS_SHOWN),
      ),
    (id, d): Notification => ({
      id,
      kind: d.kind,
      groupId: d.groupId,
      title: d.title,
      body: d.body,
      tab: d.tab === "balances" ? "balances" : "expenses",
      createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toDate() : null,
      read: d.readAt != null,
    }),
  )
}

export function markRead(uid: string, id: string) {
  return updateDoc(doc(db, "users", uid, "notifications", id), { readAt: serverTimestamp() })
}

export function markAllRead(uid: string, ids: string[]) {
  const batch = writeBatch(db)
  for (const id of ids) {
    batch.update(doc(db, "users", uid, "notifications", id), { readAt: serverTimestamp() })
  }
  return batch.commit()
}
