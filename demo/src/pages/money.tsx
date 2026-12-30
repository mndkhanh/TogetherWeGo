import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  Table2,
  Target,
  Trash2,
  ChartColumn,
  X,
} from "lucide-react"
import * as React from "react"
import { Link } from "react-router"

import { AmountField } from "@/components/amount-field"
import { useConfirm } from "@/components/confirm"
import { Sheet } from "@/components/sheet"
import {
  Button,
  cx,
  Empty,
  ErrorText,
  Field,
  Input,
  Loading,
  pageCount,
  Pagination,
  Panel,
  scrollToTop,
  Select,
  useAction,
} from "@/components/ui"
import { useAiAccess } from "@/lib/assistant"
import { useUser } from "@/lib/auth"
import { dataErrorMessage, useMyGroups, type Group } from "@/lib/data"
import {
  addMonths,
  BUDGET_KEYS,
  budgetLabel,
  budgetStatus,
  CATEGORIES,
  CATEGORY_LABELS,
  deleteEntry,
  hideInsight,
  MAX_BUDGET,
  requestInsight,
  saveBudgets,
  useBudgets,
  useInsight,
  type BudgetKey,
  type Budgets,
  type BudgetStatus,
  monthLabel,
  monthOf,
  saveEntry,
  summarize,
  thisMonth,
  useEntries,
  useMyGroupExpenses,
  useMyNets,
  type Entry,
  type EntryKind,
  type FinanceSummary,
  type MonthTotals,
} from "@/lib/finance"
import { formatVnd, parseVnd } from "@/lib/money"
import { todayInVietnam } from "@/shared/chat"

/**
 * My money: what came in and went out this month, your own spending plus your share of what
 * your groups spent. Only you can see it (users/{uid}/entries; group expenses you're part of).
 */
export function MoneyPage() {
  const user = useUser()
  const [month, setMonth] = React.useState(thisMonth)
  const [editing, setEditing] = React.useState<{ kind: EntryKind; entry?: Entry } | null>(null)
  const [settingBudgets, setSettingBudgets] = React.useState(false)
  const entries = useEntries(user.uid, month)
  const budgets = useBudgets(user.uid)
  const expenses = useMyGroupExpenses(user.uid, month)
  const groups = useMyGroups(user.uid)
  const nets = useMyNets(user.uid, groups.data?.map((g) => g.id) ?? [])
  const latest = month >= thisMonth()

  const error = entries.error ?? expenses.error ?? groups.error ?? budgets.error
  const summary =
    entries.data && expenses.data
      ? summarize(month, entries.data, expenses.data, user.uid)
      : undefined
  const status = summary && budgets.data ? budgetStatus(summary, budgets.data) : []

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">My money</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <Lock className="size-3.5" aria-hidden />
            Only you can see this page.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing({ kind: "in" })}>
            <Plus className="size-4" aria-hidden />
            Money in
          </Button>
          <Button onClick={() => setEditing({ kind: "out" })}>
            <Minus className="size-4" aria-hidden />
            Money out
          </Button>
        </div>
      </div>

      <nav aria-label="Month" className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          aria-label="Previous month"
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <h2 className="min-w-40 text-center text-base font-bold" aria-live="polite">
          {monthLabel(month)}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Next month"
          disabled={latest}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Button>
        {!latest && (
          <Button variant="ghost" size="sm" onClick={() => setMonth(thisMonth())}>
            This month
          </Button>
        )}
      </nav>

      {(month === thisMonth() || month === addMonths(thisMonth(), -1)) && (
        <MonthNote uid={user.uid} />
      )}

      {error ? (
        <ErrorText>{dataErrorMessage(error)}</ErrorText>
      ) : !summary ? (
        <Loading />
      ) : (
        // The month's totals and your entries on the left; where it went, the trend and your
        // groups beside them. One column (in that order) when there's no room for two.
        <div className="grid grid-cols-1 items-start gap-6 @4xl/main:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-6">
            <Totals summary={summary} total={status.find((s) => s.key === "total")} />
            <Entries
              // A new month starts on its first page.
              key={month}
              entries={(entries.data ?? []).filter((e) => monthOf(e.occurredOn) === month)}
              onEdit={(entry) => setEditing({ kind: entry.kind, entry })}
            />
          </div>
          <div className="flex flex-col gap-6">
            <Spending summary={summary} status={status} onBudgets={() => setSettingBudgets(true)} />
            <Trend trend={summary.trend} />
            <Groups groups={groups.data ?? []} summary={summary} nets={nets} />
          </div>
        </div>
      )}

      {settingBudgets && budgets.data && (
        <Sheet title="Monthly budgets" onClose={() => setSettingBudgets(false)}>
          <BudgetForm initial={budgets.data} onDone={() => setSettingBudgets(false)} />
        </Sheet>
      )}

      {editing && (
        <Sheet
          title={
            editing.entry ? "Change this entry" : editing.kind === "in" ? "Money in" : "Money out"
          }
          onClose={() => setEditing(null)}
        >
          <EntryForm
            initial={editing.entry}
            kind={editing.kind}
            onDone={(occurredOn) => {
              setEditing(null)
              // Show the month it went into, so it doesn't seem to vanish.
              if (occurredOn) setMonth(monthOf(occurredOn))
            }}
          />
        </Sheet>
      )}
    </div>
  )
}

