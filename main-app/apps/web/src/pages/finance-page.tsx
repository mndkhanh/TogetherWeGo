import type {
  Currency,
  EntryKind,
  FinanceMonth,
  FinanceOverviewResponse,
  PersonalEntryResponse,
} from "@twg/shared"
import {
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LockIcon,
  MinusIcon,
  MoreHorizontalIcon,
  PlusIcon,
  WalletIcon,
} from "lucide-react"
import * as React from "react"
import { Link } from "react-router"
import { useTranslation } from "react-i18next"

import { AppShell } from "@/components/app-shell"
import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog"
import { EntryDialog } from "@/components/finance/entry-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { currentLocale } from "@/i18n"
import { money, today } from "@/lib/expenses"
import { addMonths, monthLabel, useDeleteEntry, useFinance } from "@/lib/finance"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"

type DialogState = { kind: EntryKind; entry?: PersonalEntryResponse } | null

/** Private: the signed-in person's own money, with their share and standing in every group. */
export function FinancePage() {
  const { t } = useTranslation()
  const thisMonth = today().slice(0, 7)
  const [month, setMonth] = React.useState(thisMonth)
  const [currency, setCurrency] = React.useState<Currency | null>(null)
  const [dialog, setDialog] = React.useState<DialogState>(null)
  const [confirm, setConfirm] = React.useState<ConfirmRequest | null>(null)
  const overview = useFinance(month, currency)
  const remove = useDeleteEntry()
  const data = overview.data
  const shown = data?.currency ?? currency ?? "VND"
  const locale = currentLocale() === "vi" ? "vi-VN" : "en-GB"

  return (
    <AppShell>
      <section className="flex flex-col gap-4">
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          nativeButton={false}
          render={<Link to="/" />}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t("common.yourGroups")}
        </Button>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              {t("finance.title")}
            </h1>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <LockIcon className="size-3.5" aria-hidden />
              {t("finance.privateNote")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDialog({ kind: "income" })}>
              <PlusIcon data-icon="inline-start" />
              {t("finance.addIn")}
            </Button>
            <Button onClick={() => setDialog({ kind: "expense" })}>
              <MinusIcon data-icon="inline-start" />
              {t("finance.addOut")}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1" role="group" aria-label={t("finance.month")}>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("finance.prevMonth")}
              onClick={() => setMonth((m) => addMonths(m, -1))}
            >
              <ChevronLeftIcon />
            </Button>
            <p className="min-w-40 text-center font-semibold capitalize" aria-live="polite">
              {monthLabel(month, locale)}
            </p>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("finance.nextMonth")}
              disabled={month >= thisMonth}
              onClick={() => setMonth((m) => addMonths(m, 1))}
            >
              <ChevronRightIcon />
            </Button>
          </div>
          {data && data.currencies.length > 1 && (
            <ToggleGroup
              variant="outline"
              size="sm"
              value={[shown]}
              onValueChange={(value: string[]) => value[0] && setCurrency(value[0] as Currency)}
              aria-label={t("finance.currency")}
            >
              {data.currencies.map((c) => (
                <ToggleGroupItem key={c} value={c}>
                  {c}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </div>
      </section>

      {overview.isError && !data ? (
        <Alert variant="destructive">
          <AlertDescription>{t("finance.loadFailed")}</AlertDescription>
        </Alert>
      ) : !data ? (
        <div className="flex flex-col gap-6">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : (
        <div
          className={cn(
            "flex flex-col gap-6 transition-opacity",
            overview.isPlaceholderData && "opacity-60"
          )}
        >
          <Summary data={data} />
          <TrendChart trend={data.trend} currency={data.currency} locale={locale} />
          <div className="grid gap-6 lg:grid-cols-2">
            <Spending data={data} />
            <Groups data={data} />
          </div>
          <Entries
            data={data}
            onEdit={(entry) => setDialog({ kind: entry.kind, entry })}
            onDelete={(entry) =>
              setConfirm({
                title: t("finance.entry.deleteTitle"),
                description: t("finance.entry.deleteBody", {
                  amount: money(entry.amount, entry.currency),
                }),
                confirmLabel: t("finance.entry.delete"),
                destructive: true,
                onConfirm: () => remove.mutateAsync(entry.id),
              })
            }
            onAdd={() => setDialog({ kind: "expense" })}
          />
        </div>
      )}

      <EntryDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        currency={shown}
        entry={dialog?.entry}
        kind={dialog?.kind}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </AppShell>
  )
}

function Summary({ data }: { data: FinanceOverviewResponse }) {
  const { t } = useTranslation()
  const c = data.currency
  return (
    <Card>
      <CardContent className="grid gap-6 sm:grid-cols-3 sm:divide-x">
        <div className="flex flex-col gap-1">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="size-2.5 rounded-full bg-money-in" aria-hidden />
            {t("finance.in")}
          </p>
          <p className="text-3xl font-extrabold tracking-tight tabular-nums">
            {money(data.income, c)}
          </p>
        </div>
        <div className="flex flex-col gap-1 sm:pl-6">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="size-2.5 rounded-full bg-money-out" aria-hidden />
            {t("finance.out")}
          </p>
          <p className="text-3xl font-extrabold tracking-tight tabular-nums">
            {money(data.totalSpent, c)}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("finance.outBreakdown", {
              personal: money(data.personalSpent, c),
              groups: money(data.groupShare, c),
            })}
          </p>
        </div>
        <div className="flex flex-col gap-1 sm:pl-6">
          <p className="text-sm text-muted-foreground">{t("finance.leftOver")}</p>
          <p
            className={cn(
              "text-3xl font-extrabold tracking-tight tabular-nums",
              data.net < 0 && "text-destructive"
            )}
          >
            {data.net < 0 ? "−" : ""}
            {money(Math.abs(data.net), c)}
          </p>
          {(data.settledOut > 0 || data.settledIn > 0) && (
            <p className="text-sm text-muted-foreground">
              {t("finance.settled", {
                out: money(data.settledOut, c),
                in: money(data.settledIn, c),
              })}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

/** Six months of money in and out as paired bars on one axis, with a table view. */
function TrendChart({
  trend,
  currency,
  locale,
}: {
  trend: FinanceMonth[]
  currency: Currency
  locale: string
}) {
  const { t } = useTranslation()
  const [asTable, setAsTable] = React.useState(false)
  const max = Math.max(1, ...trend.flatMap((m) => [m.income, m.spent]))
  const height = (value: number) => (value === 0 ? 0 : Math.max(2, (value / max) * 100))

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle>{t("finance.trendTitle")}</CardTitle>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-money-in" aria-hidden />
              {t("finance.in")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-money-out" aria-hidden />
              {t("finance.out")}
            </span>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="-mt-1 -mr-2 shrink-0"
          onClick={() => setAsTable((v) => !v)}
        >
          {asTable ? t("finance.showChart") : t("finance.showTable")}
        </Button>
      </CardHeader>
      <CardContent>
        {asTable ? (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1.5 font-medium">{t("finance.month")}</th>
                <th className="py-1.5 text-right font-medium">{t("finance.in")}</th>
                <th className="py-1.5 text-right font-medium">{t("finance.out")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {trend.map((m) => (
                <tr key={m.month}>
                  <td className="py-1.5 capitalize">{monthLabel(m.month, locale)}</td>
                  <td className="py-1.5 text-right tabular-nums">{money(m.income, currency)}</td>
                  <td className="py-1.5 text-right tabular-nums">{money(m.spent, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="flex h-48 items-end gap-3 border-b border-border sm:gap-6" role="list">
            {trend.map((m) => {
              const label = monthLabel(m.month, locale, "short")
              return (
                <Tooltip key={m.month}>
                  <TooltipTrigger
                    render={
                      <div
                        role="listitem"
                        tabIndex={0}
                        className="flex h-full flex-1 flex-col justify-end rounded-md outline-offset-2 hover:bg-muted/60 focus-visible:bg-muted/60"
                        aria-label={t("finance.barLabel", {
                          month: monthLabel(m.month, locale),
                          in: money(m.income, currency),
                          out: money(m.spent, currency),
                        })}
                      />
                    }
                  >
                    {/* 2px surface gap between the pair; 4px rounded tops on the baseline. */}
                    <div className="flex h-full items-end justify-center gap-0.5 px-1">
                      <div
                        className="w-full max-w-5 rounded-t bg-money-in"
                        style={{ height: `${height(m.income)}%` }}
                      />
                      <div
                        className="w-full max-w-5 rounded-t bg-money-out"
                        style={{ height: `${height(m.spent)}%` }}
                      />
                    </div>
                    <span className="sr-only">{label}</span>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="font-semibold capitalize">{monthLabel(m.month, locale)}</p>
                    <p className="tabular-nums">
                      {t("finance.in")}: {money(m.income, currency)}
                    </p>
                    <p className="tabular-nums">
                      {t("finance.out")}: {money(m.spent, currency)}
                    </p>
                  </TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        )}
        {!asTable && (
          <div className="mt-2 flex gap-3 sm:gap-6" aria-hidden>
            {trend.map((m) => (
              <span
                key={m.month}
                className="flex-1 text-center text-xs text-muted-foreground capitalize"
              >
                {monthLabel(m.month, locale, "short")}
              </span>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function Spending({ data }: { data: FinanceOverviewResponse }) {
  const { t } = useTranslation()
  const top = data.spending[0]?.amount ?? 1
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("finance.whereTitle")}</CardTitle>
        <CardDescription>{t("finance.whereHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        {data.spending.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("finance.nothingSpent")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.spending.map((row) => (
              <li key={row.category} className="flex flex-col gap-1">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="font-medium">
                    {row.category === "groups"
                      ? t("finance.groupShare")
                      : t(`finance.category.${row.category}`)}
                  </span>
                  <span className="tabular-nums">{money(row.amount, data.currency)}</span>
                </div>
                <div className="h-2 rounded-full bg-muted" aria-hidden>
                  <div
                    className="h-full rounded-full bg-money-out"
                    style={{ width: `${Math.max(2, (row.amount / top) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function Groups({ data }: { data: FinanceOverviewResponse }) {
  const { t } = useTranslation()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("finance.groupsTitle")}</CardTitle>
        <CardDescription>
          {t("finance.groupsHint", {
            owed: money(data.owedToMe, data.currency),
            owe: money(data.iOwe, data.currency),
          })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("finance.noGroups")}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {data.groups.map((group) => (
              <li key={group.groupId}>
                <Link
                  to={`/groups/${group.groupId}?tab=balances`}
                  className="flex items-center gap-3 rounded-md py-3 outline-offset-2 hover:bg-muted/50"
                >
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-center gap-2 truncate font-medium">
                      {group.name}
                      {group.archived && <Badge variant="outline">{t("finance.archived")}</Badge>}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {t("finance.yourShare", { amount: money(group.share, group.currency) })}
                    </span>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 text-right text-sm font-semibold tabular-nums",
                      group.net > 0 && "text-positive",
                      group.net < 0 && "text-destructive"
                    )}
                  >
                    {group.net > 0
                      ? t("finance.owedYou", { amount: money(group.net, group.currency) })
                      : group.net < 0
                        ? t("finance.youOwe", { amount: money(-group.net, group.currency) })
                        : t("finance.settledUp")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function Entries({
  data,
  onEdit,
  onDelete,
  onAdd,
}: {
  data: FinanceOverviewResponse
  onEdit: (entry: PersonalEntryResponse) => void
  onDelete: (entry: PersonalEntryResponse) => void
  onAdd: () => void
}) {
  const { t } = useTranslation()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("finance.entriesTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        {data.entries.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <WalletIcon />
              </EmptyMedia>
              <EmptyTitle>{t("finance.emptyTitle")}</EmptyTitle>
              <EmptyDescription>{t("finance.emptyBody")}</EmptyDescription>
            </EmptyHeader>
            <Button onClick={onAdd}>{t("finance.addOut")}</Button>
          </Empty>
        ) : (
          <ul className="flex flex-col divide-y">
            {data.entries.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 py-3">
                <span
                  className={cn(
                    "size-2.5 shrink-0 rounded-full",
                    entry.kind === "income" ? "bg-money-in" : "bg-money-out"
                  )}
                  aria-hidden
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">
                    {entry.note ?? t(`finance.category.${entry.category}`)}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t(`finance.category.${entry.category}`)}, {formatDate(entry.occurredOn)}
                  </span>
                </div>
                <span className="shrink-0 font-semibold tabular-nums">
                  {entry.kind === "income" ? "+" : "−"}
                  {money(entry.amount, entry.currency)}
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={<Button variant="ghost" size="icon-sm" />}
                    aria-label={t("finance.entry.actions")}
                  >
                    <MoreHorizontalIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuGroup>
                      <DropdownMenuItem onClick={() => onEdit(entry)}>
                        {t("finance.entry.edit")}
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onClick={() => onDelete(entry)}>
                        {t("finance.entry.delete")}
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
