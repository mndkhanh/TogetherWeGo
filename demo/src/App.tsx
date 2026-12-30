import {
  ChevronsUpDown,
  History,
  House,
  Landmark,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react"
import * as React from "react"
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from "react-router"

import { NotificationBell } from "@/components/notification-bell"
import { StoolMark } from "@/components/stool"
import { Avatar, cx, Loading } from "@/components/ui"
import { useIsAdmin } from "@/lib/admin"
import { useAiAccess } from "@/lib/assistant"
import { AuthProvider, signOut, useAuth, useUser } from "@/lib/auth"
import { useMe } from "@/lib/me"
import { useSepayPrompt } from "@/pages/sepay-prompt-state"

/**
 * Every page is its own download, fetched the first time it's opened and then kept by the
 * browser (files under /assets are cached for a year; see firebase.json).
 */
const page = <K extends string>(
  load: () => Promise<Record<K, React.ComponentType<never>>>,
  name: K,
) => React.lazy(async () => ({ default: (await load())[name] as React.ComponentType }))

const AiAccessPage = page(() => import("@/pages/ai-access"), "AiAccessPage")
const ActivityPage = page(() => import("@/pages/activity"), "ActivityPage")
const GroupPage = page(() => import("@/pages/group"), "GroupPage")
const GroupsPage = page(() => import("@/pages/groups"), "GroupsPage")
const JoinPage = page(() => import("@/pages/join"), "JoinPage")
const ShortJoinPage = page(() => import("@/pages/join"), "ShortJoinPage")
const MoneyPage = page(() => import("@/pages/money"), "MoneyPage")
const PaymentSettingsPage = page(() => import("@/pages/payment-settings"), "PaymentSettingsPage")
const ProfilePage = page(() => import("@/pages/profile"), "ProfilePage")
const ProfileSetup = page(() => import("@/pages/profile"), "ProfileSetup")
const SepayGuidePage = page(() => import("@/pages/sepay-guide"), "SepayGuidePage")
const SepayPrompt = React.lazy(async () => ({
  default: (await import("@/pages/sepay-prompt")).SepayPrompt,
}))
const SignInPage = page(() => import("@/pages/sign-in"), "SignInPage")
const LandingPage = page(() => import("@/pages/landing"), "LandingPage")
const AssistantSidebar = React.lazy(async () => ({
  default: (await import("@/components/assistant")).AssistantSidebar,
}))

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/sign-in"
            element={
              <React.Suspense fallback={<Loading />}>
                <SignInPage />
              </React.Suspense>
            }
          />
          <Route element={<RequireAuth />}>
            <Route path="/" element={<GroupsPage />} />
            <Route path="/g/:groupId" element={<GroupPage />} />
            <Route path="/activity" element={<ActivityPage />} />
            <Route path="/money" element={<MoneyPage />} />
            <Route path="/j/:code" element={<ShortJoinPage />} />
            <Route path="/join/:groupId/:code" element={<JoinPage />} />
            <Route path="/settings/payments" element={<PaymentSettingsPage />} />
            <Route path="/settings/profile" element={<ProfilePage />} />
            <Route path="/settings/ai-access" element={<AiAccessPage />} />
            <Route path="/help/sepay" element={<SepayGuidePage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

/**
 * Signed-out visitors go to sign-in, and come back here afterwards. On the home page they see
 * what TogetherWeGo is first.
 */
function RequireAuth() {
  const state = useAuth()
  const location = useLocation()
  if (state.status === "loading") return <Loading />
  if (state.status === "signed-out" && location.pathname === "/") {
    return (
      <React.Suspense fallback={<Loading />}>
        <LandingPage />
      </React.Suspense>
    )
  }
  if (state.status === "signed-out") {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/sign-in?next=${next}`} replace />
  }
  return <Shell />
}

function Shell() {
  const me = useMe()
  const user = useUser()
  const aiAccess = useAiAccess(user.uid)
  const assistant = useAssistantOpen()
  const wide = useMedia(WIDE)
  const docks = useMedia(DOCKS)
  const [menuOpen, setMenuOpen] = React.useState(false)
  // Everyone sets a photo and display name before anything else; the page they were heading
  // to (an invite link, say) opens straight after.
  const settingUp = me.ready && !me.complete
  // Then, once: an encouraged (skippable) step to get paid back by bank.
  const sepay = useSepayPrompt()
  const askingSepay = me.ready && me.complete && sepay.show
  const navigating = !settingUp && !askingSepay
  const showAssistant = aiAccess && navigating
  const chatOpen = showAssistant && assistant.open
  // With the chat docked beside the page, the sidebar shrinks to icons to leave the page room.
  const compact = docks && chatOpen

  const sidebar = (inDrawer: boolean) => (
    <Sidebar
      compact={compact && !inDrawer}
      navigating={navigating}
      settingUp={settingUp}
      assistant={showAssistant ? { open: assistant.open, toggle: assistant.toggle } : null}
      bell={!inDrawer}
      onClose={inDrawer ? () => setMenuOpen(false) : undefined}
    />
  )

  return (
    <div className="min-h-dvh lg:flex">
      {wide ? (
        <aside
          aria-label="Sidebar"
          className={cx(
            "sticky top-0 z-30 h-dvh shrink-0 border-r border-line bg-surface transition-[width]",
            compact ? "w-17" : "w-60",
          )}
        >
          {sidebar(false)}
        </aside>
      ) : (
        <PhoneBar
          navigating={navigating}
          assistant={showAssistant ? { open: assistant.open, toggle: assistant.toggle } : null}
          menuOpen={menuOpen}
          onMenu={() => setMenuOpen(true)}
        />
      )}
      {!wide && menuOpen && <Drawer onClose={() => setMenuOpen(false)}>{sidebar(true)}</Drawer>}

      <main className="@container/main mx-auto max-w-3xl min-w-0 flex-1 px-4 py-6 sm:px-6 lg:max-w-5xl lg:px-8 lg:py-8 xl:max-w-6xl">
        <React.Suspense fallback={<Loading />}>
          {!me.ready ? (
            <Loading />
          ) : settingUp ? (
            <ProfileSetup />
          ) : askingSepay ? (
            <SepayPrompt onDone={sepay.done} />
          ) : (
            <Outlet />
          )}
        </React.Suspense>
      </main>

      {/* Docked beside the page on wide screens (the page narrows), sliding over it on laptops,
          and over everything on phones. */}
      {chatOpen && (
        <aside
          id="assistant"
          aria-labelledby="assistant-title"
          className="fixed inset-0 z-40 bg-canvas lg:inset-auto lg:top-0 lg:right-0 lg:h-dvh lg:w-[26rem] lg:border-l lg:border-line lg:shadow-2xl xl:sticky xl:shrink-0 xl:shadow-none"
        >
          <React.Suspense fallback={<Loading />}>
            <AssistantSidebar onClose={assistant.close} />
          </React.Suspense>
        </aside>
      )}
    </div>
  )
}

/** The sidebar shows from here up; below, a bar with a menu button opens it as a drawer. */
const WIDE = "(min-width: 1024px)"
/** The chat docks beside the page from here up; below, it slides over it. */
const DOCKS = "(min-width: 1280px)"

function useMedia(query: string): boolean {
  const [matches, setMatches] = React.useState(() => window.matchMedia(query).matches)
  React.useEffect(() => {
    const list = window.matchMedia(query)
    const onChange = () => setMatches(list.matches)
    list.addEventListener("change", onChange)
    onChange()
    return () => list.removeEventListener("change", onChange)
  }, [query])
  return matches
}

interface AssistantToggle {
  open: boolean
  toggle: () => void
}

/**
 * The app's navigation: your groups, activity, My money and getting paid, then the assistant
 * and notifications, and your account at the bottom. Compact, it's a rail of icons.
 */
function Sidebar({
  compact,
  navigating,
  settingUp,
  assistant,
  bell,
  onClose,
}: {
  compact: boolean
  navigating: boolean
  settingUp: boolean
  assistant: AssistantToggle | null
  /** The bell lives in the phone bar instead, when this is the drawer. */
  bell: boolean
  /** Set when this is the phone drawer. */
  onClose?: () => void
}) {
  return (
    <div className="flex h-full flex-col gap-1 px-3 pb-3">
      <div className={cx("flex h-14 shrink-0 items-center", compact ? "justify-center" : "px-2")}>
        <Link
          to="/"
          aria-label="TogetherWeGo, home"
          className="flex items-center gap-2 text-lg font-extrabold tracking-tight"
        >
          <StoolMark className="h-5 w-auto text-stool" />
          {!compact && <span>TogetherWeGo</span>}
        </Link>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the menu"
            className="ml-auto grid size-9 place-items-center rounded-lg text-muted hover:bg-brand-soft hover:text-ink"
          >
            <X className="size-5" aria-hidden />
          </button>
        )}
      </div>

      {navigating && (
        <nav aria-label="Main" className="mt-2 flex flex-col gap-1">
          <NavItem
            to="/"
            icon={House}
            label="Home"
            match={["/", "/g/", "/j/", "/join/"]}
            compact={compact}
          />
          <NavItem
            to="/activity"
            icon={History}
            label="Activity"
            match={["/activity"]}
            compact={compact}
          />
          <NavItem
            to="/money"
            icon={Wallet}
            label="My money"
            match={["/money"]}
            compact={compact}
          />
          <NavItem
            to="/settings/payments"
            icon={Landmark}
            label="Getting paid"
            match={["/settings/payments", "/help/"]}
            compact={compact}
          />
        </nav>
      )}

      {navigating && (assistant || bell) && (
        <div className="mt-3 flex flex-col gap-1 border-t border-line pt-3">
          {assistant && (
            <button
              type="button"
              onClick={() => {
                assistant.toggle()
                onClose?.()
              }}
              aria-expanded={assistant.open}
              aria-controls="assistant"
              aria-label={compact ? "Assistant" : undefined}
              title={compact ? "Assistant" : undefined}
              className={cx(
                rowClass(compact),
                assistant.open
                  ? "bg-marigold text-ink"
                  : "bg-marigold-soft text-ink hover:bg-marigold",
              )}
            >
              <Sparkles className="size-[1.15rem] shrink-0" aria-hidden />
              {!compact && <span>Assistant</span>}
            </button>
          )}
          {bell && <NotificationBell variant="row" compact={compact} />}
        </div>
      )}

      <div className="mt-auto">
        <AccountMenu settingUp={settingUp} compact={compact} />
      </div>
    </div>
  )
}

const rowClass = (compact: boolean) =>
  cx(
    "flex h-10 w-full items-center gap-3 rounded-lg text-sm font-semibold transition-colors",
    compact ? "justify-center" : "px-3",
  )

/** Phones and tablets: the menu button, the name, and the two things you reach for most. */
function PhoneBar({
  navigating,
  assistant,
  menuOpen,
  onMenu,
}: {
  navigating: boolean
  assistant: AssistantToggle | null
  menuOpen: boolean
  onMenu: () => void
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
      <div className="flex h-14 items-center gap-2 px-2 sm:px-4">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Menu"
          aria-expanded={menuOpen}
          aria-controls="drawer"
          className="grid size-10 place-items-center rounded-lg text-ink hover:bg-brand-soft"
        >
          <Menu className="size-5" aria-hidden />
        </button>
        <Link to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
          <StoolMark className="h-5 w-auto text-stool" />
          <span>TogetherWeGo</span>
        </Link>
        <div className="ml-auto flex items-center gap-1">
          {assistant && (
            <button
              type="button"
              onClick={assistant.toggle}
              aria-expanded={assistant.open}
              aria-controls="assistant"
              aria-label="Assistant"
              title="Assistant"
              className="grid size-9 place-items-center rounded-full bg-marigold-soft text-ink hover:bg-marigold"
            >
              <Sparkles className="size-[1.1rem]" aria-hidden />
            </button>
          )}
          {navigating && <NotificationBell />}
        </div>
      </div>
    </header>
  )
}

/** The sidebar on phones: slides in from the left over a dimmed page. */
function Drawer({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const { pathname } = useLocation()
  const panel = React.useRef<HTMLDivElement>(null)
  const first = React.useRef(pathname)
  // Going anywhere closes it.
  React.useEffect(() => {
    if (pathname !== first.current) onClose()
  }, [pathname, onClose])
  React.useEffect(() => {
    panel.current?.querySelector<HTMLElement>("a, button")?.focus()
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    document.addEventListener("keydown", onKey)
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close the menu"
        tabIndex={-1}
        onClick={onClose}
        className="drawer-fade absolute inset-0 bg-ink/40"
      />
      <div
        id="drawer"
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className="drawer-slide absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-2xl"
      >
        {children}
      </div>
    </div>
  )
}

const OPEN_KEY = "twg:assistant-open"
const isWide = () => window.matchMedia(WIDE).matches

/**
 * Whether the assistant is open. On wide screens it stays as you left it, across pages and
 * visits. On phones it covers the page, so it closes when you go somewhere (a link in the chat,
 * say), and Escape closes it.
 */
function useAssistantOpen() {
  const { pathname } = useLocation()
  const [open, setOpen] = React.useState(() => isWide() && localStorage.getItem(OPEN_KEY) === "1")
  const set = React.useCallback((next: boolean) => {
    setOpen(next)
    if (isWide()) localStorage.setItem(OPEN_KEY, next ? "1" : "0")
  }, [])
  React.useEffect(() => {
    if (!isWide()) setOpen(false)
  }, [pathname])
  React.useEffect(() => {
    if (!open || isWide()) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("keydown", onKey)
    // The page behind doesn't scroll while the chat covers it.
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
  }, [open])
  return {
    open,
    toggle: () => set(!open),
    close: () => set(false),
  }
}

/**
 * You, at the bottom of the sidebar: opens a small menu with your profile and signing out.
 * While you're setting up your profile, only signing out.
 */
function AccountMenu({ settingUp, compact }: { settingUp: boolean; compact: boolean }) {
  const me = useMe()
  const user = useUser()
  const { pathname } = useLocation()
  const [open, setOpen] = React.useState(false)
  const box = React.useRef<HTMLDivElement>(null)
  const button = React.useRef<HTMLButtonElement>(null)

  // Closes on navigation, a click outside, or Escape (focus goes back to the button).
  React.useEffect(() => setOpen(false), [pathname])
  React.useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.stopPropagation()
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener("mousedown", onClick)
    document.addEventListener("keydown", onKey, true)
    return () => {
      document.removeEventListener("mousedown", onClick)
      document.removeEventListener("keydown", onKey, true)
    }
  }, [open])

  const item =
    "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink hover:bg-brand-soft focus-visible:bg-brand-soft focus-visible:outline-none"
  const here =
    pathname.startsWith("/settings/profile") || pathname.startsWith("/settings/ai-access")
  const admin = useIsAdmin(user.uid)

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${me.name}`}
        title={compact ? me.name : undefined}
        onClick={() => setOpen(!open)}
        className={cx(
          "flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition-colors",
          compact && "justify-center",
          open || here ? "bg-brand-soft" : "hover:bg-brand-soft",
        )}
      >
        <Avatar name={me.name} uid={user.uid} photo={me.photo} />
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{me.name}</span>
              <span className="block truncate text-xs text-muted">{me.altName ?? user.email}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden />
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account"
          className={cx(
            "absolute z-40 w-60 rounded-2xl bg-surface p-1.5 shadow-lg ring-1 ring-line",
            compact ? "bottom-0 left-full ml-3" : "bottom-full left-0 mb-2",
          )}
        >
          {compact && (
            <>
              <div className="px-3 py-2.5">
                <p className="truncate text-sm font-semibold">{me.name}</p>
                <p className="truncate text-xs text-muted">{me.altName ?? user.email}</p>
              </div>
              <div className="my-1 border-t border-line" />
            </>
          )}
          {!settingUp && (
            <Link
              role="menuitem"
              to="/settings/profile"
              onClick={() => setOpen(false)}
              className={item}
            >
              <UserRound className="size-4 text-muted" aria-hidden />
              Your profile
            </Link>
          )}
          {!settingUp && admin && (
            <Link
              role="menuitem"
              to="/settings/ai-access"
              onClick={() => setOpen(false)}
              className={item}
            >
              <ShieldCheck className="size-4 text-muted" aria-hidden />
              AI access
            </Link>
          )}
          <button role="menuitem" type="button" onClick={() => void signOut()} className={item}>
            <LogOut className="size-4 text-muted" aria-hidden />
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * A sidebar link, marked as the current page while you're anywhere under it (Home covers your
 * groups and joining one). Compact, only the icon shows, with its name as a tooltip.
 */
function NavItem({
  to,
  icon: Icon,
  label,
  match,
  compact,
}: {
  to: string
  icon: LucideIcon
  label: string
  match: string[]
  compact: boolean
}) {
  const { pathname } = useLocation()
  const current = match.some((m) => (m === "/" ? pathname === "/" : pathname.startsWith(m)))
  return (
    <Link
      to={to}
      aria-label={compact ? label : undefined}
      aria-current={current ? "page" : undefined}
      title={compact ? label : undefined}
      className={cx(
        rowClass(compact),
        current ? "bg-brand-soft text-ink" : "text-muted hover:bg-brand-soft hover:text-ink",
      )}
    >
      <Icon className="size-[1.15rem] shrink-0" aria-hidden />
      {!compact && <span>{label}</span>}
    </Link>
  )
}
