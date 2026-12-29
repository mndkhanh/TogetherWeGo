import {
  ArrowLeft,
  ArrowUp,
  Check,
  History,
  ImageIcon,
  ImagePlus,
  MessageSquare,
  Receipt,
  Sparkles,
  SquarePen,
  Trash2,
  Wallet,
  X,
} from "lucide-react"
import * as React from "react"
import { Link, useLocation } from "react-router"

import { useConfirm } from "@/components/confirm"
import { StoolLoader } from "@/components/stool"
import { Button, cx } from "@/components/ui"
import {
  addDraft,
  askAssistant,
  deleteChat,
  setDraftState,
  useChatMessages,
  useChats,
  type Chat,
  type ChatMessage,
  type Draft,
  type DraftState,
} from "@/lib/assistant"
import { useUser } from "@/lib/auth"
import { formatVnd } from "@/lib/money"
import { callErrorMessage } from "@/lib/payments"
import { PhotoError } from "@/lib/photos"
import { isEntryDraft, MAX_MESSAGE_CHARS, MAX_PHOTOS } from "@/shared/chat"
import { CATEGORY_LABELS } from "@/shared/finance"

const SUGGESTIONS = [
  "Who do I owe, and how much?",
  "What did I spend this month?",
  "Add 150k for coffee, I paid, split with everyone",
  "I spent 65k on lunch today",
  "How do I get paid by bank transfer?",
]

interface Pending {
  text: string
  photoUrls: string[]
  /** Set once the function answers; cleared when the answer shows up in the chat. */
  answerId?: string
  error?: string
  retry?: { text: string; photos: File[] }
}

/** The chat you had open, so the assistant reopens on it. */
const chatKey = (uid: string) => `twg:assistant-chat:${uid}`

/**
 * The AI assistant, in a sidebar (see App.tsx): ask about your groups and money, get help with
 * the app, or send photos of bills, receipts and transfers. Drafts are cards you add yourself.
 * Your chats are kept in your account (users/{uid}/chats): start a new one, or go back to one.
 */
