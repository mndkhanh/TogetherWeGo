#!/usr/bin/env node
/**
 * Who may use the AI assistant (aiAccess/{uid}; see functions/src/assistant.ts).
 *
 *   pnpm ai:access --emulator someone@example.com           grant, in the local emulators
 *   pnpm ai:access --emulator --revoke someone@example.com  take it away
 *   pnpm ai:access --emulator --list                        who has it
 *   pnpm ai:access --project <id> someone@example.com       on a real project (needs
 *                                                           `gcloud auth application-default login`)
 *   pnpm ai:access --emulator --admin someone@example.com   make them an admin: they get the AI
 *                                                           access page (admins/{uid}) to do this
 *                                                           in the app
 *
 * It lives under functions/ so it can use firebase-admin from there.
 */
import { initializeApp } from "firebase-admin/app"
import { getAuth } from "firebase-admin/auth"
import { FieldValue, getFirestore } from "firebase-admin/firestore"

const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(name)
  if (i === -1) return false
  args.splice(i, 1)
  return true
}
const option = (name) => {
  const i = args.indexOf(name)
  if (i === -1) return undefined
  const [, value] = args.splice(i, 2)
  return value
}

const emulator = flag("--emulator")
const revoke = flag("--revoke")
const list = flag("--list")
const makeAdmin = flag("--admin")
let projectId = option("--project")
const email = args[0]

if (emulator) {
  process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8085"
  process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099"
  projectId ??= "demo-togetherwego"
}
if (!projectId || (!list && !email)) {
  console.error(
    "Usage: pnpm ai:access (--emulator | --project <id>) [--revoke] [--admin] <email> | --list",
  )
  process.exit(2)
}

initializeApp({ projectId })
const db = getFirestore()
const auth = getAuth()

if (list) {
  const snap = await db.collection("aiAccess").get()
  if (snap.empty) console.log("Nobody has AI access yet.")
  for (const doc of snap.docs) {
    const user = await auth.getUser(doc.id).catch(() => null)
    const today = doc.get("day") ? `, ${doc.get("count") ?? 0} questions on ${doc.get("day")}` : ""
    console.log(`${user?.email ?? "(deleted user)"}  ${doc.id}${today}`)
  }
  process.exit(0)
}

const user = await auth.getUserByEmail(email).catch((error) => {
  if (error?.code === "auth/user-not-found") return null
  console.error(error?.message ?? error)
  process.exit(1)
})
if (!user) {
  console.error(`No account with the email ${email}.`)
  process.exit(1)
}
if (makeAdmin) {
  const admin = db.doc(`admins/${user.uid}`)
  if (revoke) await admin.delete()
  else await admin.set({ grantedAt: FieldValue.serverTimestamp() }, { merge: true })
  console.log(
    revoke
      ? `${email} is no longer an admin.`
      : `${email} is an admin: AI access is in their account menu.`,
  )
  process.exit(0)
}
const ref = db.doc(`aiAccess/${user.uid}`)
if (revoke) {
  await ref.delete()
  console.log(`The AI assistant is off for ${email}.`)
} else {
  await ref.set({ grantedAt: FieldValue.serverTimestamp() }, { merge: true })
  console.log(`The AI assistant is on for ${email}: Assistant shows in their sidebar.`)
}
