import {
  ArrowRight,
  BellRing,
  CalendarHeart,
  History,
  QrCode,
  Receipt,
  ShieldCheck,
  Sparkles,
  Wallet,
  Images,
} from "lucide-react"
import type * as React from "react"
import { Link } from "react-router"

import { StoolCircle, StoolMark } from "@/components/stool"
import { cx } from "@/components/ui"

/** The bill in the hero. It's a Vietnamese bill, so it reads in Vietnamese. */
const BILL = {
  shop: "Bún chả Cô Ba",
  date: "27/12/2026 19:42",
  lines: [
    { name: "Bún chả x4", amount: "240.000" },
    { name: "Nem cua bể x2", amount: "120.000" },
    { name: "Bia Hà Nội x6", amount: "120.000" },
  ],
  total: "480.000",
}

const FRIENDS = [
  { name: "Lan", tone: "bg-stool text-white" },
  { name: "Minh", tone: "bg-brand-dark text-white" },
  { name: "Huy", tone: "bg-marigold text-ink" },
  { name: "Thảo", tone: "bg-canvas text-ink" },
]

const STEPS = [
  {
    title: "Snap the bill",
    body: "Send the assistant a photo of the bill, or just type what it was. It drafts the expense with the total and the date, and you tap Add.",
  },
  {
    title: "Split it your way",
    body: "Equally, by exact amounts or by shares. Everyone in the group sees their balance change straight away.",
  },
  {
    title: "Settle by bank transfer",
    body: "Tap Pay for a VietQR code with the amount and a payment code. When the money lands, the debt is marked paid.",
  },
]

const FEATURES: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  body: string
}[] = [
  {
    icon: CalendarHeart,
    title: "Plans and RSVPs",
    body: "Set the time and place, and see who's going, who's a maybe and who can't make it.",
  },
  {
    icon: QrCode,
    title: "Pay with a QR code",
    body: "Money goes straight from friend to friend by bank transfer. The app never holds it.",
  },
  {
    icon: BellRing,
    title: "Gentle reminders",
    body: "Nudge someone who owes you, or let a weekly email do it for you.",
  },
  {
    icon: History,
    title: "Every change kept",
    body: "Edits and deletions stay in the history, and a deleted expense can be brought back.",
  },
  {
    icon: Wallet,
    title: "My money",
    body: "A private page for your own pay and spending, with your share of every group added in.",
  },
  {
    icon: Images,
    title: "Receipts kept",
    body: "Up to four photos on each expense, so nobody wonders where a number came from.",
  },
]

const primary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
const outline =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold ring-1 ring-ink/25 transition-colors hover:bg-ink/10"

