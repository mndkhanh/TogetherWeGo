import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type Currency,
  type ExpenseCategory,
  type FinanceGroupRow,
  type FinanceOverviewResponse,
  type FinanceQuery,
  type PersonalCategory,
  type PersonalEntryData,
  type PersonalEntryResponse,
  SUPPORTED_CURRENCIES,
} from '@twg/shared';
import type { PersonalEntry } from '../generated/prisma/client.js';
import { PrismaService } from '../infra/prisma/prisma.service.js';

const TREND_MONTHS = 6;
const NOT_FOUND = 'Entry not found';

/** "2026-12" → the first day of that month, shifted by `delta` months, as "2026-12-01". */
export function monthStart(month: string, delta = 0): string {
  const [year = 0, mon = 1] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return date.toISOString().slice(0, 10);
}

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const num = (value: bigint | number | null | undefined) => Number(value ?? 0);

export function toEntryResponse(entry: PersonalEntry): PersonalEntryResponse {
  return {
    id: entry.id,
    kind: entry.kind,
    amount: Number(entry.amount),
    currency: entry.currency as Currency,
    category: entry.category as PersonalCategory,
    note: entry.note,
    occurredOn: entry.occurredOn.toISOString().slice(0, 10),
  };
}

/**
 * A person's private money. Personal entries are theirs alone (every query is scoped to the
 * signed-in user); group numbers are their own share and standing, computed the same way as
 * the group balances page, so the two always agree.
 */