function Totals({ summary, total }: { summary: FinanceSummary; total?: BudgetStatus }) {
  const rows = [
    { label: "Money in", amount: summary.income, dot: "bg-money-in" },
    { label: "Money out", amount: summary.totalSpent, dot: "bg-money-out" },
  ]
  return (
    <Panel>
      <dl className="grid gap-5 sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="flex items-center gap-2 text-sm text-muted">
              <span className={cx("size-2.5 rounded-full", row.dot)} aria-hidden />
              {row.label}
            </dt>
            <dd className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums">
              {formatVnd(row.amount)}
            </dd>
          </div>
        ))}
        {summary.groupShare > 0 && (
          <p className="-mt-3 text-xs text-muted sm:col-start-2">
            {formatVnd(summary.personalSpent)} yours, {formatVnd(summary.groupShare)} your share in
            groups
          </p>
        )}
        {total && (
          <div className="sm:col-start-2">
            <BudgetMeter status={total} />
          </div>
        )}
        <div className="border-t border-line pt-4 sm:col-span-2">
          <dt className="text-sm text-muted">
            {summary.net < 0 ? "Spent more than came in" : "Left over"}
          </dt>
          <dd
            className={cx(
              "mt-1 text-3xl font-extrabold tracking-tight tabular-nums",
              summary.net < 0 && "text-owe",
            )}
          >
            {summary.net < 0 ? "−" : ""}
            {formatVnd(Math.abs(summary.net))}
          </dd>
        </div>
      </dl>
    </Panel>
  )
}

const shortMonth = (month: string) =>
  new Date(`${month}-01T00:00`).toLocaleDateString("en-GB", { month: "short" })

