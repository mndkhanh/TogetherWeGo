import {
  Bell,
  BellRing,
  CircleCheck,
  Pencil,
  Receipt,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  type LucideIcon,
} from "lucide-react"
import * as React from "react"
import { useNavigate } from "react-router"

import { cx } from "@/components/ui"
import { useUser } from "@/lib/auth"
import { markAllRead, markRead, useNotifications, type Notification } from "@/lib/notifications"
import { timeAgo } from "@/shared/reminders"

const ICONS: Record<Notification["kind"], { icon: LucideIcon; tone: string }> = {
  "expense-added": { icon: Receipt, tone: "bg-brand-soft text-brand" },
  "expense-changed": { icon: Pencil, tone: "bg-brand-soft text-brand" },
  "expense-deleted": { icon: Trash2, tone: "bg-canvas text-muted" },
  "expense-restored": { icon: RotateCcw, tone: "bg-brand-soft text-brand" },
  reminder: { icon: BellRing, tone: "bg-owe/10 text-owe" },
  paid: { icon: CircleCheck, tone: "bg-owed/10 text-owed" },
  "payment-removed": { icon: Undo2, tone: "bg-canvas text-muted" },
  insight: { icon: Sparkles, tone: "bg-marigold-soft text-ink" },
}

/**
 * The bell: what friends did that concerns you, newest first, with a count of the unread ones.
 * Opening one takes you to it and marks it read. An icon in the phone bar; a row in the sidebar
 * (`variant="row"`, just the icon when the sidebar is compact), whose list opens beside it.
 */
export function NotificationBell({
  variant = "icon",
  compact = false,
}: {
  variant?: "icon" | "row"
  compact?: boolean
}) {
  const user = useUser()
  const navigate = useNavigate()
  const notifications = useNotifications(user.uid)
  const [open, setOpen] = React.useState(false)
  const box = React.useRef<HTMLDivElement>(null)
  const list = notifications.data ?? []
  const unread = list.filter((n) => !n.read)

  // Close on a click outside or Escape.
  React.useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("mousedown", onClick)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onClick)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const go = (n: Notification) => {
    setOpen(false)
    if (!n.read) void markRead(user.uid, n.id).catch(() => undefined)
    void navigate(n.kind === "insight" ? "/money" : `/g/${n.groupId}?tab=${n.tab}`)
  }

  const row = variant === "row"
  const count = unread.length > 9 ? "9+" : String(unread.length)
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={unread.length ? `Notifications, ${unread.length} unread` : "Notifications"}
        title={row && !compact ? undefined : "Notifications"}
        className={cx(
          "relative flex items-center text-muted transition-colors hover:bg-brand-soft hover:text-ink",
          row
            ? cx(
                "h-10 w-full gap-3 rounded-lg text-sm font-semibold",
                compact ? "justify-center" : "px-3",
              )
            : "size-9 justify-center rounded-full",
          open && "bg-brand-soft text-ink",
        )}
      >
        <Bell className="size-[1.15rem] shrink-0" aria-hidden />
        {row && !compact && <span className="flex-1 text-left">Notifications</span>}
        {unread.length > 0 &&
          (row && !compact ? (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[0.7rem] leading-none font-bold text-white">
              {count}
            </span>
          ) : (
            <span
              className={cx(
                "absolute flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand px-1 text-[0.65rem] leading-none font-bold text-white ring-2 ring-surface",
                row ? "top-0.5 right-2" : "-top-0.5 -right-0.5",
              )}
            >
              {count}
            </span>
          ))}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={cx(
            "z-40 flex flex-col overflow-hidden rounded-2xl bg-surface shadow-lg ring-1 ring-line",
            row
              ? "absolute top-0 left-full ml-3 max-h-[min(32rem,calc(100dvh-12rem))] w-96"
              : "fixed top-14 right-2 left-2 max-h-[min(32rem,calc(100dvh-5rem))] sm:absolute sm:top-11 sm:right-0 sm:left-auto sm:w-96",
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="text-sm font-bold">Notifications</h2>
            {unread.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void markAllRead(
                    user.uid,
                    unread.map((n) => n.id),
                  ).catch(() => undefined)
                }
                className="text-xs font-semibold text-brand hover:underline"
              >
                Mark all as read
              </button>
            )}
          </div>
          {notifications.error ? (
            <p className="p-6 text-center text-sm text-muted">Couldn't load notifications.</p>
          ) : !notifications.data ? (
            <p className="p-6 text-center text-sm text-muted">Loading…</p>
          ) : list.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted">
              Nothing yet. You'll see here when friends add expenses with you, remind you, or pay
              you.
            </p>
          ) : (
            <ul className="divide-y divide-line overflow-y-auto overscroll-contain">
              {list.map((n) => {
                const { icon: Icon, tone } = ICONS[n.kind] ?? ICONS["expense-added"]
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => go(n)}
                      className={cx(
                        "flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-canvas",
                        !n.read && "bg-brand-soft/40",
                      )}
                    >
                      <span
                        className={cx(
                          "flex size-8 shrink-0 items-center justify-center rounded-full",
                          tone,
                        )}
                      >
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1 text-sm">
                        <span className={cx("block", !n.read && "font-semibold")}>{n.title}</span>
                        <span className="block truncate text-xs text-muted">{n.body}</span>
                        {n.createdAt && (
                          <span className="block text-xs text-muted">
                            {timeAgo(n.createdAt.getTime(), Date.now())}
                          </span>
                        )}
                      </span>
                      {!n.read && (
                        <span
                          className="mt-1.5 size-2 shrink-0 rounded-full bg-brand"
                          aria-label="Unread"
                        />
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