export function AssistantSidebar({ onClose }: { onClose: () => void }) {
  const user = useUser()
  const { pathname } = useLocation()
  const groupId = /^\/g\/([^/]+)/.exec(pathname)?.[1] ?? null
  const chats = useChats(user.uid)
  const [chatId, setChatIdState] = React.useState<string | null>(() =>
    localStorage.getItem(chatKey(user.uid)),
  )
  const setChatId = React.useCallback(
    (id: string | null) => {
      setChatIdState(id)
      if (id) localStorage.setItem(chatKey(user.uid), id)
      else localStorage.removeItem(chatKey(user.uid))
    },
    [user.uid],
  )
  const [showChats, setShowChats] = React.useState(false)
  const history = useChatMessages(user.uid, chatId)
  const { confirm, dialog } = useConfirm()
  const [text, setText] = React.useState("")
  const [files, setFiles] = React.useState<File[]>([])
  const [notice, setNotice] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState<Pending | null>(null)
  // The photos sent with a question, for attaching to the expenses its answer drafts.
  const sentPhotos = React.useRef(new Map<string, File[]>())
  const input = React.useRef<HTMLTextAreaElement>(null)
  const filePicker = React.useRef<HTMLInputElement>(null)
  const end = React.useRef<HTMLDivElement>(null)

  const messages = history.messages
  const previews = React.useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])
  React.useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews])

  // The chat you had open was deleted (here or on another device): start afresh.
  React.useEffect(() => {
    if (chatId && chats && !pending && !chats.some((c) => c.id === chatId)) setChatId(null)
  }, [chatId, chats, pending, setChatId])

  // The answer is in the chat: the stand-in for the question can go.
  React.useEffect(() => {
    if (pending?.answerId && messages?.some((m) => m.id === pending.answerId)) {
      pending.photoUrls.forEach((u) => URL.revokeObjectURL(u))
      setPending(null)
    }
  }, [messages, pending])

  React.useEffect(() => {
    end.current?.scrollIntoView({ block: "end" })
  }, [messages?.length, pending, chatId])

  React.useEffect(() => {
    if (!showChats) input.current?.focus()
  }, [showChats, chatId])

  const busy = pending !== null && !pending.error

  const addFiles = (picked: File[]) => {
    const room = MAX_PHOTOS - files.length
    setNotice(
      picked.length > room ? `Up to ${MAX_PHOTOS} photos at a time: the rest were left out.` : null,
    )
    setFiles([...files, ...picked.slice(0, Math.max(room, 0))])
  }

  const send = async (question: string, photos: File[]) => {
    const q = question.trim()
    if ((!q && photos.length === 0) || busy) return
    setText("")
    setFiles([])
    setNotice(null)
    setPending({ text: q, photoUrls: photos.map((f) => URL.createObjectURL(f)) })
    try {
      const answer = await askAssistant(chatId, q, photos, groupId)
      if (photos.length) sentPhotos.current.set(answer.answerId, photos)
      setPending((p) => p && { ...p, answerId: answer.answerId })
      if (answer.chatId !== chatId) setChatId(answer.chatId)
    } catch (e) {
      setPending(
        (p) =>
          p && {
            ...p,
            error: e instanceof PhotoError ? e.message : callErrorMessage(e),
            retry: { text: q, photos },
          },
      )
    }
  }

  const retry = () => {
    const again = pending?.retry
    if (!again) return
    pending?.photoUrls.forEach((u) => URL.revokeObjectURL(u))
    setPending(null)
    void send(again.text, again.photos)
  }

  const dropPending = () => {
    pending?.photoUrls.forEach((u) => URL.revokeObjectURL(u))
    setPending(null)
  }

  const openChat = (id: string | null) => {
    if (busy) return
    if (pending) dropPending()
    setChatId(id)
    setShowChats(false)
  }

  const removeChat = async (chat: Chat) => {
    const ok = await confirm({
      title: "Delete this chat?",
      body: `"${chat.title}" is deleted on every device. Expenses and My money entries you added from it stay.`,
      action: "Delete chat",
    })
    if (!ok) return
    if (chat.id === chatId) setChatId(null)
    await deleteChat(user.uid, chat.id)
  }

  const empty = messages !== undefined && messages.length === 0 && !pending
  const title = chats?.find((c) => c.id === chatId)?.title

  return (
    <div className="flex h-full flex-col">
      {dialog}
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3">
        {showChats ? (
          <button
            type="button"
            onClick={() => setShowChats(false)}
            aria-label="Back to the chat"
            title="Back"
            className="grid size-9 place-items-center rounded-lg text-muted hover:bg-brand-soft hover:text-ink"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>
        ) : (
          <span className="ml-1 grid size-7 shrink-0 place-items-center rounded-full bg-marigold text-ink">
            <Sparkles className="size-4" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h2 id="assistant-title" className="flex items-center gap-2 leading-tight font-bold">
            {showChats ? "Your chats" : "Assistant"}
            {!showChats && (
              <span className="rounded-full bg-marigold-soft px-2 py-0.5 text-[11px] font-semibold text-ink">
                Early access
              </span>
            )}
          </h2>
          {!showChats && title && (
            <p className="truncate text-xs text-muted" title={title}>
              {title}
            </p>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {!showChats && (
            <button
              type="button"
              onClick={() => setShowChats(true)}
              disabled={busy}
              aria-label="Your chats"
              title="Your chats"
              className="grid size-9 place-items-center rounded-lg text-muted hover:bg-brand-soft hover:text-ink disabled:opacity-40"
            >
              <History className="size-[1.1rem]" aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={() => openChat(null)}
            disabled={busy || (!showChats && chatId === null && !pending)}
            aria-label="New chat"
            title="New chat"
            className="grid size-9 place-items-center rounded-lg text-muted hover:bg-brand-soft hover:text-ink disabled:opacity-40"
          >
            <SquarePen className="size-[1.1rem]" aria-hidden />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the assistant"
            title="Close"
            className="grid size-9 place-items-center rounded-lg text-muted hover:bg-brand-soft hover:text-ink"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
      </div>

      {showChats ? (
        <ChatList
          chats={chats}
          current={chatId}
          onOpen={openChat}
          onDelete={(c) => void removeChat(c)}
        />
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages === undefined && !history.failed && (
              <p className="py-6 text-center text-sm text-muted">Loading…</p>
            )}
            {history.failed && (
              <p role="alert" className="py-6 text-center text-sm text-owe">
                Couldn't load this chat. Check your connection.
              </p>
            )}
            {empty && <Welcome onPick={(s) => void send(s, [])} />}
            <ol className="flex flex-col gap-4">
              {messages?.map((m) => (
                <li key={m.id}>
                  {m.role === "user" ? (
                    <UserBubble text={m.text} sent={m.photos ?? 0} />
                  ) : (
                    <AnswerBubble message={m} photos={sentPhotos.current.get(m.id) ?? []} />
                  )}
                </li>
              ))}
              {pending && (
                <li className="flex flex-col gap-2">
                  <UserBubble text={pending.text} previews={pending.photoUrls} />
                  {pending.error ? (
                    <div
                      role="alert"
                      className="mr-8 rounded-2xl bg-brand-soft/60 px-3.5 py-2.5 text-sm"
                    >
                      <p className="text-owe">{pending.error}</p>
                      <div className="mt-2 flex gap-2">
                        <Button size="sm" variant="secondary" onClick={retry}>
                          Try again
                        </Button>
                        <Button size="sm" variant="ghost" onClick={dropPending}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="flex items-center gap-2 text-sm text-muted">
                      <StoolLoader className="h-6 w-auto" />
                      {pending.photoUrls.length > 1
                        ? `Reading ${pending.photoUrls.length} photos…`
                        : "Looking into it…"}
                    </p>
                  )}
                </li>
              )}
            </ol>
            <div ref={end} />
          </div>

          <form
            className="shrink-0 border-t border-line bg-surface px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onSubmit={(e) => {
              e.preventDefault()
              void send(text, files)
            }}
            onPaste={(e) => {
              const pasted = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"))
              if (pasted.length) {
                e.preventDefault()
                addFiles(pasted)
              }
            }}
          >
            {previews.length > 0 && (
              <ul className="mb-2 flex flex-wrap gap-2" aria-label="Photos to send">
                {previews.map((url, i) => (
                  <li key={url} className="relative">
                    <img
                      src={url}
                      alt={`Photo ${i + 1}`}
                      className="size-14 rounded-lg object-cover ring-1 ring-line"
                    />
                    <span className="absolute bottom-0.5 left-0.5 rounded bg-ink/70 px-1 text-[10px] font-bold text-white">
                      {i + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFiles(files.filter((_, j) => j !== i))}
                      aria-label={`Remove photo ${i + 1}`}
                      className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-ink text-white ring-2 ring-surface hover:bg-owe"
                    >
                      <X className="size-3" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {notice && <p className="mb-2 px-1 text-xs text-owe">{notice}</p>}
            <div className="flex items-end gap-2 rounded-2xl bg-canvas p-1.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-brand">
              <input
                ref={filePicker}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  addFiles([...(e.target.files ?? [])])
                  e.target.value = ""
                }}
              />
              <button
                type="button"
                onClick={() => filePicker.current?.click()}
                disabled={files.length >= MAX_PHOTOS}
                aria-label="Add photos of bills, receipts or transfers"
                title={`Add photos (up to ${MAX_PHOTOS})`}
                className="grid size-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-brand-soft hover:text-ink disabled:opacity-40"
              >
                <ImagePlus className="size-5" aria-hidden />
              </button>
              <label htmlFor="assistant-input" className="sr-only">
                Ask the assistant
              </label>
              <textarea
                id="assistant-input"
                ref={input}
                rows={1}
                value={text}
                maxLength={MAX_MESSAGE_CHARS}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    void send(text, files)
                  }
                }}
                placeholder={
                  files.length > 1
                    ? "Anything to add? I'll sort them out"
                    : files.length
                      ? "Say something about it (optional)"
                      : "Ask about your money…"
                }
                className="max-h-36 min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-sm [field-sizing:content] placeholder:text-muted focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || (!text.trim() && files.length === 0)}
                aria-label="Send"
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand text-white hover:bg-brand-dark disabled:opacity-40"
              >
                <ArrowUp className="size-5" aria-hidden />
              </button>
            </div>
            <p className="mt-2 px-1 text-[11px] text-muted">
              AI can get things wrong. Nothing is saved until you tap Add.
            </p>
          </form>
        </>
      )}
    </div>
  )
}

const RELATIVE = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })

