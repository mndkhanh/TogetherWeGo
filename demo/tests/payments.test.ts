/**
 * Bank-transfer payments and the SePay webhook, end to end against the emulators (Auth,
 * Firestore, Functions). Run with `pnpm test:payments`.
 */
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app"
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from "firebase/auth"
import {
  addDoc,
  arrayUnion,
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  deleteField,
  serverTimestamp,
  Timestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from "firebase/firestore"
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { formatVnd } from "../src/shared/money"

const PROJECT = "demo-togetherwego"
const WEBHOOK = `http://127.0.0.1:5001/${PROJECT}/asia-southeast1/sepayWebhook`
const stamp = Date.now()
const apps: FirebaseApp[] = []

interface Client {
  uid: string
  db: Firestore
  call: <T = unknown>(name: string, data?: unknown) => Promise<T>
}

async function client(name: string): Promise<Client> {
  const app = initializeApp({ apiKey: "demo-key", projectId: PROJECT }, `${name}-${stamp}`)
  apps.push(app)
  const auth = getAuth(app)
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true })
  const db = getFirestore(app)
  connectFirestoreEmulator(db, "127.0.0.1", 8085)
  const functions = getFunctions(app, "asia-southeast1")
  connectFunctionsEmulator(functions, "127.0.0.1", 5001)
  const { user } = await createUserWithEmailAndPassword(
    auth,
    `${name}${stamp}@example.test`,
    "password123",
  )
  return {
    uid: user.uid,
    db,
    call: async <T>(fn: string, data?: unknown) =>
      (await httpsCallable(functions, fn)(data)).data as T,
  }
}

