import {
  CalendarDays,
  Camera,
  ChevronDown,
  ImageIcon,
  Link2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react"
import * as React from "react"

import { useConfirm } from "@/components/confirm"
import { Sheet } from "@/components/sheet"
import {
  Avatar,
  Button,
  cx,
  Empty,
  ErrorText,
  Field,
  Input,
  Loading,
  Panel,
  pageCount,
  Pagination,
  scrollToTop,
  useAction,
} from "@/components/ui"
import { AmountField } from "@/components/amount-field"
import { useUser } from "@/lib/auth"
import {
  addExpense,
  dataErrorMessage,
  deleteExpense,
  PAGE_SIZE,
  restoreExpense,
  SEARCH_LIMIT,
  updateExpense,
  useEvents,
  useExpenseCount,
  useExpenses,
  usePayments,
  type Expense,
  type HangoutEvent,
  type Member,
} from "@/lib/data"
import {
  expenseShares,
  formatVnd,
  parseVnd,
  splitByAmounts,
  splitByWeights,
  splitEqually,
  type SplitKind,
} from "@/lib/money"
import { useConfirmedSettlements, usePendingSettlements } from "@/lib/payments"
import { expensePhotoUrl, expenseThumbUrl, MAX_PHOTOS, PhotoError } from "@/lib/photos"

function shortDate(d: Date): string {
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" })
}

function NewBadge() {
  return (
    <span className="shrink-0 rounded-full bg-marigold-soft px-1.5 py-px text-[0.65rem] font-bold text-ink">
      New
    </span>
  )
}

function today(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Expenses: the form to add one (beside the history on large screens, behind a + button on
 * phones), and the history, newest first, a page at a time, searchable.
 */
export function ExpensesTab({
  groupId,
  members,
  newSince,
}: {
  groupId: string
  members: Member[]
  /** Your previous visit: what others added since is marked new. */
  newSince: Date | null
}) {
  const user = useUser()
  // The page shown, and the furthest page opened: everything up to it stays loaded, so going
  // back a page doesn't load again.
  const [page, setPage] = React.useState(1)
  const [reach, setReach] = React.useState(1)
  const [search, setSearch] = React.useState("")
  const [person, setPerson] = React.useState("")
  const [plan, setPlan] = React.useState("")
  const query = search.trim().toLowerCase()
  const filtering = Boolean(query || person || plan)
  // A page at a time; while filtering, the latest SEARCH_LIMIT, so a search covers more than one
  // page, and the matches are split into pages.
  const expenses = useExpenses(groupId, filtering ? SEARCH_LIMIT : reach * PAGE_SIZE)
  const total = useExpenseCount(groupId, `${expenses.data?.[0]?.id}:${expenses.data?.length}`)
  const events = useEvents(groupId)
  const [adding, setAdding] = React.useState(false)
  const [editing, setEditing] = React.useState<Expense | null>(null)
  const list = React.useRef<HTMLDivElement>(null)
  // A new search starts from its first page.
  React.useEffect(() => setPage(1), [query, person, plan])
  const plans = new Map((events.data ?? []).map((ev) => [ev.id, ev.title]))
  const names = new Map(members.map((m) => [m.uid, m.name]))
  const photos = new Map(members.map((m) => [m.uid, m.photo]))
  const memberIds = new Set(members.map((m) => m.uid))
  const remove = useAction()
  const { confirm, dialog } = useConfirm()
  // For the warnings before deleting: paying back since, and bank transfers in progress.
  const payments = usePayments(groupId)
  const confirmed = useConfirmedSettlements(groupId)
  const pending = usePendingSettlements(groupId)
  const who = (uid: string) => (uid === user.uid ? "You" : (names.get(uid) ?? "A former member"))
  const whom = (uid: string) => (uid === user.uid ? "you" : (names.get(uid) ?? "a former member"))

  /** What deleting would upset: paying back done since it was added, or a transfer under way. */
  const deleteWarnings = (e: Expense): string[] => {
    const people = new Set([e.paidBy, ...e.participants])
    const between = (x: { from: string; to: string }) => people.has(x.from) && people.has(x.to)
    const warnings: string[] = []
    const paidSince = [
      ...(payments.data ?? []).map((p) => ({ from: p.from, to: p.to, at: p.createdAt })),
      ...(confirmed.data ?? []).map((s) => ({ from: s.from, to: s.to, at: s.confirmedAt })),
    ]
      .filter((x) => x.at && e.createdAt && x.at > e.createdAt && between(x))
      .sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0))[0]
    if (paidSince?.at) {
      warnings.push(
        `${who(paidSince.from)} paid ${whom(paidSince.to)} back on ${shortDate(paidSince.at)}, after this was added. Deleting it changes what they owe again.`,
      )
    }
    const transfer = (pending.data ?? []).find(between)
    if (transfer) {
      warnings.push(
        `${who(transfer.from)} ${transfer.from === user.uid ? "have" : "has"} a bank transfer of ${formatVnd(transfer.amount)} to ${whom(transfer.to)} in progress. Its amount was set before this change, so it may end up too much or too little.`,
      )
    }
    return warnings
  }

  const askDelete = async (e: Expense) => {
    const warnings = deleteWarnings(e)
    const ok = await confirm({
      title: `Delete “${e.description}”?`,
      body: (
        <>
          {formatVnd(e.amount)} stops counting in everyone's balances. It stays in the history,
          marked deleted, and can be brought back.
          {warnings.length > 0 && (
            <span className="mt-3 flex flex-col gap-2">
              {warnings.map((w) => (
                <span key={w} className="flex gap-2 rounded-lg bg-marigold-soft p-2.5 text-ink">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {w}
                </span>
              ))}
            </span>
          )}
        </>
      ),
      action: "Delete expense",
    })
    if (ok) void remove.run(() => deleteExpense(groupId, e.id, user.uid), dataErrorMessage)
  }

  const matches = (expenses.data ?? []).filter(
    (e) =>
      (!query ||
        e.description.toLowerCase().includes(query) ||
        (e.reference ?? "").toLowerCase().includes(query)) &&
      (!person || e.paidBy === person || e.participants.includes(person)) &&
      (!plan || e.eventId === plan),
  )
  // Unfiltered, the server's count gives the last page; until it's in, what's loaded (and one
  // more page if there's more).
  const pages = filtering
    ? pageCount(matches.length, PAGE_SIZE)
    : pageCount(total ?? (expenses.data?.length ?? 0) + (expenses.more ? 1 : 0), PAGE_SIZE)
  const shown = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const goTo = (p: number) => {
    setPage(p)
    setReach((r) => Math.max(r, p))
    scrollToTop(list.current)
  }
  // Added, changed or deleted by someone else since your last visit.
  const isNew = (e: Expense) => {
    if (!newSince) return false
    const at = e.deletedAt ?? e.editedAt ?? e.createdAt
    const by = e.deletedBy ?? e.editedBy ?? e.createdBy
    return at !== null && at > newSince && by !== user.uid
  }
  const newCount = (expenses.data ?? []).filter(isNew).length
  const form = (onDone?: () => void, initial?: Expense) => (
    <ExpenseForm
      key={initial?.id ?? "new"}
      groupId={groupId}
      members={members}
      events={events.data ?? []}
      initial={initial}
      onDone={onDone}
    />
  )

  return (
    <div className="grid grid-cols-1 items-start gap-6 @4xl/main:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      {dialog}
      <div className="hidden @4xl/main:sticky @4xl/main:top-6 @4xl/main:block">
        <Panel title="Add an expense">{form()}</Panel>
      </div>

      <Panel
        title="History"
        action={
          newCount > 0 ? (
            <span className="rounded-full bg-marigold-soft px-2 py-0.5 text-xs font-semibold text-ink">
              {newCount} new
            </span>
          ) : undefined
        }
      >
        <ErrorText>{remove.error}</ErrorText>
        {expenses.error ? (
          <ErrorText>{dataErrorMessage(expenses.error)}</ErrorText>
        ) : !expenses.data ? (
          <Loading />
        ) : expenses.data.length === 0 ? (
          <Empty>Nothing yet. Add the first thing someone paid for.</Empty>
        ) : (
          <>
            <HistoryFilters
              search={search}
              onSearch={setSearch}
              person={person}
              onPerson={setPerson}
              plan={plan}
              onPlan={setPlan}
              members={members}
              events={events.data ?? []}
            />
            <div ref={list} className="scroll-mt-6" />
            {shown.length === 0 && !filtering && expenses.more ? (
              // A later page, still on its way.
              <Loading />
            ) : shown.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">Nothing matches.</p>
            ) : (
              <ul className="-my-2 divide-y divide-line">
                {shown.map((e) => {
                  const myShare = expenseShares(e).get(user.uid) ?? 0
                  const payer =
                    e.paidBy === user.uid ? "You" : (names.get(e.paidBy) ?? "A former member")
                  const addedBy =
                    e.createdBy === e.paidBy
                      ? null
                      : e.createdBy === user.uid
                        ? "you"
                        : (names.get(e.createdBy) ?? "a former member")
                  const mayChange = e.createdBy === user.uid || e.paidBy === user.uid
                  // Rules check everyone in it is still in the group.
                  const editable =
                    memberIds.has(e.paidBy) && e.participants.every((p) => memberIds.has(p))
                  const lockedTitle = "Someone in it has left the group, so it can't be changed"
                  if (e.deletedAt) {
                    return (
                      <li key={e.id} className="flex items-center gap-3 py-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-canvas text-muted ring-1 ring-line">
                          <Trash2 className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2">
                            <span className="truncate text-muted line-through">
                              {e.description}
                            </span>
                            {isNew(e) && <NewBadge />}
                          </p>
                          <p className="text-xs text-muted">
                            {who(e.deletedBy ?? "")} deleted it · {shortDate(e.deletedAt)}
                          </p>
                        </div>
                        <p className="text-sm text-muted tabular-nums line-through">
                          {formatVnd(e.amount)}
                        </p>
                        {mayChange && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={!editable || remove.busy}
                            title={editable ? "Count it again" : lockedTitle}
                            onClick={() =>
                              void remove.run(
                                () => restoreExpense(groupId, e.id, user.uid),
                                dataErrorMessage,
                              )
                            }
                          >
                            <RotateCcw className="size-3.5" aria-hidden />
                            Restore
                          </Button>
                        )}
                      </li>
                    )
                  }
                  return (
                    <li key={e.id} className="flex items-start gap-3 py-3">
                      <Avatar
                        name={names.get(e.paidBy) ?? "?"}
                        uid={e.paidBy}
                        photo={photos.get(e.paidBy)}
                      />
                      <div className="min-w-0 flex-1">
                        {/* What and who on the left, the amounts on the right; plan, split,
                            reference and photos below use the whole width. */}
                        <div className="flex items-start gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2">
                              <span className="line-clamp-2 min-w-0 font-semibold break-words">
                                {e.description}
                              </span>
                              {isNew(e) && <NewBadge />}
                            </p>
                            <p className="text-xs text-muted">
                              {payer} paid ·{" "}
                              {e.split !== "equal"
                                ? `${e.participants.length} people`
                                : e.participants.length === 1
                                  ? "not split"
                                  : `split ${e.participants.length} ways`}{" "}
                              ·{" "}
                              {new Date(`${e.spentOn}T00:00`).toLocaleDateString(undefined, {
                                day: "numeric",
                                month: "short",
                              })}
                            </p>
                            {(addedBy || e.editedAt) && (
                              <p className="text-xs text-muted">
                                {addedBy && <>Added by {addedBy}</>}
                                {addedBy && e.editedAt && " · "}
                                {e.editedAt && "Edited"}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-bold whitespace-nowrap tabular-nums">
                              {formatVnd(e.amount)}
                            </p>
                            {myShare > 0 && (
                              <p className="text-xs whitespace-nowrap text-muted tabular-nums">
                                <span className="hidden sm:inline">your share </span>
                                <span className="sm:hidden">yours </span>
                                {formatVnd(myShare)}
                              </p>
                            )}
                          </div>
                        </div>
                        {e.eventId && (
                          <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                            <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                            <span className="truncate">
                              {plans.get(e.eventId) ?? "A plan that was deleted"}
                            </span>
                          </p>
                        )}
                        {e.split !== "equal" && <SplitDetails expense={e} names={names} />}
                        {e.reference && <Reference text={e.reference} />}
                        {e.photos.length > 0 && <ExpensePhotos groupId={groupId} expense={e} />}
                      </div>
                      {/* The same width with or without buttons, so amounts line up. */}
                      {!mayChange && <div aria-hidden className="w-8 shrink-0 sm:w-[4.5rem]" />}
                      {mayChange && (
                        <div className="-mr-1 flex shrink-0 flex-col gap-1 sm:flex-row">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Edit ${e.description}`}
                            title={editable ? "Edit" : lockedTitle}
                            disabled={!editable}
                            onClick={() => setEditing(e)}
                          >
                            <Pencil className="size-4" aria-hidden />
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            aria-label={`Delete ${e.description}`}
                            title={editable ? "Delete" : lockedTitle}
                            disabled={!editable || remove.busy}
                            onClick={() => void askDelete(e)}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            <Pagination
              page={Math.min(page, pages)}
              pages={pages}
              onPage={goTo}
              label="Expense pages"
            />
            {filtering && expenses.more && (
              <p className="mt-3 text-center text-xs text-muted">
                Searched the latest {SEARCH_LIMIT} expenses.
              </p>
            )}
          </>
        )}
      </Panel>

      {/* One column (phones, or beside the docked assistant): the form opens from a button
          that stays in reach at the bottom of the page's own column, never under the assistant. */}
      <div className="pointer-events-none sticky bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 -mt-2 flex justify-end @4xl/main:hidden">
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="pointer-events-auto inline-flex h-12 items-center gap-2 rounded-full bg-brand px-5 text-sm font-bold text-white shadow-lg hover:bg-brand-dark"
        >
          <Plus className="size-5" aria-hidden />
          Add expense
        </button>
      </div>
      {adding && (
        <Sheet title="Add an expense" onClose={() => setAdding(false)}>
          {form(() => setAdding(false))}
        </Sheet>
      )}
      {editing && (
        <Sheet title="Edit expense" onClose={() => setEditing(null)}>
          {form(() => setEditing(null), editing)}
        </Sheet>
      )}
    </div>
  )
}

/** Search by name or reference, and narrow to a person or a plan. */
function HistoryFilters({
  search,
  onSearch,
  person,
  onPerson,
  plan,
  onPlan,
  members,
  events,
}: {
  search: string
  onSearch: (v: string) => void
  person: string
  onPerson: (v: string) => void
  plan: string
  onPlan: (v: string) => void
  members: Member[]
  events: HangoutEvent[]
}) {
  const select =
    "h-9 min-w-0 rounded-lg bg-surface px-2 text-sm ring-1 ring-line focus:ring-2 focus:ring-brand focus:outline-none"
  return (
    <div className="mb-4 grid grid-cols-2 gap-2">
      <label className="relative col-span-2">
        <span className="sr-only">Search expenses</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search"
          className={cx(select, "w-full pl-8")}
        />
      </label>
      <select
        aria-label="Person"
        value={person}
        onChange={(e) => onPerson(e.target.value)}
        className={cx(select, events.length === 0 && "col-span-2")}
      >
        <option value="">Everyone</option>
        {members.map((m) => (
          <option key={m.uid} value={m.uid}>
            {m.name}
          </option>
        ))}
      </select>
      {events.length > 0 && (
        <select
          aria-label="Plan"
          value={plan}
          onChange={(e) => onPlan(e.target.value)}
          className={select}
        >
          <option value="">Any plan</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}

const selectClass =
  "h-10 w-full rounded-lg bg-surface px-3 text-sm ring-1 ring-line focus:ring-2 focus:ring-brand focus:outline-none"

const SPLIT_MODES: { id: SplitKind; label: string }[] = [
  { id: "equal", label: "Equally" },
  { id: "shares", label: "By shares" },
  { id: "amounts", label: "By amounts" },
]

/** Shares go up and down in halves: a child might count as ½, a couple as 2. */
const SHARE_STEP = 0.5
const MAX_SHARES = 20

function formatShares(n: number) {
  return n % 1 === 0 ? String(n) : `${Math.floor(n) || ""}½`
}

/** What the form would save: who's in, how much each owes, and the weights to store. */
type Split =
  | { ok: true; participants: string[]; weights: number[] | null; shares: Map<string, number> }
  | { ok: false; message: string }

function computeSplit(
  mode: SplitKind,
  amount: number | null,
  people: string[],
  shareCounts: Record<string, number>,
  amountTexts: Record<string, string>,
): Split {
  if (people.length === 0) return { ok: false, message: "Pick at least one person to split with." }
  if (mode === "equal") {
    return {
      ok: true,
      participants: people,
      weights: null,
      shares: amount ? splitEqually(amount, people) : new Map(),
    }
  }
  if (mode === "shares") {
    const inSplit = people.filter((p) => (shareCounts[p] ?? 1) > 0)
    if (inSplit.length === 0) return { ok: false, message: "Give someone at least ½ a share." }
    const weights = inSplit.map((p) => Math.round((shareCounts[p] ?? 1) * 2))
    return {
      ok: true,
      participants: inSplit,
      weights,
      shares: amount ? splitByWeights(amount, inSplit, weights) : new Map(),
    }
  }
  // By amounts.
  const entries: [string, number | null][] = []
  for (const p of people) {
    const text = (amountTexts[p] ?? "").trim()
    if (!text) {
      entries.push([p, null])
      continue
    }
    const value = parseVnd(text)
    if (!value) return { ok: false, message: `“${text}” isn't an amount. Try 250000 or 250k.` }
    entries.push([p, value])
  }
  if (!amount) return { ok: false, message: "Enter the total first." }
  const result = splitByAmounts(amount, entries)
  if (!result.ok) {
    return {
      ok: false,
      message:
        result.left > 0
          ? `Left to assign: ${formatVnd(result.left)}. Leave someone blank to share the rest.`
          : `That's ${formatVnd(-result.left)} more than the bill.`,
    }
  }
  const inSplit = people.filter((p) => (result.shares.get(p) ?? 0) > 0)
  return {
    ok: true,
    participants: inSplit,
    weights: inSplit.map((p) => result.shares.get(p) ?? 0),
    shares: result.shares,
  }
}

/** Shares as the form edits them (halves), from what's stored (weights are halves too). */
function initialShares(e?: Expense): Record<string, number> {
  if (e?.split !== "shares" || !e.weights) return {}
  return Object.fromEntries(e.participants.map((p, i) => [p, (e.weights?.[i] ?? 2) / 2]))
}

function initialAmounts(e?: Expense): Record<string, string> {
  if (e?.split !== "amounts" || !e.weights) return {}
  return Object.fromEntries(e.participants.map((p, i) => [p, String(e.weights?.[i] ?? "")]))
}

/**
 * Who's in the split: everyone's face to tap in or out, and an edit button
 * that opens the full list (names, checkboxes, search in big groups) for an easier view.
 */
function WhoIsIn({
  members,
  excluded,
  toggle,
  setExcluded,
}: {
  members: Member[]
  excluded: Set<string>
  toggle: (uid: string) => void
  setExcluded: (excluded: Set<string>) => void
}) {
  const user = useUser()
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState("")
  const chosen = members.filter((m) => !excluded.has(m.uid))
  const q = search.trim().toLowerCase()
  const listed = q
    ? members.filter((m) => `${m.name} ${m.altName ?? ""}`.toLowerCase().includes(q))
    : members
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {members.map((m) => {
          const on = !excluded.has(m.uid)
          return (
            // Phones: a chip with the name. Large screens: just the avatar, and the name in a
            // small popover on hover or keyboard focus.
            <span key={m.uid} className="group relative">
              <button
                type="button"
                aria-pressed={on}
                aria-label={m.name}
                onClick={() => toggle(m.uid)}
                className={cx(
                  "flex items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-sm font-medium ring-1 transition lg:p-0.5",
                  on
                    ? "bg-brand text-white ring-brand"
                    : "bg-surface text-muted ring-line lg:opacity-45 lg:grayscale",
                )}
              >
                <Avatar name={m.name} uid={m.uid} photo={m.photo} size="sm" />
                <span className="lg:hidden">{m.name}</span>
              </button>
              <span
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-has-focus-visible:opacity-100 lg:block"
              >
                <span className="font-semibold">{m.name}</span>
                {m.altName && <span className="text-white/70"> · {m.altName}</span>}
                <span className="block text-white/70">
                  {on ? "In the split" : "Not in the split"}
                </span>
              </span>
            </span>
          )
        })}
        <button
          type="button"
          aria-label="Choose from a list"
          title="Choose from a list"
          onClick={() => setOpen(true)}
          className="flex size-8 items-center justify-center self-center rounded-full text-muted ring-1 ring-line hover:bg-brand-soft hover:text-ink"
        >
          <Pencil className="size-3.5" aria-hidden />
        </button>
      </div>

      {open && (
        <Sheet
          title="Who's in"
          onClose={() => {
            setOpen(false)
            setSearch("")
          }}
        >
          <div className="flex flex-col gap-3">
            {members.length > 8 && (
              <label className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
                  aria-hidden
                />
                <Input
                  type="search"
                  aria-label="Find someone"
                  placeholder="Find someone"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  // The list sits inside the expense form: Enter mustn't save it.
                  onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                  className="pl-9"
                />
              </label>
            )}
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">
                {chosen.length} of {members.length} in the split
              </span>
              <span className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={chosen.length === members.length}
                  onClick={() => setExcluded(new Set())}
                >
                  Select all
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={chosen.length === 0}
                  onClick={() => setExcluded(new Set(members.map((m) => m.uid)))}
                >
                  Clear
                </Button>
              </span>
            </div>
            <ul className="flex flex-col divide-y divide-line">
              {listed.map((m) => {
                const on = !excluded.has(m.uid)
                return (
                  <li key={m.uid}>
                    <label className="flex cursor-pointer items-center gap-3 py-2.5">
                      <Avatar name={m.name} uid={m.uid} photo={m.photo} />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block truncate font-semibold">
                          {m.name}
                          {m.uid === user.uid && (
                            <span className="font-normal text-muted"> (you)</span>
                          )}
                        </span>
                        {m.altName && (
                          <span className="block truncate text-xs text-muted">{m.altName}</span>
                        )}
                      </span>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => toggle(m.uid)}
                        className="size-5 accent-brand"
                      />
                    </label>
                  </li>
                )
              })}
              {listed.length === 0 && (
                <li className="py-6 text-center text-sm text-muted">Nobody by that name.</li>
              )}
            </ul>
            <Button
              type="button"
              onClick={() => {
                setOpen(false)
                setSearch("")
              }}
            >
              Done
            </Button>
          </div>
        </Sheet>
      )}
    </>
  )
}

/**
 * Add an expense, or fix one (`initial`). The usual case is three things: what for, how much,
 * who's in. Who paid, the date, the plan, a reference and photos sit under "More", with a
 * summary of them so nothing's hidden by surprise.
 */
function ExpenseForm({
  groupId,
  members,
  events,
  initial,
  onDone,
}: {
  groupId: string
  members: Member[]
  events: HangoutEvent[]
  initial?: Expense
  onDone?: () => void
}) {
  const user = useUser()
  const editing = initial !== undefined
  const [description, setDescription] = React.useState(initial?.description ?? "")
  const [amountText, setAmountText] = React.useState(initial ? String(initial.amount) : "")
  const [spentOn, setSpentOn] = React.useState(initial?.spentOn ?? today())
  const [paidBy, setPaidBy] = React.useState(initial?.paidBy ?? user.uid)
  const [excluded, setExcluded] = React.useState<Set<string>>(
    () =>
      new Set(
        initial ? members.map((m) => m.uid).filter((u) => !initial.participants.includes(u)) : [],
      ),
  )
  const [mode, setMode] = React.useState<SplitKind>(initial?.split ?? "equal")
  const [shareCounts, setShareCounts] = React.useState(() => initialShares(initial))
  const [amountTexts, setAmountTexts] = React.useState(() => initialAmounts(initial))
  const [reference, setReference] = React.useState(initial?.reference ?? "")
  const [eventId, setEventId] = React.useState(initial?.eventId ?? "")
  const [photos, setPhotos] = React.useState<File[]>([])
  const [more, setMore] = React.useState(false)
  const { busy, error, run, setError } = useAction()
  // Upcoming plans first (soonest on top), then past ones (most recent on top).
  const now = Date.now()
  const planOptions = [
    ...events.filter((ev) => ev.startsAt.getTime() >= now),
    ...events.filter((ev) => ev.startsAt.getTime() < now).reverse(),
  ]

  const people = members.map((m) => m.uid).filter((uid) => !excluded.has(uid))
  const amount = parseVnd(amountText)
  const split = computeSplit(mode, amount, people, shareCounts, amountTexts)

  const toggle = (uid: string) =>
    setExcluded((prev) => {
      const next = new Set(prev)
      if (next.has(uid)) next.delete(uid)
      else next.add(uid)
      return next
    })

  const reset = () => {
    setDescription("")
    setAmountText("")
    setPaidBy(user.uid)
    setExcluded(new Set())
    setMode("equal")
    setShareCounts({})
    setAmountTexts({})
    setReference("")
    setEventId("")
    setPhotos([])
    setMore(false)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!description.trim()) return setError("Say what it was for.")
    if (!amount) return setError("Enter an amount in dong, like 250000, 250k or 1m.")
    if (!split.ok) return setError(split.message)
    const fields = {
      description,
      amount,
      paidBy: members.some((m) => m.uid === paidBy) ? paidBy : user.uid,
      participants: split.participants,
      split: mode,
      weights: split.weights,
      spentOn,
      reference,
      eventId: events.some((ev) => ev.id === eventId) ? eventId : null,
    }
    const ok = await run(
      () =>
        initial
          ? updateExpense(groupId, initial.id, fields, user.uid)
          : addExpense(groupId, { ...fields, photoFiles: photos }, user.uid),
      (e) => (e instanceof PhotoError ? e.message : dataErrorMessage(e)),
    )
    if (!ok) return
    if (!editing) reset()
    onDone?.()
  }

  const shareOf = (uid: string) => (split.ok ? split.shares.get(uid) : undefined)
  const payerName =
    paidBy === user.uid ? "you" : (members.find((m) => m.uid === paidBy)?.name ?? "you")
  const planName = events.find((ev) => ev.id === eventId)?.title
  const extras = [
    `Paid by ${payerName}`,
    spentOn === today()
      ? "today"
      : new Date(`${spentOn}T00:00`).toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
        }),
    planName,
    reference.trim() && "a reference",
    photos.length > 0 && `${photos.length} photo${photos.length === 1 ? "" : "s"}`,
  ].filter(Boolean)

  return (
    <form onSubmit={submit} className="@container flex flex-col gap-4" noValidate>
      <div className="grid gap-4 @xl:grid-cols-[1fr_16rem]">
        <Field label="What for">
          <Input
            placeholder="Lẩu dinner, Grab to the airport…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={120}
          />
        </Field>
        <AmountField value={amountText} onChange={setAmountText} />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium">Who's in</legend>
        <WhoIsIn members={members} excluded={excluded} toggle={toggle} setExcluded={setExcluded} />

        <div
          role="radiogroup"
          aria-label="How to split"
          className="inline-flex self-start rounded-xl bg-canvas p-1 ring-1 ring-line"
        >
          {SPLIT_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={mode === m.id}
              onClick={() => {
                setMode(m.id)
                setError(null)
              }}
              className={cx(
                "rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors",
                mode === m.id
                  ? "bg-surface text-ink shadow-sm ring-1 ring-line"
                  : "text-muted hover:text-ink",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        {mode === "equal" ? (
          amount && split.ok && people.length > 0 ? (
            <EqualPreview amount={amount} shares={split.shares} members={members} />
          ) : null
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-xl ring-1 ring-line">
            {members
              .filter((m) => !excluded.has(m.uid))
              .map((m) => (
                <li key={m.uid} className="flex items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}</span>
                  {mode === "shares" ? (
                    <ShareStepper
                      name={m.name}
                      value={shareCounts[m.uid] ?? 1}
                      onChange={(v) => setShareCounts((prev) => ({ ...prev, [m.uid]: v }))}
                    />
                  ) : (
                    <div className="w-28 shrink-0">
                      <Input
                        aria-label={`${m.name}'s amount`}
                        placeholder="rest"
                        value={amountTexts[m.uid] ?? ""}
                        onChange={(e) =>
                          setAmountTexts((prev) => ({ ...prev, [m.uid]: e.target.value }))
                        }
                        autoComplete="off"
                        className="h-9 text-right tabular-nums"
                      />
                    </div>
                  )}
                  <span className="w-24 shrink-0 text-right text-sm tabular-nums text-muted">
                    {shareOf(m.uid) !== undefined ? formatVnd(shareOf(m.uid) ?? 0) : "–"}
                  </span>
                </li>
              ))}
          </ul>
        )}
        {mode === "amounts" && (
          <p className={cx("text-xs", split.ok || !amount ? "text-muted" : "text-owe")}>
            {split.ok || !amount
              ? "Type what each person had. Leave boxes blank to share the rest equally."
              : split.message}
          </p>
        )}
      </fieldset>

      <div className="rounded-xl ring-1 ring-line">
        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore(!more)}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-brand-soft/60"
        >
          <span className="font-medium">More</span>
          <span className="min-w-0 flex-1 truncate text-muted">{extras.join(" · ")}</span>
          <ChevronDown
            className={cx("size-4 shrink-0 text-muted transition-transform", more && "rotate-180")}
            aria-hidden
          />
        </button>
        {more && (
          <div className="flex flex-col gap-4 border-t border-line p-3">
            <div className="grid gap-4 @md:grid-cols-2">
              <Field label="Paid by">
                <select
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  className={selectClass}
                >
                  <option value={user.uid}>You</option>
                  {members
                    .filter((m) => m.uid !== user.uid)
                    .map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.name}
                        {m.altName ? ` (${m.altName})` : ""}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Date">
                <Input
                  type="date"
                  value={spentOn}
                  max={today()}
                  onChange={(e) => setSpentOn(e.target.value)}
                />
              </Field>
              {planOptions.length > 0 && (
                <Field label="Plan" hint="Which plan it was for, from the Plans tab.">
                  <select
                    value={eventId}
                    onChange={(e) => setEventId(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">No plan</option>
                    {planOptions.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} ·{" "}
                        {ev.startsAt.toLocaleDateString(undefined, {
                          day: "numeric",
                          month: "short",
                        })}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
            <Field label="Reference">
              <Input
                placeholder="Bill no. 0123, booking link…"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={300}
              />
            </Field>
            {editing ? (
              initial.photos.length > 0 && (
                <p className="text-xs text-muted">
                  Photos stay as they are. To change them, delete the expense and add it again.
                </p>
              )
            ) : (
              <PhotoPicker files={photos} onChange={setPhotos} />
            )}
          </div>
        )}
      </div>

      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy && photos.length > 0
            ? "Uploading photos…"
            : editing
              ? "Save changes"
              : "Add expense"}
        </Button>
        {editing && (
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}

/** "333.333 ₫ each, Chi 333.334 ₫": exact, with whoever takes the last dong named. */
function EqualPreview({
  amount,
  shares,
  members,
}: {
  amount: number
  shares: Map<string, number>
  members: Member[]
}) {
  if (shares.size < 2) return null
  const base = Math.floor(amount / shares.size)
  const names = new Map(members.map((m) => [m.uid, m.name]))
  const more = [...shares].filter(([, v]) => v > base)
  return (
    <p className="text-xs text-muted tabular-nums">
      {formatVnd(base)} each
      {more.length > 0 && (
        <>
          , {more.map(([p]) => names.get(p) ?? "?").join(", ")} {formatVnd(base + 1)}
        </>
      )}
      .
    </p>
  )
}

function ShareStepper({
  name,
  value,
  onChange,
}: {
  name: string
  value: number
  onChange: (value: number) => void
}) {
  const step = (by: number) => onChange(Math.min(MAX_SHARES, Math.max(0, value + by)))
  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label={`Fewer shares for ${name}`}
        disabled={value <= 0}
        onClick={() => step(-SHARE_STEP)}
      >
        <Minus className="size-3.5" aria-hidden />
      </Button>
      <span className="w-9 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {formatShares(value)}
      </span>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label={`More shares for ${name}`}
        disabled={value >= MAX_SHARES}
        onClick={() => step(SHARE_STEP)}
      >
        <Plus className="size-3.5" aria-hidden />
      </Button>
    </div>
  )
}

/** "split by shares ▸": who owes what for an uneven expense, opened on demand. */
function SplitDetails({ expense, names }: { expense: Expense; names: Map<string, string> }) {
  const shares = expenseShares(expense)
  return (
    <details className="mt-1 text-xs text-muted">
      <summary className="cursor-pointer select-none hover:text-ink">
        {expense.split === "shares" ? "split by shares" : "split by amounts"}
      </summary>
      <ul className="mt-1 flex flex-col gap-0.5">
        {expense.participants.map((p, i) => (
          <li key={p} className="flex justify-between gap-4 tabular-nums">
            <span className="truncate">
              {names.get(p) ?? "A former member"}
              {expense.split === "shares" && expense.weights && (
                <> × {formatShares((expense.weights[i] ?? 0) / 2)}</>
              )}
            </span>
            <span>{formatVnd(shares.get(p) ?? 0)}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** Receipt or bill photos for a new expense: picked or taken, shown as thumbnails, removable. */
function PhotoPicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const input = React.useRef<HTMLInputElement>(null)
  const previews = React.useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])
  React.useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews])

  const add = (picked: FileList | null) => {
    const images = [...(picked ?? [])].filter((f) => f.type.startsWith("image/"))
    onChange([...files, ...images].slice(0, MAX_PHOTOS))
  }

  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">Photos</span>
      <div className="flex flex-wrap gap-2">
        {previews.map((url, i) => (
          <div key={url} className="relative">
            <img
              src={url}
              alt={`Photo ${i + 1}`}
              className="size-16 rounded-lg object-cover ring-1 ring-line"
            />
            <button
              type="button"
              aria-label={`Remove photo ${i + 1}`}
              onClick={() => onChange(files.filter((_, j) => j !== i))}
              className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-ink text-white ring-2 ring-surface"
            >
              <X className="size-3" aria-hidden />
            </button>
          </div>
        ))}
        {files.length < MAX_PHOTOS && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex size-16 flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-line text-xs text-muted hover:bg-brand-soft hover:text-ink"
          >
            <Camera className="size-5" aria-hidden />
            Add
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          add(e.target.files)
          e.target.value = ""
        }}
      />
      <span className="text-xs text-muted">Receipts or bills, up to {MAX_PHOTOS}.</span>
    </div>
  )
}

/** A reference as typed. A web link opens in a new tab; anything else is just text. */
function Reference({ text }: { text: string }) {
  const url = /^https?:\/\/\S+$/i.test(text) ? text : null
  return (
    <p className="mt-1 flex items-center gap-1 text-xs text-muted">
      <Link2 className="size-3.5 shrink-0" aria-hidden />
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="truncate font-medium text-brand hover:underline"
        >
          {text}
        </a>
      ) : (
        <span className="truncate">{text}</span>
      )}
    </p>
  )
}

/** Thumbnails of an expense's photos; each opens at full resolution in a new tab. */
function ExpensePhotos({ groupId, expense }: { groupId: string; expense: Expense }) {
  const [urls, setUrls] = React.useState<({ thumb: string; full: string } | null)[] | null>(null)

  React.useEffect(() => {
    let cancelled = false
    void Promise.all(
      expense.photos.map((name) =>
        Promise.all([
          expenseThumbUrl(groupId, expense.id, name),
          expensePhotoUrl(groupId, expense.id, name),
        ]).then(
          ([thumb, full]) => ({ thumb, full }),
          () => null,
        ),
      ),
    ).then((found) => !cancelled && setUrls(found))
    return () => {
      cancelled = true
    }
  }, [groupId, expense.id, expense.photos])

  return (
    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Photos">
      {expense.photos.map((name, i) => {
        const url = urls?.[i]
        return (
          <li key={name}>
            {url ? (
              <a href={url.full} target="_blank" rel="noopener noreferrer">
                <img
                  src={url.thumb}
                  alt={`Photo ${i + 1} of ${expense.description}`}
                  loading="lazy"
                  className="size-12 rounded-md object-cover ring-1 ring-line hover:ring-brand"
                />
              </a>
            ) : (
              <span
                title={urls ? "This photo is gone" : "Loading"}
                className="flex size-12 items-center justify-center rounded-md bg-canvas text-muted ring-1 ring-line"
              >
                <ImageIcon className="size-4" aria-hidden />
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
