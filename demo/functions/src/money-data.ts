/**
 * Reading someone's My money with admin rights, for the assistant (assistant.ts) and the monthly
 * note (insights.ts): their own entries, the group expenses they're part of, and their budgets.
 */
import { getFirestore } from "firebase-admin/firestore"

import {
  BUDGET_KEYS,
  type Budgets,
  type Entry,
  type GroupExpense,
} from "../../src/shared/finance.js"

/** A group expense you're part of, with what it was for. */
export interface NamedGroupExpense extends GroupExpense {
  id: string
  description: string
}

/** Your entries and the group expenses you're in, from `from` to `to` (YYYY-MM-DD, inclusive). */
export async function loadMoney(
  uid: string,
  from: string,
  to: string,
): Promise<{ entries: Entry[]; groupExpenses: NamedGroupExpense[] }> {
  const db = getFirestore()
  const [entries, shared] = await Promise.all([
    db
      .collection(`users/${uid}/entries`)
      .where("occurredOn", ">=", from)
      .where("occurredOn", "<=", to)
      .get(),
    db
      .collectionGroup("expenses")
      .where("participants", "array-contains", uid)
      .where("spentOn", ">=", from)
      .where("spentOn", "<=", to)
      .get(),
  ])
  return {
    entries: entries.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Entry, "id">) })),
    groupExpenses: shared.docs
      .filter((d) => !d.get("deletedAt"))
      .map((d) => {
        const e = d.data()
        return {
          id: d.id,
          groupId: d.ref.parent.parent?.id ?? "",
          description: String(e.description ?? ""),
          amount: e.amount,
          paidBy: e.paidBy,
          participants: e.participants,
          weights: e.weights ?? null,
          spentOn: e.spentOn,
          deleted: false,
        } as NamedGroupExpense
      }),
  }
}

/** Your monthly budgets; {} when you've set none. */
export async function loadBudgets(uid: string): Promise<Budgets> {
  const d = (await getFirestore().doc(`users/${uid}/budgets/monthly`).get()).data() ?? {}
  const budgets: Budgets = {}
  for (const key of BUDGET_KEYS) {
    if (typeof d[key] === "number" && d[key] > 0) budgets[key] = d[key]
  }
  return budgets
}