/** The front door for visitors: what TogetherWeGo is, led by the AI assistant. */
export function LandingPage() {
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to the content
      </a>

      {/* ---------- Hero: the bill arrives at the table ---------- */}
      <div className="bg-marigold text-ink">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <p className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
            <StoolMark className="h-5 w-auto text-stool" />
            {/* On the narrowest phones the name doesn't fit beside both buttons: just the mark. */}
            <span className="max-[409px]:sr-only">TogetherWeGo</span>
          </p>
          <nav className="flex shrink-0 items-center gap-1 sm:gap-2" aria-label="Account">
            <Link
              to="/sign-in"
              className="inline-flex h-10 items-center rounded-lg px-3 text-sm font-semibold whitespace-nowrap hover:bg-ink/10"
            >
              Sign in
            </Link>
            <Link to="/sign-in?mode=sign-up" className={cx(primary, "h-10 px-4 whitespace-nowrap")}>
              Get started
            </Link>
          </nav>
        </header>

        <section
          id="main"
          className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-8 lg:pt-12"
          aria-labelledby="landing-title"
        >
          <div className="flex flex-col gap-6 pb-4 lg:pb-24">
            <span className="flex w-fit items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-canvas">
              <StoolMark className="h-3 w-auto text-marigold" />
              New: an AI assistant, in early access
            </span>
            <h1
              id="landing-title"
              className="max-w-[13ch] text-5xl leading-[0.98] font-extrabold tracking-tight text-balance sm:text-6xl xl:text-7xl"
            >
              Snap the bill. Everyone knows their share.
            </h1>
            <p className="max-w-[46ch] text-lg text-ink/80">
              TogetherWeGo is for nights out with friends: send the bill to the assistant, check the
              expense it drafts, and the app works out who owes whom. Settle up by bank transfer.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/sign-in?mode=sign-up" className={primary}>
                Start a group
              </Link>
              <Link to="/sign-in" className={outline}>
                I have an account
              </Link>
            </div>
            <p className="text-sm text-ink/70">Free to use, on any phone or computer.</p>
          </div>

          <BillDemo />
        </section>
      </div>

      <main>
        {/* ---------- From the table to settled: a real sequence, so it's numbered ---------- */}
        <section
          className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28"
          aria-labelledby="steps-title"
        >
          <h2
            id="steps-title"
            className="max-w-[20ch] text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
          >
            From the table to settled in three steps
          </h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex flex-col gap-3 border-t-4 border-stool pt-5">
                <span className="text-5xl leading-none font-extrabold text-stool tabular-nums">
                  {i + 1}
                </span>
                <h3 className="text-xl font-bold tracking-tight">{step.title}</h3>
                <p className="text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ---------- The assistant ---------- */}
        <section className="bg-marigold-soft/50" aria-labelledby="ask-title">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-2">
            <div className="flex flex-col gap-5">
              <h2
                id="ask-title"
                className="max-w-[18ch] text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
              >
                Ask, and it looks it up
              </h2>
              <p className="max-w-[48ch] text-lg text-muted">
                The assistant knows your groups and your My money page. Ask who owes what, what you
                spent on food this month, or how to get paid by bank transfer. Tell it about a bill,
                or send a transfer screenshot, and it drafts the expense for you to add.
              </p>
            </div>
            <ChatDemo />
          </div>
        </section>

        {/* ---------- The rest of a night out ---------- */}
        <section
          className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28"
          aria-labelledby="more-title"
        >
          <h2
            id="more-title"
            className="max-w-[22ch] text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
          >
            Everything else a night out needs
          </h2>
          <dl className="mt-12 grid gap-x-12 sm:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex gap-4 border-t border-line py-6">
                <Icon className="size-6 shrink-0 text-stool" aria-hidden />
                <div className="flex flex-col gap-1">
                  <dt className="font-bold">{title}</dt>
                  <dd className="text-muted">{body}</dd>
                </div>
              </div>
            ))}
          </dl>
        </section>

        {/* ---------- What happens to the photo ---------- */}
        <section
          className="mx-auto max-w-6xl px-5 pb-20 sm:px-8 sm:pb-28"
          aria-labelledby="privacy-title"
        >
          <div className="flex flex-col gap-6 rounded-3xl border-2 border-dashed border-line p-6 sm:flex-row sm:p-10">
            <ShieldCheck className="size-10 shrink-0 text-owed" aria-hidden />
            <div className="flex flex-col gap-3">
              <h2 id="privacy-title" className="text-2xl font-bold tracking-tight">
                What the assistant sees
              </h2>
              <ul className="flex max-w-[70ch] list-disc flex-col gap-2 pl-5 text-muted">
                <li>
                  Only the groups you're in and your own My money. Your messages and photos go to
                  OpenAI to be answered, and OpenAI doesn't keep them.
                </li>
                <li>
                  Your chat is saved in your account so it's there on every device. Only you can see
                  it, and you can clear it any time.
                </li>
                <li>It only drafts. Nothing becomes an expense until you tap Add.</li>
                <li>TogetherWeGo never touches your money: every payment goes bank to bank.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* ---------- Last call ---------- */}
        <section className="bg-marigold text-ink" aria-labelledby="cta-title">
          <div className="mx-auto grid max-w-6xl items-end gap-10 px-5 pt-16 sm:px-8 lg:grid-cols-2">
            <div className="flex flex-col gap-6 lg:pb-16">
              <h2
                id="cta-title"
                className="max-w-[14ch] text-4xl leading-[1.02] font-extrabold tracking-tight text-balance sm:text-5xl"
              >
                Pull up a stool. We'll keep the tab.
              </h2>
              <Link to="/sign-in?mode=sign-up" className={cx(primary, "w-fit")}>
                Start a group
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            <StoolCircle animated className="h-auto w-full max-w-md justify-self-end" />
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="flex items-center gap-2 font-extrabold tracking-tight text-ink">
          <StoolMark className="h-4 w-auto text-stool" />
          TogetherWeGo
        </p>
        <p>Made for sidewalk dinners, trips and everything in between.</p>
      </footer>
    </div>
  )
}

/**
 * The page's one orchestrated moment: a paper bill on the table, a line passes over it as the
 * assistant reads it, and the split appears beside it. Still for people who prefer less motion.
 */
