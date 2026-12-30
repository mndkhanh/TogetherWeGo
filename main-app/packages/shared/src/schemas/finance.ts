import { z } from 'zod';
import { type Currency, MAX_AMOUNT, SUPPORTED_CURRENCIES } from '../money/money.js';

/**
 * Private finance: money in and out that only its owner sees, shown next to their share of
 * what their groups spent and where they stand in each group.
 */

export const ENTRY_KINDS = ['income', 'expense'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export const PERSONAL_CATEGORIES = {
  income: ['salary', 'freelance', 'gift', 'refund', 'other'],
  expense: ['food', 'transport', 'home', 'bills', 'shopping', 'health', 'fun', 'travel', 'other'],
} as const satisfies Record<EntryKind, readonly string[]>;
export type IncomeCategory = (typeof PERSONAL_CATEGORIES.income)[number];
export type ExpenseCategory = (typeof PERSONAL_CATEGORIES.expense)[number];
export type PersonalCategory = IncomeCategory | ExpenseCategory;

const isoDate = z.iso.date({ error: 'Choose a date' });
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month like 2026-12');

export const personalEntrySchema = z
  .object({
    kind: z.enum(ENTRY_KINDS, { error: 'Choose money in or money out' }),
    amount: z
      .number({ error: 'Enter an amount' })
      .int('Enter a valid amount')
      .positive('Enter an amount greater than 0'),
    currency: z.enum(SUPPORTED_CURRENCIES, { error: 'Choose a currency' }),
    category: z.string({ error: 'Choose a category' }),
    note: z.string().trim().max(200, 'Use 200 characters or fewer').nullable().default(null),
    occurredOn: isoDate,
  })
  .superRefine((entry, ctx) => {
    if (!(PERSONAL_CATEGORIES[entry.kind] as readonly string[]).includes(entry.category)) {
      ctx.addIssue({ code: 'custom', path: ['category'], message: 'Choose a category' });
    }
    if (entry.amount > MAX_AMOUNT[entry.currency]) {
      ctx.addIssue({ code: 'custom', path: ['amount'], message: 'That amount is too large' });
    }
  });
export type PersonalEntryInput = z.input<typeof personalEntrySchema>;
export type PersonalEntryData = z.output<typeof personalEntrySchema>;

export const financeQuerySchema = z.object({
  month,
  currency: z.enum(SUPPORTED_CURRENCIES).optional(),
});
export type FinanceQuery = z.infer<typeof financeQuerySchema>;

export interface PersonalEntryResponse {
  id: string;
  kind: EntryKind;
  amount: number;
  currency: Currency;
  category: PersonalCategory;
  note: string | null;
  occurredOn: string;
}

export interface FinanceGroupRow {
  groupId: string;
  name: string;
  currency: Currency;
  archived: boolean;
  /** My share of the group's expenses this month. */
  share: number;
  /** Where I stand in the group now: positive = I'm owed, negative = I owe. */
  net: number;
}

export interface FinanceMonth {
  month: string;
  income: number;
  /** Personal spending plus my share of group spending. */
  spent: number;
}

/** One month of a person's money in one currency. All amounts are minor units. */
export interface FinanceOverviewResponse {
  month: string;
  currency: Currency;
  /** Currencies the person has any money in, so the page can offer a switch. */
  currencies: Currency[];
  income: number;
  personalSpent: number;
  /** My share of what my groups spent this month (in this currency). */
  groupShare: number;
  /** personalSpent + groupShare */
  totalSpent: number;
  /** income − totalSpent */
  net: number;
  /** Money I sent and received this month to settle group debts. */
  settledOut: number;
  settledIn: number;
  /** Across my groups in this currency, right now. */
  owedToMe: number;
  iOwe: number;
  /** Personal spending by category, then "groups" for my group share, largest first. */
  spending: { category: ExpenseCategory | 'groups'; amount: number }[];
  /** The six months up to and including this one, oldest first. */
  trend: FinanceMonth[];
  /** Every group I'm in, in any currency. */
  groups: FinanceGroupRow[];
  /** This month's personal entries, newest first. */
  entries: PersonalEntryResponse[];
}