function webhook(key: string, body: Record<string, unknown>) {
  return fetch(WEBHOOK, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Apikey ${key}` },
    body: JSON.stringify({
      gateway: "Vietcombank",
      transactionDate: "2026-11-26 20:00:00",
      transferType: "in",
      ...body,
    }),
  })
}

async function rejected(p: Promise<unknown>): Promise<string> {
  try {
    await p
  } catch (e) {
    return (e as { code?: string }).code ?? "error"
  }
  throw new Error("expected a rejection")
}

let an: Client, binh: Client, mallory: Client
const groupId = `g-${stamp}`

const otherGroupId = `g2-${stamp}`

/** Each group gets its own invite code (codes are unique across groups). */
async function makeGroup(id: string, CODE: string, owner: Client, others: Client[]) {
  const batch = writeBatch(owner.db)
  const expiresAt = Timestamp.fromMillis(Date.now() + 24 * 3_600_000)
  batch.set(doc(owner.db, "invites", CODE), { groupId: id, expiresAt })
  batch.set(doc(owner.db, "groups", id), {
    name: "Trip",
    ownerId: owner.uid,
    inviteCode: CODE,
    inviteExpiresAt: expiresAt,
    memberIds: [owner.uid],
    createdAt: serverTimestamp(),
  })
  batch.set(doc(owner.db, "groups", id, "members", owner.uid), {
    uid: owner.uid,
    name: "Owner",
    role: "owner",
    code: CODE,
    joinedAt: serverTimestamp(),
  })
  await batch.commit()
  for (const c of others) {
    const join = writeBatch(c.db)
    join.set(doc(c.db, "groups", id, "members", c.uid), {
      uid: c.uid,
      name: "Member",
      role: "member",
      code: CODE,
      joinedAt: serverTimestamp(),
    })
    join.update(doc(c.db, "groups", id), { memberIds: arrayUnion(c.uid) })
    await join.commit()
  }
}

async function addExpense(c: Client, id: string, amount: number, participants: string[]) {
  await addDoc(collection(c.db, "groups", id, "expenses"), {
    description: "Homestay",
    amount,
    paidBy: c.uid,
    participants,
    spentOn: "2026-11-20",
    createdBy: c.uid,
    createdAt: serverTimestamp(),
  })
}

beforeAll(async () => {
  ;[an, binh, mallory] = await Promise.all([client("an"), client("binh"), client("mallory")])
  // Bình owes An 500k here. Mallory got hold of the invite link and joined too.
  await makeGroup(groupId, "PAYTESTA", an, [binh, mallory])
  await addExpense(an, groupId, 1_000_000, [an.uid, binh.uid])
  // And An owes Bình 50k in another group.
  await makeGroup(otherGroupId, "PAYTESTB", binh, [an])
  await addExpense(binh, otherGroupId, 100_000, [an.uid, binh.uid])
}, 60_000)

afterAll(async () => {
  await Promise.all(apps.map((a) => deleteApp(a)))
})

/** Waits (up to 15 s) for the server's recount to say what `check` wants. */
async function balancesOf(c: Client, id: string, check: (d: Record<string, unknown>) => boolean) {
  const until = Date.now() + 15_000
  for (;;) {
    const d = (await getDoc(doc(c.db, "groups", id, "summary", "balances"))).data()
    if (d && check(d)) return d
    if (Date.now() > until) throw new Error(`balances never matched: ${JSON.stringify(d)}`)
    await new Promise((r) => setTimeout(r, 300))
  }
}

describe("running balances", () => {
  it("are counted by the server when money changes, and only it writes them", async () => {
    const id = `g3-${stamp}`
    await makeGroup(id, "PAYTESTC", an, [binh])
    await addExpense(an, id, 300_000, [an.uid, binh.uid])
    let d = await balancesOf(an, id, (d) => d.expenseCount === 1)
    expect(d.net).toEqual({ [an.uid]: 150_000, [binh.uid]: -150_000 })
    expect(d.spent).toEqual({ [an.uid]: 150_000, [binh.uid]: 150_000 })

    // Bình records what An paid for him; then pays An back in cash.
    const taxi = await addDoc(collection(binh.db, "groups", id, "expenses"), {
      description: "Taxi",
      amount: 100_000,
      paidBy: an.uid,
      participants: [binh.uid],
      spentOn: "2026-11-21",
      createdBy: binh.uid,
      createdAt: serverTimestamp(),
    })
    await addDoc(collection(an.db, "groups", id, "payments"), {
      from: binh.uid,
      to: an.uid,
      amount: 250_000,
      note: "",
      createdBy: an.uid,
      createdAt: serverTimestamp(),
    })
    d = await balancesOf(an, id, (d) => d.expenseCount === 2 && d.paymentCount === 1)
    expect(d.net).toEqual({})

    // A deleted expense counts for nothing, and the change is credited to whoever deleted it
    // (not to who added it).
    const lastChange = async (by: string) => {
      const until = Date.now() + 15_000
      for (;;) {
        const got = (await getDoc(doc(an.db, "groups", id, "summary", "activity"))).data()?.by
        if (got === by || Date.now() > until) return got
        await new Promise((r) => setTimeout(r, 300))
      }
    }
    await updateDoc(taxi, { deletedAt: serverTimestamp(), deletedBy: binh.uid })
    d = await balancesOf(an, id, (d) => d.expenseCount === 1)
    expect(d.net).toEqual({ [an.uid]: -100_000, [binh.uid]: 100_000 })
    expect(d.spent).toEqual({ [an.uid]: 150_000, [binh.uid]: 150_000 })
    expect(await lastChange(binh.uid)).toBe(binh.uid)
    // Brought back by An, the payer: it counts again, and the change is An's.
    await updateDoc(doc(an.db, taxi.path), {
      deletedAt: deleteField(),
      deletedBy: deleteField(),
      editedAt: serverTimestamp(),
      editedBy: an.uid,
    })
    d = await balancesOf(an, id, (d) => d.expenseCount === 2)
    expect(d.net).toEqual({})
    expect(await lastChange(an.uid)).toBe(an.uid)

    // A member can't write them, and a group without them gets them on request.
    expect(
      await rejected(setDoc(doc(an.db, "groups", id, "summary", "balances"), { net: {} })),
    ).toBe("permission-denied")
    expect(await rejected(mallory.call("refreshBalances", { groupId: id }))).toBe(
      "functions/permission-denied",
    )
    await binh.call("refreshBalances", { groupId: id })
    // Several rounds of waiting for the server's recount.
  }, 90_000)
})

describe("reminder emails", () => {
  const DAY = 24 * 3600_000
  const sentAbout = async (c: Client, id: string, debtor: string, creditor: string) =>
    (await getDoc(doc(c.db, "groups", id, "reminders", `${debtor}_${creditor}`))).data()

  it("let the person owed remind once a day, for what's really owed", async () => {
    const id = `g4-${stamp}`
    await makeGroup(id, "PAYTESTD", an, [binh, mallory])
    await addExpense(an, id, 300_000, [an.uid, binh.uid, mallory.uid])
    // Only for a debt that's there, to someone in the group, not yourself.
    expect(await rejected(binh.call("remindDebtor", { groupId: id, debtor: mallory.uid }))).toBe(
      "functions/failed-precondition",
    )
    expect(await rejected(an.call("remindDebtor", { groupId: id, debtor: an.uid }))).toBe(
      "functions/invalid-argument",
    )
    expect(
      await rejected(mallory.call("remindDebtor", { groupId: otherGroupId, debtor: an.uid })),
    ).toBe("functions/permission-denied")

    // The amount is the server's, not the app's.
    expect(await an.call("remindDebtor", { groupId: id, debtor: binh.uid })).toEqual({
      amount: 100_000,
    })
    const sent = await sentAbout(binh, id, binh.uid, an.uid)
    expect(sent).toMatchObject({
      from: binh.uid,
      to: an.uid,
      amount: 100_000,
      lastBy: an.uid,
      count: 1,
    })
    expect(await rejected(an.call("remindDebtor", { groupId: id, debtor: binh.uid }))).toBe(
      "functions/resource-exhausted",
    )
    // Nobody fakes one.
    expect(
      await rejected(setDoc(doc(binh.db, "groups", id, "reminders", "x"), { lastAt: null })),
    ).toBe("permission-denied")

    // Nobody can opt out of reminders: there's no setting to write, and a stray one is ignored.
    expect(
      await rejected(
        setDoc(doc(mallory.db, "notificationPrefs", mallory.uid), {
          reminderEmails: false,
          updatedAt: serverTimestamp(),
        }),
      ),
    ).toBe("permission-denied")
    expect(await an.call("remindDebtor", { groupId: id, debtor: mallory.uid })).toEqual({
      amount: 100_000,
    })
  })

  it("aren't sent for debts under 1.000 ₫", async () => {
    const id = `g5-${stamp}`
    await makeGroup(id, "PAYTESTE", an, [binh])
    await addExpense(an, id, 1_500, [an.uid, binh.uid])
    expect(await rejected(an.call("remindDebtor", { groupId: id, debtor: binh.uid }))).toBe(
      "functions/failed-precondition",
    )
  })

  it("go weekly when switched on: after 3 days, once a week, until paid", async () => {
    const id = `g6-${stamp}`
    await makeGroup(id, "PAYTESTF", an, [binh])
    await addExpense(an, id, 200_000, [an.uid, binh.uid])
    const t = Date.now()
    const runOn = (days: number) => an.call("runRemindersNow", { now: t + days * DAY })
    const state = () => sentAbout(an, id, binh.uid, an.uid)

    await runOn(0)
    expect(await state()).toBeUndefined()
    // Only An switches it on, for An.
    expect(
      await rejected(
        setDoc(doc(binh.db, "groups", id, "autoReminders", an.uid), {
          on: true,
          updatedAt: serverTimestamp(),
        }),
      ),
    ).toBe("permission-denied")
    await setDoc(doc(an.db, "groups", id, "autoReminders", an.uid), {
      on: true,
      updatedAt: serverTimestamp(),
    })

    await runOn(0)
    expect(await state()).toMatchObject({ amount: 100_000, count: 0, lastAt: null })
    await runOn(2)
    expect((await state())?.count).toBe(0)
    await runOn(3.1)
    expect(await state()).toMatchObject({ count: 1, lastBy: "auto" })
    await runOn(6)
    expect((await state())?.count).toBe(1)
    await runOn(10.2)
    expect((await state())?.count).toBe(2)

    // Paid back: forgotten, so a new debt would wait 3 days again.
    await addDoc(collection(an.db, "groups", id, "payments"), {
      from: binh.uid,
      to: an.uid,
      amount: 100_000,
      note: "",
      createdBy: an.uid,
      createdAt: serverTimestamp(),
    })
    await runOn(11)
    expect(await state()).toBeUndefined()
  }, 60_000)
})

describe("notifications", () => {
  /** Waits (up to 15 s) until `c` has notifications for which `check` holds. */
  const has = (title: string, groupId: string) => (all: Record<string, unknown>[]) =>
    all.some((n) => n.title === title && n.groupId === groupId)
  type Note = Record<string, unknown>
  async function inbox(c: Client, check: (all: Note[]) => boolean) {
    const until = Date.now() + 15_000
    for (;;) {
      const snap = await getDocs(collection(c.db, "users", c.uid, "notifications"))
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Note)
      if (check(all)) return all
      if (Date.now() > until) throw new Error(`inbox never matched: ${JSON.stringify(all)}`)
      await new Promise((r) => setTimeout(r, 300))
    }
  }

  it("tell the people an expense or payment concerns, never who did it", async () => {
    const id = `g7-${stamp}`
    await makeGroup(id, "PAYTESTG", an, [binh])

    // Bình adds dinner with An: An hears about it, with An's share; Bình doesn't.
    const dinner = await addDoc(collection(binh.db, "groups", id, "expenses"), {
      description: "Bún chả",
      amount: 120_000,
      paidBy: binh.uid,
      participants: [an.uid, binh.uid],
      spentOn: "2026-11-28",
      createdBy: binh.uid,
      createdAt: serverTimestamp(),
    })
    let mine = await inbox(an, has("Member added Bún chả", id))
    const added = mine.find((n) => n.title === "Member added Bún chả" && n.groupId === id)!
    expect(added).toMatchObject({
      kind: "expense-added",
      groupId: id,
      body: `Trip · your share ${formatVnd(60_000)}`,
      tab: "expenses",
      readAt: null,
    })

    // Deleting it is news to An too.
    await updateDoc(dinner, { deletedAt: serverTimestamp(), deletedBy: binh.uid })
    await inbox(an, has("Member deleted Bún chả", id))

    // An records Bình's cash payment: Bình is told (and emailed), An isn't.
    await addDoc(collection(an.db, "groups", id, "payments"), {
      from: binh.uid,
      to: an.uid,
      amount: 50_000,
      note: "",
      createdBy: an.uid,
      createdAt: serverTimestamp(),
    })
    const theirs = await inbox(binh, has("Owner recorded your cash payment", id))
    // Bình did the adding and deleting: nothing about that for Bình.
    expect(theirs.some((n) => n.groupId === id && String(n.title).startsWith("Member"))).toBe(false)
    mine = await inbox(an, () => true)
    expect(mine.some((n) => n.groupId === id && String(n.title).includes("cash payment"))).toBe(
      false,
    )

    // Only An reads An's, and the only change is marking one read, once.
    const ref = doc(an.db, "users", an.uid, "notifications", String(added.id))
    expect(
      await rejected(getDoc(doc(binh.db, "users", an.uid, "notifications", String(added.id)))),
    ).toBe("permission-denied")
    expect(await rejected(updateDoc(ref, { title: "Hacked" }))).toBe("permission-denied")
    expect(await rejected(updateDoc(ref, { readAt: Timestamp.fromMillis(0) }))).toBe(
      "permission-denied",
    )
    await updateDoc(ref, { readAt: serverTimestamp() })
    expect(await rejected(updateDoc(ref, { readAt: serverTimestamp() }))).toBe("permission-denied")
    expect(
      await rejected(
        setDoc(doc(binh.db, "users", an.uid, "notifications", "fake"), { title: "x" }),
      ),
    ).toBe("permission-denied")
  }, 60_000)

  it("put reminders on the bell too", async () => {
    const id = `g8-${stamp}`
    await makeGroup(id, "PAYTESTH", an, [binh])
    await addExpense(an, id, 200_000, [an.uid, binh.uid])
    await an.call("remindDebtor", { groupId: id, debtor: binh.uid })
    const theirs = await inbox(binh, has("Owner reminded you", id))
    expect(theirs.find((n) => n.title === "Owner reminded you" && n.groupId === id)).toMatchObject({
      kind: "reminder",
      body: `Trip · you owe ${formatVnd(100_000)}`,
      tab: "balances",
    })
  }, 30_000)
})

describe("bank accounts", () => {
  it("validates and saves your bank account, readable only by you", async () => {
    expect(
      await rejected(
        an.call("savePaymentAccount", { bankBin: "000000", accountNumber: "1", holderName: "x" }),
      ),
    ).toBe("functions/invalid-argument")
    await an.call("savePaymentAccount", {
      bankBin: "970436",
      accountNumber: "0123456789",
      holderName: "Nguyen Van An",
    })
    const mine = await getDoc(doc(an.db, "paymentAccounts", an.uid))
    expect(mine.data()?.holderName).toBe("NGUYEN VAN AN")
    expect(await rejected(getDoc(doc(binh.db, "paymentAccounts", an.uid)))).toBe(
      "permission-denied",
    )
    expect(
      await rejected(setDoc(doc(an.db, "paymentAccounts", an.uid), { accountNumber: "666" })),
    ).toBe("permission-denied")
  })
})

describe("paying by bank transfer with SePay", () => {
  let key = ""
  let settlementId = ""
  let code = ""

  it("starts a payment only for money you owe, so bank details can't be harvested", async () => {
    // An doesn't owe Bình here, and Mallory (who only joined) owes nobody.
    expect(
      await rejected(an.call("startSettlement", { groupId, to: binh.uid, amount: 100000 })),
    ).toBe("functions/failed-precondition")
    expect(
      await rejected(mallory.call("startSettlement", { groupId, to: an.uid, amount: 1000 })),
    ).toBe("functions/failed-precondition")
    // Bình owes An 500k, not more.
    expect(
      await rejected(binh.call("startSettlement", { groupId, to: an.uid, amount: 500001 })),
    ).toBe("functions/invalid-argument")
    expect(
      await rejected(
        binh.call("startSettlement", { groupId: otherGroupId, to: mallory.uid, amount: 1 }),
      ),
    ).toBe("functions/permission-denied")

    settlementId = (
      await binh.call<{ settlementId: string }>("startSettlement", {
        groupId,
        to: an.uid,
        amount: 150000,
      })
    ).settlementId
    const s = (await getDoc(doc(binh.db, "groups", groupId, "settlements", settlementId))).data()
    expect(s?.status).toBe("pending")
    code = s?.code
    expect(code).toMatch(/^TWG[A-Z2-9]{8}$/)
    // Asking again shows the same payment instead of piling up new ones.
    const again = await binh.call<{ settlementId: string }>("startSettlement", {
      groupId,
      to: an.uid,
      amount: 150000,
    })
    expect(again.settlementId).toBe(settlementId)
  })

  it("shows the bank details to payer and payee only", async () => {
    const path = ["groups", groupId, "settlements", settlementId, "private", "bank"] as const
    expect((await getDoc(doc(binh.db, ...path))).data()?.accountNumber).toBe("0123456789")
    expect((await getDoc(doc(an.db, ...path))).exists()).toBe(true)
    expect(await rejected(getDoc(doc(mallory.db, ...path)))).toBe("permission-denied")
  })

  it("won't let the payer confirm their own payment", async () => {
    expect(
      await rejected(
        updateDoc(doc(binh.db, "groups", groupId, "settlements", settlementId), {
          status: "confirmed",
          via: "payee",
          paidAmount: 150000,
          confirmedAt: serverTimestamp(),
        }),
      ),
    ).toBe("permission-denied")
  })

  it("rejects webhooks without a valid key", async () => {
    expect(
      (
        await webhook("twg_not-a-real-key-0123456789", {
          id: 1,
          accountNumber: "0123456789",
          content: code,
          transferAmount: 150000,
        })
      ).status,
    ).toBe(401)
    key = (await an.call<{ apiKey: string }>("createSepayKey")).apiKey
    expect(key).toMatch(/^twg_/)
    const stored = (await getDoc(doc(an.db, "paymentAccounts", an.uid))).data()
    expect(stored?.sepay.keyHash).not.toContain(key)
    expect(stored?.sepay.keyHint).toBe(key.slice(-4))
  })

  it("ignores money for another account, and keeps transfers without a code", async () => {
    const other = await webhook(key, {
      id: 100,
      accountNumber: "999999",
      content: code,
      transferAmount: 150000,
    })
    expect(await other.json()).toMatchObject({ outcome: "ignored" })
    const noCode = await webhook(key, {
      id: 101,
      accountNumber: "0123456789",
      content: "tien an trua",
      transferAmount: 50000,
    })
    expect(await noCode.json()).toMatchObject({ outcome: "unmatched" })
  })

  it("answers SePay's test and odd payloads with 200, ignoring what isn't a real transfer", async () => {
    // Like SePay's "Gửi thử": nulls, numbers as text, no real transfer id.
    const test = await webhook(key, {
      id: 0,
      gateway: null,
      transactionDate: null,
      accountNumber: 123456789,
      content: null,
      transferAmount: "0",
      code: null,
    })
    expect(test.status).toBe(200)
    expect(await test.json()).toMatchObject({ outcome: "ignored" })
    // Numbers sent as text still count.
    const asText = await webhook(key, {
      id: "9103",
      accountNumber: "0123456789",
      content: "tien nha",
      transferAmount: "40000",
    })
    expect(await asText.json()).toMatchObject({ outcome: "unmatched" })
    // Garbage is still refused.
    expect((await webhook(key, { id: "abc", transferAmount: "lots" })).status).toBe(400)
  })

  it("confirms the payment when the money arrives, once", async () => {
    const body = {
      id: 102,
      accountNumber: "0123456789",
      content: `MBVCB.123 ${code.toLowerCase()} chuyen tien`,
      transferAmount: 150000,
    }
    expect(await (await webhook(key, body)).json()).toMatchObject({ outcome: "matched" })
    expect(await (await webhook(key, body)).json()).toMatchObject({ outcome: "duplicate" })
    const s = (await getDoc(doc(binh.db, "groups", groupId, "settlements", settlementId))).data()
    expect(s).toMatchObject({ status: "confirmed", via: "sepay", paidAmount: 150000 })
    const transfer = await getDoc(doc(an.db, "sepayTransfers", `${an.uid}_102`))
    expect(transfer.data()?.status).toBe("matched")
    expect(await rejected(getDoc(doc(binh.db, "sepayTransfers", `${an.uid}_102`)))).toBe(
      "permission-denied",
    )
  })

  it("can't use one person's key to confirm a payment owed to someone else", async () => {
    await binh.call("savePaymentAccount", {
      bankBin: "970422",
      accountNumber: "5555555555",
      holderName: "Tran Binh",
    })
    const toBinh = (
      await an.call<{ settlementId: string }>("startSettlement", {
        groupId: otherGroupId,
        to: binh.uid,
        amount: 20000,
      })
    ).settlementId
    const binhCode = (
      await getDoc(doc(an.db, "groups", otherGroupId, "settlements", toBinh))
    ).data()?.code
    // An's key, An's account, but Bình's code: not An's to confirm.
    const res = await webhook(key, {
      id: 103,
      accountNumber: "0123456789",
      content: binhCode,
      transferAmount: 20000,
    })
    expect(await res.json()).toMatchObject({ outcome: "unmatched" })
    const s = (await getDoc(doc(an.db, "groups", otherGroupId, "settlements", toBinh))).data()
    expect(s?.status).toBe("pending")
  })

  it("lets the payee confirm by hand, and either side cancel", async () => {
    const id = (
      await binh.call<{ settlementId: string }>("startSettlement", {
        groupId,
        to: an.uid,
        amount: 30000,
      })
    ).settlementId
    const ref = (db: Firestore) => doc(db, "groups", groupId, "settlements", id)
    await updateDoc(ref(an.db), {
      status: "confirmed",
      via: "payee",
      paidAmount: 30000,
      confirmedAt: serverTimestamp(),
    })
    expect(await rejected(updateDoc(ref(binh.db), { status: "cancelled" }))).toBe(
      "permission-denied",
    )
    const id2 = (
      await binh.call<{ settlementId: string }>("startSettlement", {
        groupId,
        to: an.uid,
        amount: 40000,
      })
    ).settlementId
    await updateDoc(doc(binh.db, "groups", groupId, "settlements", id2), { status: "cancelled" })
  })

  it("turns SePay off when you move to another bank account", async () => {
    const r = await an.call<{ sepayTurnedOff: boolean }>("savePaymentAccount", {
      bankBin: "970436",
      accountNumber: "1111111111",
      holderName: "Nguyen Van An",
    })
    expect(r.sepayTurnedOff).toBe(true)
    const res = await webhook(key, {
      id: 104,
      accountNumber: "1111111111",
      content: "x",
      transferAmount: 1000,
    })
    expect(res.status).toBe(401)
  })
})