function BillDemo() {
  return (
    <figure
      className="relative mx-auto grid w-full max-w-lg grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] items-end gap-4 pb-10 sm:gap-6"
      aria-label="A bill for 480.000 ₫ from Bún chả Cô Ba, drafted by the assistant and split four ways: 120.000 ₫ each for Lan, Minh, Huy and Thảo."
    >
      <div
        className="relative -rotate-3 drop-shadow-[0_18px_24px_rgba(142,34,25,0.25)]"
        aria-hidden
      >
        <div className="landing-receipt relative overflow-hidden bg-[#fffdf6] px-4 pt-5 pb-7 font-medium text-[#3a2a22]">
          <p className="text-center text-sm font-extrabold tracking-tight">{BILL.shop}</p>
          <p className="mt-0.5 text-center text-[11px] text-[#7a6255]">{BILL.date}</p>
          <div className="my-3 border-t border-dashed border-[#cdbba0]" />
          <ul className="flex flex-col gap-1.5 text-xs">
            {BILL.lines.map((line) => (
              <li key={line.name} className="flex justify-between gap-2">
                <span>{line.name}</span>
                <span className="tabular-nums">{line.amount}</span>
              </li>
            ))}
          </ul>
          <div className="my-3 border-t border-dashed border-[#cdbba0]" />
          <p className="flex justify-between text-sm font-extrabold">
            <span>Tổng</span>
            <span className="tabular-nums">{BILL.total}đ</span>
          </p>
          <p className="mt-3 text-center text-[10px] text-[#7a6255]">Cảm ơn quý khách!</p>
          <span className="landing-scan pointer-events-none absolute inset-x-0 top-0 h-10" />
        </div>
      </div>

      <figcaption
        aria-hidden
        className="landing-split flex flex-col gap-2 rounded-2xl bg-surface p-4 shadow-[0_18px_40px_-12px_rgba(142,34,25,0.35)]"
      >
        <span className="flex items-center gap-1.5 text-xs font-semibold text-brand">
          <StoolMark className="h-3 w-auto" />
          Drafted by the assistant
        </span>
        <p className="text-sm leading-snug font-bold">{BILL.shop}</p>
        <p className="text-2xl font-extrabold tracking-tight tabular-nums">{BILL.total} ₫</p>
        <p className="text-xs text-muted">Split equally, 4 people</p>
        <ul className="mt-1 flex flex-col gap-1.5">
          {FRIENDS.map((friend, i) => (
            <li
              key={friend.name}
              className="landing-split-row flex items-center gap-2 text-xs sm:text-sm"
              style={{ "--row": i } as React.CSSProperties}
            >
              <span
                className={cx(
                  "flex size-6 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-ink/15",
                  friend.tone,
                )}
              >
                {friend.name[0]}
              </span>
              <span className="flex-1">{friend.name}</span>
              <span className="text-xs font-semibold whitespace-nowrap tabular-nums sm:text-sm">
                120.000 ₫
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}

/** A short conversation with the assistant: a question about money, then a drafted expense. */
function ChatDemo() {
  return (
    <figure
      className="mx-auto flex w-full max-w-md flex-col gap-3 rounded-3xl bg-canvas p-4 shadow-[0_18px_40px_-16px_rgba(142,34,25,0.35)] ring-1 ring-line sm:p-5"
      aria-label="A chat. Minh asks who they owe; the assistant answers that Minh owes Lan 120.000 ₫ for the Đà Lạt trip. Minh asks to add 90k for cà phê muối split with Lan; the assistant shows a draft expense to add."
    >
      <div aria-hidden className="flex flex-col gap-3 text-sm">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <span className="grid size-6 place-items-center rounded-full bg-marigold">
            <Sparkles className="size-3.5" />
          </span>
          Assistant
        </p>
        <p className="ml-10 self-end rounded-2xl rounded-br-md bg-brand-soft px-3.5 py-2">
          Who do I owe?
        </p>
        <p className="mr-10 rounded-2xl rounded-bl-md bg-surface px-3.5 py-2.5 ring-1 ring-line">
          You owe Lan 120.000 ₫ for the Đà Lạt trip. You're square in Cà phê sáng.
        </p>
        <p className="ml-10 self-end rounded-2xl rounded-br-md bg-brand-soft px-3.5 py-2">
          Add 90k for cà phê muối, split with Lan
        </p>
        <div className="mr-10 flex flex-col gap-2">
          <p className="rounded-2xl rounded-bl-md bg-surface px-3.5 py-2.5 ring-1 ring-line">
            Here it is. Check it and tap Add.
          </p>
          <div className="rounded-2xl bg-surface p-3.5 ring-1 ring-marigold">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
              <Receipt className="size-3.5" />
              Draft expense in Cà phê sáng
            </p>
            <p className="mt-1 font-semibold">Cà phê muối</p>
            <p className="text-xl font-extrabold tabular-nums">90.000 ₫</p>
            <p className="mt-1 text-xs text-muted">Paid by you · Equally: you, Lan</p>
            <span className="mt-3 inline-flex h-8 items-center rounded-lg bg-brand px-2.5 text-xs font-semibold text-white">
              Add expense
            </span>
          </div>
        </div>
      </div>
    </figure>
  )
}
