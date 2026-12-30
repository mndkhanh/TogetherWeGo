import { doc, onSnapshot } from "firebase/firestore"
import * as React from "react"

import { db } from "@/lib/firebase"
import { callFunction } from "@/lib/payments"
import type { AiAccessPerson } from "@/shared/chat"

export type { AiAccessPerson } from "@/shared/chat"

/** Whether you may manage AI access (admins/{uid}, added by hand). Undefined while loading. */
export function useIsAdmin(uid: string): boolean | undefined {
  const [admin, setAdmin] = React.useState<{ uid: string; admin: boolean }>()
  React.useEffect(
    () =>
      onSnapshot(
        doc(db, "admins", uid),
        (snap) => setAdmin({ uid, admin: snap.exists() }),
        () => setAdmin({ uid, admin: false }),
      ),
    [uid],
  )
  return admin?.uid === uid ? admin.admin : undefined
}

export function listAiAccess() {
  return callFunction<void, AiAccessPerson[]>("listAiAccess")
}

export function setAiAccess(email: string, on: boolean) {
  return callFunction<
    { email: string; on: boolean },
    { person: AiAccessPerson | null; email: string }
  >("setAiAccess", { email, on })
}

/** A readable message for a failed call: the function's own words where it gave them. */
export function adminErrorMessage(e: unknown): string {
  const code = (e as { code?: string }).code ?? ""
  const message = (e as { message?: string }).message
  if (/permission-denied|not-found|invalid-argument|unauthenticated/.test(code) && message) {
    // The SDK adds the HTTP status ("… [404]"), as in callErrorMessage.
    return message.replace(/\s*\[\d{3}\]$/, "")
  }
  if (/unavailable|deadline-exceeded/.test(code)) return "Couldn't reach the server. Try again."
  return "Something went wrong. Try again."
}