@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(userId: string, query: FinanceQuery): Promise<FinanceOverviewResponse> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { defaultCurrency: true },
    });
    const currency = (query.currency ?? user.defaultCurrency) as Currency;
    const from = monthStart(query.month);
    const to = monthStart(query.month, 1);
    const trendFrom = monthStart(query.month, -(TREND_MONTHS - 1));

    const [personalByMonth, shareByMonth, categories, settled, groups, entries, currencies] =
      await Promise.all([
        this.prisma.$queryRaw<{ m: string; kind: 'income' | 'expense'; total: bigint }[]>`
          SELECT to_char(occurred_on, 'YYYY-MM') AS m, kind::text AS kind, SUM(amount)::bigint AS total
          FROM personal_entries
          WHERE user_id = ${userId}::uuid AND currency = ${currency}::"Currency"
            AND occurred_on >= ${trendFrom}::date AND occurred_on < ${to}::date
          GROUP BY 1, 2`,
        this.prisma.$queryRaw<{ m: string; total: bigint }[]>`
          SELECT to_char(e.spent_on, 'YYYY-MM') AS m, SUM(s.amount)::bigint AS total
          FROM expense_splits s
          JOIN expenses e ON e.id = s.expense_id
          WHERE s.user_id = ${userId}::uuid AND e.deleted_at IS NULL
            AND e.currency = ${currency}::"Currency"
            AND e.spent_on >= ${trendFrom}::date AND e.spent_on < ${to}::date
          GROUP BY 1`,
        this.prisma.$queryRaw<{ category: string; total: bigint }[]>`
          SELECT category, SUM(amount)::bigint AS total
          FROM personal_entries
          WHERE user_id = ${userId}::uuid AND currency = ${currency}::"Currency" AND kind = 'expense'
            AND occurred_on >= ${from}::date AND occurred_on < ${to}::date
          GROUP BY 1`,
        this.prisma.$queryRaw<{ sent: bigint | null; received: bigint | null }[]>`
          SELECT
            SUM(paid_amount) FILTER (WHERE from_user_id = ${userId}::uuid)::bigint AS sent,
            SUM(paid_amount) FILTER (WHERE to_user_id = ${userId}::uuid)::bigint AS received
          FROM settlements
          WHERE status = 'confirmed' AND currency = ${currency}::"Currency"
            AND (from_user_id = ${userId}::uuid OR to_user_id = ${userId}::uuid)
            AND confirmed_at >= ${from}::date AND confirmed_at < ${to}::date`,
        this.myGroups(userId, from, to),
        this.prisma.personalEntry.findMany({
          where: { userId, currency, occurredOn: { gte: asDate(from), lt: asDate(to) } },
          orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        }),
        this.prisma.personalEntry.findMany({
          where: { userId },
          distinct: ['currency'],
          select: { currency: true },
        }),
      ]);

    const trend = Array.from({ length: TREND_MONTHS }, (_, i) => {
      const m = monthStart(query.month, i - (TREND_MONTHS - 1)).slice(0, 7);
      const personal = (kind: 'income' | 'expense') =>
        num(personalByMonth.find((row) => row.m === m && row.kind === kind)?.total);
      const share = num(shareByMonth.find((row) => row.m === m)?.total);
      return { month: m, income: personal('income'), spent: personal('expense') + share };
    });

    const income = trend.at(-1)?.income ?? 0;
    const groupShare = num(shareByMonth.find((row) => row.m === query.month)?.total);
    const personalSpent = categories.reduce((sum, row) => sum + num(row.total), 0);
    const totalSpent = personalSpent + groupShare;

    const spending: FinanceOverviewResponse['spending'] = [
      ...categories.map((row) => ({
        category: row.category as ExpenseCategory,
        amount: num(row.total),
      })),
      ...(groupShare > 0 ? [{ category: 'groups' as const, amount: groupShare }] : []),
    ].sort((a, b) => b.amount - a.amount);

    const inCurrency = groups.filter((group) => group.currency === currency);
    const used = new Set<Currency>([
      user.defaultCurrency as Currency,
      ...currencies.map((row) => row.currency as Currency),
      ...groups.map((group) => group.currency),
    ]);

    return {
      month: query.month,
      currency,
      currencies: SUPPORTED_CURRENCIES.filter((c) => used.has(c)),
      income,
      personalSpent,
      groupShare,
      totalSpent,
      net: income - totalSpent,
      settledOut: num(settled[0]?.sent),
      settledIn: num(settled[0]?.received),
      owedToMe: inCurrency.reduce((sum, group) => sum + Math.max(group.net, 0), 0),
      iOwe: inCurrency.reduce((sum, group) => sum + Math.max(-group.net, 0), 0),
      spending,
      trend,
      groups,
      entries: entries.map(toEntryResponse),
    };
  }

  async create(userId: string, input: PersonalEntryData): Promise<PersonalEntryResponse> {
    const entry = await this.prisma.personalEntry.create({
      data: { ...this.toData(input), userId },
    });
    return toEntryResponse(entry);
  }

  async update(
    userId: string,
    entryId: string,
    input: PersonalEntryData,
  ): Promise<PersonalEntryResponse> {
    // Scoped to the owner: someone else's id gets the same 404 as a missing one.
    const { count } = await this.prisma.personalEntry.updateMany({
      where: { id: entryId, userId },
      data: this.toData(input),
    });
    if (count === 0) throw new NotFoundException(NOT_FOUND);
    return toEntryResponse(
      await this.prisma.personalEntry.findUniqueOrThrow({ where: { id: entryId } }),
    );
  }

  async remove(userId: string, entryId: string): Promise<void> {
    const { count } = await this.prisma.personalEntry.deleteMany({
      where: { id: entryId, userId },
    });
    if (count === 0) throw new NotFoundException(NOT_FOUND);
  }

  private toData(input: PersonalEntryData) {
    return {
      kind: input.kind,
      amount: BigInt(input.amount),
      currency: input.currency,
      category: input.category,
      note: input.note,
      occurredOn: asDate(input.occurredOn),
    };
  }

  /** Every group I'm in: my share this month and where I stand now (same sums as the ledger). */
  private async myGroups(userId: string, from: string, to: string): Promise<FinanceGroupRow[]> {
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        name: string;
        currency: Currency;
        archived: boolean;
        share: bigint;
        paid: bigint;
        owed: bigint;
        sent: bigint;
        received: bigint;
      }[]
    >`
      SELECT g.id, g.name, g.currency::text AS currency, g.archived_at IS NOT NULL AS archived,
        COALESCE((
          SELECT SUM(s.amount) FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
          WHERE e.group_id = g.id AND s.user_id = ${userId}::uuid AND e.deleted_at IS NULL
            AND e.spent_on >= ${from}::date AND e.spent_on < ${to}::date
        ), 0)::bigint AS share,
        COALESCE((
          SELECT SUM(amount) FROM expenses
          WHERE group_id = g.id AND payer_id = ${userId}::uuid AND deleted_at IS NULL
        ), 0)::bigint AS paid,
        COALESCE((
          SELECT SUM(s.amount) FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
          WHERE e.group_id = g.id AND s.user_id = ${userId}::uuid AND e.deleted_at IS NULL
        ), 0)::bigint AS owed,
        COALESCE((
          SELECT SUM(paid_amount) FROM settlements
          WHERE group_id = g.id AND from_user_id = ${userId}::uuid AND status = 'confirmed'
        ), 0)::bigint AS sent,
        COALESCE((
          SELECT SUM(paid_amount) FROM settlements
          WHERE group_id = g.id AND to_user_id = ${userId}::uuid AND status = 'confirmed'
        ), 0)::bigint AS received
      FROM group_members m
      JOIN groups g ON g.id = m.group_id
      WHERE m.user_id = ${userId}::uuid AND m.left_at IS NULL
      ORDER BY g.archived_at IS NOT NULL, g.name`;

    return rows.map((row) => ({
      groupId: row.id,
      name: row.name,
      currency: row.currency,
      archived: row.archived,
      share: num(row.share),
      net: num(row.paid) - num(row.owed) + num(row.sent) - num(row.received),
    }));
  }
}
