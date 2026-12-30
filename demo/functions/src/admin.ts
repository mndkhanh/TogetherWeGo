/**
 * The AI access page (/settings/ai-access): admins see who may use the AI assistant and turn it
 * on or off for someone by email.
 *
 *   admins/{uid}     grantedAt: may manage AI access (added by hand in the Firebase console, or
 *                    `pnpm ai:access --admin`; you read yours, so the app knows to show the page)
 *   aiAccess/{uid}   see assistant.ts
 */
import { getAuth } from "firebase-admin/auth"
import { FieldValue, getFirestore, type Timestamp } from "firebase-admin/firestore"
import { HttpsError, onCall, type CallableRequest } from "firebase-functions/v2/https"
import { z } from "zod"

import { todayInVietnam, type AiAccessPerson } from "../../src/shared/chat.js"

// Set here: this module is imported before index.ts calls setGlobalOptions (see assistant.ts).
const options = { region: "asia-southeast1" }

async function admin(request: CallableRequest): Promise<string> {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError("unauthenticated", "Sign in first.")
  const me = await getFirestore().doc(`admins/${uid}`).get()
  if (!me.exists) throw new HttpsError("permission-denied", "Only admins can manage AI access.")
  return uid
}

async function people(uids: string[]): Promise<AiAccessPerson[]> {
  if (uids.length === 0) return []
  const db = getFirestore()
  const today = todayInVietnam()
  const [docs, users] = await Promise.all([
    db.getAll(...uids.map((uid) => db.doc(`aiAccess/${uid}`))),
    // getUsers takes at most 100 at a time.
    Promise.all(
      Array.from({ length: Math.ceil(uids.length / 100) }, (_, i) =>
        getAuth().getUsers(uids.slice(i * 100, i * 100 + 100).map((uid) => ({ uid }))),
      ),
    ),
  ])
  const byUid = new Map(users.flatMap((r) => r.users).map((u) => [u.uid, u]))
  return docs
    .filter((d) => d.exists)
    .map((d) => {
      const user = byUid.get(d.id)
      const granted = d.get("grantedAt") as Timestamp | undefined
      const used = d.get("lastUsedAt") as Timestamp | undefined
      return {
        uid: d.id,
        email: user?.email ?? null,
        name: user?.displayName ?? null,
        grantedAt: granted?.toMillis() ?? null,
        lastUsedAt: used?.toMillis() ?? null,
        today: d.get("day") === today ? Number(d.get("count") ?? 0) : 0,
      }
    })
}

/** Everyone with AI access, newest first. */
export const listAiAccess = onCall(options, async (request): Promise<AiAccessPerson[]> => {
  await admin(request)
  const snap = await getFirestore().collection("aiAccess").select().get()
  const list = await people(snap.docs.map((d) => d.id))
  return list.sort((a, b) => (b.grantedAt ?? 0) - (a.grantedAt ?? 0))
})

const setInput = z.object({
  email: z.string().trim().toLowerCase().email("Enter an email address.").max(200),
  on: z.boolean(),
})

/** Turns the AI assistant on or off for whoever signs in with that email. */
export const setAiAccess = onCall(
  options,
  async (request): Promise<{ person: AiAccessPerson | null; email: string }> => {
    await admin(request)
    const parsed = setInput.safeParse(request.data)
    if (!parsed.success) {
      throw new HttpsError("invalid-argument", parsed.error.issues[0]?.message ?? "Invalid input.")
    }
    const { email, on } = parsed.data
    const user = await getAuth()
      .getUserByEmail(email)
      .catch((error: { code?: string }) => {
        if (error.code === "auth/user-not-found") return null
        throw error
      })
    if (!user) {
      throw new HttpsError(
        "not-found",
        `No account uses ${email}. They need to sign in to TogetherWeGo once first.`,
      )
    }
    const ref = getFirestore().doc(`aiAccess/${user.uid}`)
    if (!on) {
      await ref.delete()
      return { person: null, email }
    }
    // Someone who already has it keeps their date and today's count. 6: ALREADY_EXISTS.
    await ref
      .create({ grantedAt: FieldValue.serverTimestamp() })
      .catch((error: { code?: number }) => {
        if (error.code !== 6) throw error
      })
    const [person] = await people([user.uid])
    return { person: person ?? null, email }
  },
)