/** Money in and out for six months, as paired bars, or as a table. */
function Trend({ trend }: { trend: MonthTotals[] }) {
  const [asTable, setAsTable] = React.useState(false)
  const [hover, setHover] = React.useState<number | null>(null)
  const max = Math.max(1, ...trend.flatMap((t) => [t.moneyIn, t.moneyOut]))
  const empty = trend.every((t) => t.moneyIn === 0 && t.moneyOut === 0)

  return (
    <Panel
      title="The last six months"
      action={
        !empty && (
          <Button variant="ghost" size="sm" onClick={() => setAsTable(!asTable)}>
            {asTable ? (
              <ChartColumn className="size-4" aria-hidden />
            ) : (
              <Table2 className="size-4" aria-hidden />
            )}
            {asTable ? "Show as a chart" : "Show as a table"}
          </Button>
        )
      }
    >
      {empty ? (
        <Empty>Nothing in or out yet. Add what you earn and spend to see it here.</Empty>
      ) : asTable ? (
        <table className="w-full text-sm">
          <thead className="text-left text-muted">
            <tr>
              <th className="py-1.5 font-medium">Month</th>
              <th className="py-1.5 text-right font-medium">Money in</th>
              <th className="py-1.5 text-right font-medium">Money out</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {trend.map((t) => (
              <tr key={t.month}>
                <td className="py-1.5">{monthLabel(t.month)}</td>
                <td className="py-1.5 text-right tabular-nums">{formatVnd(t.moneyIn)}</td>
                <td className="py-1.5 text-right tabular-nums">{formatVnd(t.moneyOut)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex gap-4 text-xs text-muted" aria-hidden>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-money-in" />
              Money in
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-money-out" />
              Money out
            </span>
          </div>
          <div className="relative">
            <ul className="flex h-44 items-end gap-2 border-b border-line">
              {trend.map((t, i) => (
                <li
                  key={t.month}
                  tabIndex={0}
                  aria-label={`${monthLabel(t.month)}: in ${formatVnd(t.moneyIn)}, out ${formatVnd(t.moneyOut)}`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className={cx(
                    "flex h-full flex-1 items-end justify-center gap-0.5 rounded-t-md outline-offset-0",
                    hover === i && "bg-brand-soft/50",
                  )}
                >
                  {[
                    { value: t.moneyIn, color: "bg-money-in" },
                    { value: t.moneyOut, color: "bg-money-out" },
                  ].map((bar, j) => (
                    <span
                      key={j}
                      className={cx("w-full max-w-4 rounded-t", bar.color)}
                      style={{ height: bar.value ? `max(3px, ${(bar.value / max) * 100}%)` : 0 }}
                    />
                  ))}
                </li>
              ))}
            </ul>
            {hover !== null && trend[hover] && (
              <div
                role="status"
                className="pointer-events-none absolute -top-2 z-10 w-max rounded-lg bg-ink px-3 py-2 text-xs text-white shadow-lg"
                style={{
                  left: `${((hover + 0.5) / trend.length) * 100}%`,
                  transform: `translate(${hover < trend.length / 2 ? "-20%" : "-80%"}, -100%)`,
                }}
              >
                <p className="font-semibold">{monthLabel(trend[hover].month)}</p>
                <p className="tabular-nums">In {formatVnd(trend[hover].moneyIn)}</p>
                <p className="tabular-nums">Out {formatVnd(trend[hover].moneyOut)}</p>
              </div>
            )}
          </div>
          <div className="flex gap-2 text-center text-xs text-muted" aria-hidden>
            {trend.map((t) => (
              <span key={t.month} className="flex-1">
                {shortMonth(t.month)}
              </span>
            ))}
          </div>
        </div>
      )}
    </Panel>
  )
}

/** Where the month's money went, biggest first, each against its budget if you set one. */
function Spending({
  summary,
  status,
  onBudgets,
}: {
  summary: FinanceSummary
  status: BudgetStatus[]
  onBudgets: () => void
}) {
  const byKey = new Map(status.map((s) => [s.key as string, s]))
  // Budgeted categories with nothing spent yet still show, at the end.
  const rows = [
    ...summary.spending,
    ...status
      .filter((s) => s.key !== "total" && !summary.spending.some((r) => r.category === s.key))
      .map((s) => ({ category: s.key as string, amount: 0 })),
  ]
  const top = summary.spending[0]?.amount ?? 1
  return (
    <Panel
      title="Where it went"
      action={
        <Button variant="ghost" size="sm" onClick={onBudgets}>
          <Target className="size-4" aria-hidden />
          Budgets
        </Button>
      }
    >
      {rows.length === 0 ? (
        <Empty>Nothing spent this month.</Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => {
            const budget = byKey.get(row.category)
            return (
              <li key={row.category} className="flex flex-col gap-1 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{budgetLabel(row.category)}</span>
                  <span className="tabular-nums">{formatVnd(row.amount)}</span>
                </div>
                {budget ? (
                  <BudgetMeter status={budget} />
                ) : (
                  <span className="h-2 overflow-hidden rounded-full bg-canvas ring-1 ring-line">
                    <span
                      className={cx(
                        "block h-full rounded-full",
                        row.category === "groups" ? "bg-marigold" : "bg-money-out",
                      )}
                      style={{ width: `${(row.amount / top) * 100}%` }}
                    />
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

const METER_COLORS: Record<BudgetStatus["state"], string> = {
  ok: "bg-owed",
  near: "bg-marigold",
  over: "bg-owe",
}

/** How much of a budget is used: a bar that fills to the budget, and words saying the same. */
function BudgetMeter({ status }: { status: BudgetStatus }) {
  const percent = Math.round(status.used * 100)
  return (
    <div className="flex flex-col gap-1">
      <span
        role="meter"
        aria-label={`${budgetLabel(status.key)} budget used`}
        aria-valuemin={0}
        aria-valuemax={status.budget}
        aria-valuenow={Math.min(status.spent, status.budget)}
        className="h-2 overflow-hidden rounded-full bg-canvas ring-1 ring-line"
      >
        <span
          className={cx("block h-full rounded-full", METER_COLORS[status.state])}
          style={{ width: `${Math.min(100, status.used * 100)}%` }}
        />
      </span>
      <span
        className={cx("text-xs", status.state === "over" ? "font-semibold text-owe" : "text-muted")}
      >
        {status.state === "over"
          ? `Over the ${formatVnd(status.budget)} budget by ${formatVnd(-status.left)}`
          : `${percent}% of ${formatVnd(status.budget)}, ${formatVnd(status.left)} left`}
      </span>
    </div>
  )
}

/** Set a monthly limit for any of: all money out, your share in groups, each category. */
function BudgetForm({ initial, onDone }: { initial: Budgets; onDone: () => void }) {
  const user = useUser()
  const { busy, error, run, setError } = useAction()
  const [values, setValues] = React.useState<Record<BudgetKey, string>>(
    () =>
      Object.fromEntries(
        BUDGET_KEYS.map((k) => [k, initial[k] ? String(initial[k]) : ""]),
      ) as Record<BudgetKey, string>,
  )
  const order: BudgetKey[] = ["total", "groups", ...CATEGORIES.out]

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const budgets: Budgets = {}
    for (const key of BUDGET_KEYS) {
      const text = values[key].trim()
      if (!text) continue
      const amount = parseVnd(text)
      if (!amount || amount <= 0 || amount > MAX_BUDGET) {
        return setError(`Check the amount for ${budgetLabel(key)}: a number like 2m or 500k.`)
      }
      budgets[key] = amount
    }
    void run(async () => {
      await saveBudgets(user.uid, budgets)
      onDone()
    }, dataErrorMessage)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        A limit for each month, like 2000000, 2m or 500k. Leave a box empty for no budget. Group
        expenses have no category, so they count toward "Your share in groups" and "All money out",
        not toward food or travel.
      </p>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        {order.map((key) => (
          <AmountField
            key={key}
            label={budgetLabel(key)}
            value={values[key]}
            onChange={(v) => setValues((prev) => ({ ...prev, [key]: v }))}
            quiet
            className={key === "total" ? "sm:col-span-2" : undefined}
          />
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          Save budgets
        </Button>
      </div>
    </form>
  )
}

// Asked once per page load at most: the note is written once, then read from Firestore.
const asked = new Set<string>()

/**
 * The assistant's note on last month, for people with AI access, until they hide it. Written on
 * the 1st by the functions; if it isn't there (say you got access since), it's asked for here.
 */
function MonthNote({ uid }: { uid: string }) {
  const ai = useAiAccess(uid)
  const month = addMonths(thisMonth(), -1)
  const insight = useInsight(uid, month, ai)
  const hide = useAction()

  React.useEffect(() => {
    const key = `${uid}:${month}`
    if (!ai || insight.data !== null || asked.has(key)) return
    asked.add(key)
    // Best effort: without it, the page is just as it was.
    requestInsight().catch(() => undefined)
  }, [ai, insight.data, uid, month])

  const note = insight.data
  if (!ai || !note?.text || note.hidden) return null
  return (
    <section className="flex items-start gap-3 rounded-2xl bg-marigold-soft/60 p-4 ring-1 ring-marigold/50">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface ring-1 ring-marigold/60">
        <Sparkles className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-bold">Your {monthLabel(month)}</h2>
        <p className="mt-0.5 text-sm text-pretty">{note.text}</p>
        <ErrorText>{hide.error}</ErrorText>
      </div>
      <button
        type="button"
        aria-label="Hide this note"
        disabled={hide.busy}
        onClick={() => void hide.run(() => hideInsight(uid, month), dataErrorMessage)}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"
      >
        <X className="size-4" aria-hidden />
      </button>
    </section>
  )
}

/** Each group: your share this month, and where you stand in it now. */
function Groups({
  groups,
  summary,
  nets,
}: {
  groups: Group[]
  summary: FinanceSummary
  nets: Map<string, number>
}) {
  const owed = [...nets.values()].filter((n) => n > 0).reduce((a, b) => a + b, 0)
  const owe = [...nets.values()].filter((n) => n < 0).reduce((a, b) => a - b, 0)
  return (
    <Panel title="Your groups">
      {groups.length === 0 ? (
        <Empty>
          You're not in any groups yet.{" "}
          <Link to="/" className="font-semibold text-brand">
            Start one
          </Link>
        </Empty>
      ) : (
        <>
          <p className="-mt-2 mb-3 text-sm text-muted">
            Right now you're owed{" "}
            <span className={cx("font-semibold", owed > 0 && "text-owed")}>{formatVnd(owed)}</span>{" "}
            and you owe{" "}
            <span className={cx("font-semibold", owe > 0 && "text-owe")}>{formatVnd(owe)}</span>.
          </p>
          <ul className="-my-1 divide-y divide-line">
            {groups.map((g) => {
              const net = nets.get(g.id) ?? 0
              return (
                <li key={g.id}>
                  <Link
                    to={`/g/${g.id}?tab=balances`}
                    className="flex items-center gap-3 py-2.5 hover:text-brand"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{g.name}</span>
                      <span className="text-xs text-muted">
                        Your share this month: {formatVnd(summary.shareByGroup.get(g.id) ?? 0)}
                      </span>
                    </span>
                    <span
                      className={cx(
                        "shrink-0 text-sm tabular-nums",
                        net > 0 ? "text-owed" : net < 0 ? "text-owe" : "text-muted",
                      )}
                    >
                      {net > 0
                        ? `owed ${formatVnd(net)}`
                        : net < 0
                          ? `you owe ${formatVnd(-net)}`
                          : "all square"}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Panel>
  )
}

/** Entries a page in "Your own entries". */
const ENTRIES_PAGE = 15

function Entries({ entries, onEdit }: { entries: Entry[]; onEdit: (entry: Entry) => void }) {
  const user = useUser()
  const { confirm, dialog } = useConfirm()
  const { error, run } = useAction()
  const [page, setPage] = React.useState(1)
  const top = React.useRef<HTMLDivElement>(null)
  // A month's entries are all loaded already (for the totals): the pages only split the list.
  const pages = pageCount(entries.length, ENTRIES_PAGE)
  const current = Math.min(page, pages)
  const shown = entries.slice((current - 1) * ENTRIES_PAGE, current * ENTRIES_PAGE)

  const remove = async (entry: Entry) => {
    const ok = await confirm({
      title: "Delete this entry?",
      body: `${entry.note ?? CATEGORY_LABELS[entry.kind][entry.category]}, ${formatVnd(entry.amount)}. This can't be undone.`,
      action: "Delete entry",
    })
    if (ok) await run(() => deleteEntry(user.uid, entry.id), dataErrorMessage)
  }

  return (
    <Panel
      title="Your own entries"
      action={
        entries.length > 0 && (
          <span className="text-xs text-muted tabular-nums">
            {entries.length === 1 ? "1 entry" : `${entries.length} entries`}
          </span>
        )
      }
    >
      <div ref={top} className="scroll-mt-6" />
      <ErrorText>{error}</ErrorText>
      {entries.length === 0 ? (
        <Empty>No entries this month. Add your pay, rent, a coffee…</Empty>
      ) : (
        <ul className="-my-1 divide-y divide-line">
          {shown.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 py-2.5">
              <span
                className={cx(
                  "size-2.5 shrink-0 rounded-full",
                  entry.kind === "in" ? "bg-money-in" : "bg-money-out",
                )}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-semibold break-words">
                  {entry.note ?? CATEGORY_LABELS[entry.kind][entry.category]}
                </span>
                <span className="block text-xs text-muted">
                  {entry.note ? `${CATEGORY_LABELS[entry.kind][entry.category]}, ` : ""}
                  <span className="whitespace-nowrap">
                    {new Date(`${entry.occurredOn}T00:00`).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {entry.kind === "in" ? "+" : "−"}
                {formatVnd(entry.amount)}
              </span>
              <span className="flex shrink-0">
                <button
                  type="button"
                  aria-label="Change this entry"
                  onClick={() => onEdit(entry)}
                  className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-brand-soft hover:text-ink"
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label="Delete this entry"
                  onClick={() => void remove(entry)}
                  className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-owe/10 hover:text-owe"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={current}
        pages={pages}
        label="Entry pages"
        onPage={(p) => {
          setPage(p)
          scrollToTop(top.current)
        }}
      />
      {dialog}
    </Panel>
  )
}

function EntryForm({
  initial,
  kind: startKind,
  onDone,
}: {
  initial?: Entry
  kind: EntryKind
  /** The date it was saved under, or nothing if it wasn't saved. */
  onDone: (occurredOn?: string) => void
}) {
  const user = useUser()
  const today = todayInVietnam()
  const [kind, setKind] = React.useState<EntryKind>(initial?.kind ?? startKind)
  const [amountText, setAmountText] = React.useState(initial ? String(initial.amount) : "")
  const [occurredOn, setOccurredOn] = React.useState(initial?.occurredOn ?? today)
  const [category, setCategory] = React.useState<string>(
    initial?.category ?? (startKind === "in" ? "salary" : "food"),
  )
  const [note, setNote] = React.useState(initial?.note ?? "")
  const { busy, error, run, setError } = useAction()

  const switchKind = (next: EntryKind) => {
    setKind(next)
    if (!(CATEGORIES[next] as readonly string[]).includes(category)) {
      setCategory(next === "in" ? "salary" : "food")
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const amount = parseVnd(amountText)
    if (!amount) return setError("Enter an amount in dong, like 250000, 250k or 1m.")
    if (!occurredOn || occurredOn > today)
      return setError("Choose a date that isn't in the future.")
    const ok = await run(
      () =>
        saveEntry(
          user.uid,
          { kind, amount, category, note: note.trim() || null, occurredOn },
          initial?.id,
        ),
      dataErrorMessage,
    )
    if (ok) onDone(occurredOn)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div
        role="radiogroup"
        aria-label="Money in or out"
        className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1 ring-1 ring-line"
      >
        {(["out", "in"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => switchKind(k)}
            className={cx(
              "flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition-colors",
              kind === k
                ? "bg-surface text-ink shadow-sm ring-1 ring-line"
                : "text-muted hover:text-ink",
            )}
          >
            <span
              className={cx("size-2.5 rounded-full", k === "in" ? "bg-money-in" : "bg-money-out")}
              aria-hidden
            />
            {k === "in" ? "Money in" : "Money out"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <AmountField value={amountText} onChange={setAmountText} />
        <Field label="Date">
          <Input
            type="date"
            value={occurredOn}
            max={today}
            onChange={(e) => setOccurredOn(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Category">
        <Select value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES[kind].map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[kind][c]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Note (optional)">
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder={kind === "in" ? "December pay, a gift from mum…" : "Rent, coffee with Lan…"}
        />
      </Field>
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {initial ? "Save changes" : "Add"}
        </Button>
        <Button variant="ghost" onClick={() => onDone()}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
