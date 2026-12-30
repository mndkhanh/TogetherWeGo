import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore"
import * as React from "react"

import { db } from "@/lib/firebase"
import { useLive, type Live } from "@/lib/data"
import { callFunction, useSnapshot } from "@/lib/payments"
import {
  addMonths,
  BUDGET_KEYS,
  monthRange,
  TREND_MONTHS,
  type Budgets,
  type Entry,
  type EntryKind,
  type GroupExpense,
  type Month,
} from "@/shared/finance"

export * from "@/shared/finance"

const entries = (uid: string) => collection(db, "users", uid, "entries")

/** This month in Vietnam, "2026-12". */
export function thisMonth(): Month {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" })
    .format(new Date())
    .slice(0, 7)
}

/** "December 2026" */
export function monthLabel(month: Month): string {
  return new Date(`${month}-01T00:00`).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  })
}

/** The first day of the oldest month in the trend, and the day after `month` ends. */
function trendRange(month: Month) {
  return {
    from: monthRange(addMonths(month, -(TREND_MONTHS - 1))).from,
    to: monthRange(month).to,
  }
}

/** Your own entries for the six months up to `month`, newest first. Only you can read them. */
export function useEntries(uid: string, month: Month): Live<Entry[]> {
  const { from, to } = trendRange(month)
  return useLive(
    `entries:${uid}:${month}`,
    () =>
      query(
        entries(uid),
        where("occurredOn", ">=", from),
        where("occurredOn", "<", to),
        orderBy("occurredOn", "desc"),
      ),
    (id, d) => ({
      id,
      kind: d.kind as EntryKind,
      amount: d.amount as number,
      category: d.category as string,
      note: (d.note as string | undefined) ?? null,
      occurredOn: d.occurredOn as string,
    }),
  )
}

/**
 * Group expenses you're in, across all your groups, for the six months up to `month`. One
 * query (the rules let you read expenses you're part of; see firestore.rules).
 */
export function useMyGroupExpenses(uid: string, month: Month): Live<GroupExpense[]> {
  const { from, to } = trendRange(month)
  return useLive(
    `my-group-expenses:${uid}:${month}`,
    () =>
      query(
        collectionGroup(db, "expenses"),
        where("participants", "array-contains", uid),
        where("spentOn", ">=", from),
        where("spentOn", "<", to),
        orderBy("spentOn", "desc"),
      ),
    (_id, d, path) => ({
      // groups/{groupId}/expenses/{id}
      groupId: path.split("/")[1] ?? "",
      amount: d.amount,
      paidBy: d.paidBy,
      participants: d.participants,
      weights: d.weights ?? null,
      spentOn: d.spentOn,
      deleted: Boolean(d.deletedBy),
    }),
  )
}

/** Where you stand right now in each group (+ owed to you, − you owe), from their balances. */
export function useMyNets(uid: string, groupIds: string[]): Map<string, number> {
  const [nets, setNets] = React.useState(new Map<string, number>())
  const key = groupIds.join(",")
  React.useEffect(() => {
    setNets(new Map())
    const stops = key
      .split(",")
      .filter(Boolean)
      .map((groupId) =>
        onSnapshot(
          doc(db, "groups", groupId, "summary", "balances"),
          (snap) => {
            const net = Number((snap.get("net") as Record<string, number> | undefined)?.[uid] ?? 0)
            setNets((prev) => new Map(prev).set(groupId, net))
          },
          () => undefined,
        ),
      )
    return () => stops.forEach((stop) => stop())
  }, [uid, key])
  return nets
}

export type EntryInput = Omit<Entry, "id">

/** Adds an entry, or saves changes to one (`id`). */
export async function saveEntry(uid: string, input: EntryInput, id?: string) {
  const note = input.note?.trim()
  const data = {
    kind: input.kind,
    amount: input.amount,
    category: input.category,
    ...(note && { note: note.slice(0, 200) }),
    occurredOn: input.occurredOn,
    updatedAt: serverTimestamp(),
  }
  if (id) await setDoc(doc(entries(uid), id), data)
  else await addDoc(entries(uid), data)
}

export function deleteEntry(uid: string, id: string) {
  return deleteDoc(doc(entries(uid), id))
}

// ---------- Budgets ----------

const budgetsDoc = (uid: string) => doc(db, "users", uid, "budgets", "monthly")

/** Your monthly budgets (users/{uid}/budgets/monthly); {} when you've set none. */
export function useBudgets(uid: string): Live<Budgets> {
  return useSnapshot(`budgets:${uid}`, (set) =>
    onSnapshot(
      budgetsDoc(uid),
      (snap) => {
        const d = snap.data() ?? {}
        const budgets: Budgets = {}
        for (const key of BUDGET_KEYS) {
          if (typeof d[key] === "number" && d[key] > 0) budgets[key] = d[key]
        }
        set({ data: budgets, error: null })
      },
      (error) => set({ data: undefined, error }),
    ),
  )
}

/** Replaces all your budgets: keys left out have none. */
export function saveBudgets(uid: string, budgets: Budgets) {
  const fields = Object.fromEntries(
    BUDGET_KEYS.flatMap((k) => (budgets[k] ? [[k, budgets[k]]] : [])),
  )
  return setDoc(budgetsDoc(uid), { ...fields, updatedAt: serverTimestamp() })
}

// ---------- The assistant's note on a month ----------

export interface Insight {
  month: Month
  /** Null when there was too little that month to say anything. */
  text: string | null
  hidden: boolean
}

/** The note on `month` (users/{uid}/insights/{month}); null while there's none. Not read while `enabled` is false. */
export function useInsight(uid: string, month: Month, enabled = true): Live<Insight | null> {
  return useSnapshot(enabled ? `insight:${uid}:${month}` : null, (set) =>
    onSnapshot(
      doc(db, "users", uid, "insights", month),
      (snap) => {
        const d = snap.data()
        set({
          data: d
            ? {
                month,
                text: typeof d.text === "string" ? d.text : null,
                hidden: Boolean(d.hiddenAt),
              }
            : null,
          error: null,
        })
      },
      (error) => set({ data: undefined, error }),
    ),
  )
}

/**
 * Asks for last month's note if it hasn't been written yet (the functions write it on the 1st;
 * this covers anyone who got AI access since). The note then arrives through useInsight.
 */
export function requestInsight() {
  return callFunction<void, { month: Month }>("monthInsight", undefined, { timeout: 70_000 })
}

export function hideInsight(uid: string, month: Month) {
  return updateDoc(doc(db, "users", uid, "insights", month), { hiddenAt: serverTimestamp() })
}