function when(date: Date | null): string {
  if (!date) return ""
  const days = Math.round(
    (new Date(date).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000,
  )
  if (days > -7) return RELATIVE.format(days, "day")
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" })
}

/** Your chats, most recent first: open one, or delete it. */
function ChatList({
  chats,
  current,
  onOpen,
  onDelete,
}: {
  chats: Chat[] | undefined
  current: string | null
  onOpen: (id: string | null) => void
  onDelete: (chat: Chat) => void
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
      <button
        type="button"
        onClick={() => onOpen(null)}
        className="mb-3 flex w-full items-center gap-2.5 rounded-xl bg-brand px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
      >
        <SquarePen className="size-4" aria-hidden />
        New chat
      </button>
      {chats === undefined && <p className="py-6 text-center text-sm text-muted">Loading…</p>}
      {chats?.length === 0 && (
        <p className="py-6 text-center text-sm text-muted">
          No chats yet. Ask something to start one.
        </p>
      )}
      <ul className="flex flex-col gap-1">
        {chats?.map((c) => (
          <li
            key={c.id}
            className={cx(
              "group flex items-center rounded-xl",
              c.id === current ? "bg-brand-soft" : "hover:bg-brand-soft/60",
            )}
          >
            <button
              type="button"
              onClick={() => onOpen(c.id)}
              aria-current={c.id === current ? "true" : undefined}
              className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left"
            >
              <MessageSquare className="size-4 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{c.title}</span>
                <span className="block text-xs text-muted">{when(c.updatedAt)}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(c)}
              aria-label={`Delete "${c.title}"`}
              title="Delete chat"
              className="mr-1.5 grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface hover:text-owe"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Welcome({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex flex-col gap-4 pb-4">
      <div>
        <p className="font-semibold">Ask about your groups and your money.</p>
        <p className="mt-1 text-sm text-muted">
          Tell me what you spent or got paid, or send photos of bills, receipts and transfers. I'll
          sort out which are shared and which are just yours, and draft each one for you to check.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {SUGGESTIONS.map((s) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => onPick(s)}
              className="w-full rounded-xl bg-surface px-3.5 py-2.5 text-left text-sm ring-1 ring-line hover:bg-brand-soft hover:ring-brand/30"
            >
              {s}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Your question: with the photos while it's on its way, then a note of how many you sent. */
function UserBubble({
  text,
  previews = [],
  sent = 0,
}: {
  text: string
  previews?: string[]
  sent?: number
}) {
  return (
    <div className="ml-8 flex flex-col items-end gap-1.5">
      {previews.length > 0 && (
        <div className={cx("grid gap-1.5", previews.length === 1 ? "grid-cols-1" : "grid-cols-3")}>
          {previews.map((url, i) => (
            <img
              key={url}
              src={url}
              alt={`Photo ${i + 1} you sent`}
              className={cx(
                "rounded-xl object-cover ring-1 ring-line",
                previews.length === 1 ? "max-h-40" : "size-20",
              )}
            />
          ))}
        </div>
      )}
      {sent > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-ink">
          <ImageIcon className="size-3.5" aria-hidden />
          {sent === 1 ? "Photo" : `${sent} photos`}
        </span>
      )}
      {text && (
        <p className="rounded-2xl rounded-br-md bg-brand-soft px-3.5 py-2 text-sm break-words whitespace-pre-wrap">
          {text}
        </p>
      )}
    </div>
  )
}

/**
 * The photo a draft came from, to keep with the expense: the one it names, or the only one sent.
 * Photos live in this tab only, so after a reload a draft goes in without one.
 */
function draftPhoto(draft: Draft, photos: File[]): File | null {
  if (draft.photo) return photos[draft.photo - 1] ?? null
  return photos.length === 1 ? photos[0]! : null
}

function AnswerBubble({ message, photos }: { message: ChatMessage; photos: File[] }) {
  return (
    <div className="mr-8 flex flex-col gap-2">
      <p className="rounded-2xl rounded-bl-md bg-surface px-3.5 py-2.5 text-sm break-words whitespace-pre-wrap ring-1 ring-line">
        {message.text}
      </p>
      {message.drafts?.map((draft, i) => (
        <DraftCard
          key={i}
          draft={draft}
          state={message.draftState?.[i] ?? "new"}
          message={message}
          index={i}
          photo={draftPhoto(draft, photos)}
        />
      ))}
    </div>
  )
}

const day = (iso: string) =>
  new Date(`${iso}T00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

/** A drafted group expense or My money entry: check it, then Add (or Dismiss, and Undo). */
function DraftCard({
  draft,
  state,
  message,
  index,
  photo,
}: {
  draft: Draft
  state: DraftState
  message: ChatMessage
  index: number
  photo: File | null
}) {
  const user = useUser()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const entry = isEntryDraft(draft)
  let card: {
    heading: string
    title: string | null
    amount: string
    rows: [string, string][]
    add: string
    open: { to: string; label: string }
  }
  if (isEntryDraft(draft)) {
    const kind = draft.kind === "in" ? "Money in" : "Money out"
    const rows: [string, string][] = [
      ["Category", CATEGORY_LABELS[draft.kind][draft.category] ?? draft.category],
      ["Date", day(draft.occurredOn)],
    ]
    if (draft.photo) rows.push(["From", `Photo ${draft.photo}`])
    card = {
      heading: `Draft for My money: ${kind.toLowerCase()}`,
      title: draft.note,
      amount: `${draft.kind === "in" ? "+" : "−"}${formatVnd(draft.amount)}`,
      rows,
      add: `Add to My money`,
      open: { to: "/money", label: "Open My money" },
    }
  } else {
    const name = (uid: string) => (uid === user.uid ? "You" : (draft.names[uid] ?? "Someone"))
    const split =
      draft.split === "equal"
        ? `Equally: ${[...draft.participants]
            .sort((a, b) => Number(b === user.uid) - Number(a === user.uid))
            .map(name)
            .join(", ")}`
        : draft.split === "shares"
          ? `By shares: ${draft.participants.map((p, i) => `${name(p)} ${(draft.weights?.[i] ?? 2) / 2}`).join(", ")}`
          : `By amounts: ${draft.participants.map((p, i) => `${name(p)} ${formatVnd(draft.weights?.[i] ?? 0)}`).join(", ")}`
    const rows: [string, string][] = [
      ["Paid by", name(draft.paidBy)],
      ["Split", split],
      ["Date", day(draft.spentOn)],
    ]
    if (draft.reference) rows.push(["Reference", draft.reference])
    if (draft.photo || photo) {
      const which = draft.photo ? `Photo ${draft.photo}` : "Your photo"
      rows.push(["From", photo && state === "new" ? `${which}, kept with the expense` : which])
    }
    card = {
      heading: `Draft expense in ${draft.groupName}`,
      title: draft.description,
      amount: formatVnd(draft.amount),
      rows,
      add: "Add expense",
      open: { to: `/g/${draft.groupId}`, label: `Open ${draft.groupName}` },
    }
  }

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (e) {
      setError(
        e instanceof PhotoError
          ? e.message
          : (e as { code?: string }).code === "permission-denied" && !entry
            ? "Couldn't add it: check you're still in the group."
            : "Couldn't save that. Try again.",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={cx(
        "rounded-2xl bg-surface p-3.5 ring-1",
        state === "added" ? "ring-owed/40" : "ring-marigold",
        state === "dismissed" && "opacity-60",
      )}
    >
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
        {entry ? (
          <Wallet className="size-3.5" aria-hidden />
        ) : (
          <Receipt className="size-3.5" aria-hidden />
        )}
        {card.heading}
      </p>
      {card.title && <p className="mt-1.5 font-semibold break-words">{card.title}</p>}
      <p
        className={cx(
          "text-xl font-extrabold tabular-nums",
          !card.title && "mt-1.5",
          entry && (draft.kind === "in" ? "text-money-in" : "text-money-out"),
        )}
      >
        {card.amount}
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {card.rows.map(([label, value]) => (
          <React.Fragment key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="break-words">{value}</dd>
          </React.Fragment>
        ))}
      </dl>

      {error && (
        <p role="alert" className="mt-2 text-xs text-owe">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {state === "new" && (
          <>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void act(() => addDraft(user.uid, message, index, photo))}
            >
              {busy ? "Adding…" : card.add}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void act(() => setDraftState(user.uid, message, index, "dismissed"))}
            >
              Dismiss
            </Button>
          </>
        )}
        {state === "added" && (
          <>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-owed">
              <Check className="size-4" aria-hidden />
              Added
            </span>
            <Link to={card.open.to} className="text-xs font-semibold text-brand hover:underline">
              {card.open.label}
            </Link>
          </>
        )}
        {state === "dismissed" && (
          <>
            <span className="text-xs text-muted">Dismissed</span>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void act(() => setDraftState(user.uid, message, index, "new"))}
            >
              Undo
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
