import {
  ArrowRightIcon,
  BellRingIcon,
  CalendarHeartIcon,
  HistoryIcon,
  LanguagesIcon,
  QrCodeIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
} from "lucide-react"
import type * as React from "react"
import { Link } from "react-router"
import { useTranslation } from "react-i18next"

import { LanguageSwitch } from "@/components/language-switch"
import { StoolMark, StoolScene } from "@/components/stools"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Wordmark } from "@/components/wordmark"
import { useAuth } from "@/lib/auth"

/** The bill in the hero. It's a Vietnamese bill, so it reads in Vietnamese in both languages. */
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
  { name: "Lan", tone: "bg-stool-red text-white" },
  { name: "Minh", tone: "bg-stool-deep text-white" },
  { name: "Huy", tone: "bg-stool-cream text-stool-deep" },
  { name: "Thảo", tone: "bg-white text-stool-deep" },
]

/** The front door for visitors: what TogetherWeGo is, led by the AI bill scan. */
export function LandingPage() {
  const { t } = useTranslation()
  const { state } = useAuth()
  const signedIn = state.status === "signed-in"

  return (
    <div className="min-h-svh bg-background text-foreground">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("landing.skip")}
      </a>

      {/* ---------- Hero: the bill arrives at the table ---------- */}
      <div className="bg-stool-yellow text-stool-deep">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Wordmark className="text-stool-deep" />
          <nav className="flex items-center gap-2 sm:gap-3" aria-label={t("landing.navLabel")}>
            <LanguageSwitch className="hidden sm:flex" />
            {signedIn ? (
              <Button render={<Link to="/" />} nativeButton={false}>
                {t("landing.openApp")}
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  className="text-stool-deep hover:bg-stool-deep/10"
                  render={<Link to="/login" />}
                  nativeButton={false}
                >
                  {t("auth.signIn")}
                </Button>
                <Button render={<Link to="/register" />} nativeButton={false}>
                  {t("landing.getStarted")}
                </Button>
              </>
            )}
          </nav>
        </header>

        <section
          id="main"
          className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-6 pb-0 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-8 lg:pt-12"
          aria-labelledby="landing-title"
        >
          <div className="flex flex-col gap-6 pb-4 lg:pb-24">
            <Badge className="h-6 gap-1.5 bg-stool-deep px-3 text-stool-cream">
              <StoolMark className="text-stool-yellow" />
              {t("landing.newBadge")}
            </Badge>
            <h1
              id="landing-title"
              className="max-w-[13ch] text-5xl leading-[0.98] font-extrabold tracking-tight text-balance sm:text-6xl xl:text-7xl"
            >
              {t("landing.headline")}
            </h1>
            <p className="max-w-[46ch] text-lg text-stool-deep/85">{t("landing.pitch")}</p>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                render={<Link to={signedIn ? "/" : "/register"} />}
                nativeButton={false}
              >
                {signedIn ? t("landing.openApp") : t("landing.startGroup")}
              </Button>
              {!signedIn && (
                <Button
                  size="lg"
                  variant="outline"
                  className="border-stool-deep/30 bg-transparent text-stool-deep hover:bg-stool-deep/10"
                  render={<Link to="/login" />}
                  nativeButton={false}
                >
                  {t("landing.haveAccount")}
                </Button>
              )}
            </div>
            <p className="text-sm text-stool-deep/75">{t("landing.free")}</p>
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
            {t("landing.stepsTitle")}
          </h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {(["snap", "split", "settle"] as const).map((step, i) => (
              <li key={step} className="flex flex-col gap-3 border-t-4 border-stool-red pt-5">
                <span className="text-5xl leading-none font-extrabold text-stool-red tabular-nums">
                  {i + 1}
                </span>
                <h3 className="text-xl font-bold tracking-tight">
                  {t(`landing.steps.${step}.title`)}
                </h3>
                <p className="text-muted-foreground">{t(`landing.steps.${step}.body`)}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ---------- Transfer screenshots ---------- */}
        <section className="bg-muted" aria-labelledby="transfer-title">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-2">
            <div className="flex flex-col gap-5">
              <h2
                id="transfer-title"
                className="max-w-[18ch] text-3xl font-extrabold tracking-tight text-balance sm:text-4xl"
              >
                {t("landing.transferTitle")}
              </h2>
              <p className="max-w-[48ch] text-lg text-muted-foreground">
                {t("landing.transferBody")}
              </p>
            </div>
            <TransferDemo />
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
            {t("landing.moreTitle")}
          </h2>
          <dl className="mt-12 grid gap-x-12 sm:grid-cols-2">
            <Feature icon={<CalendarHeartIcon />} name="plans" />
            <Feature icon={<QrCodeIcon />} name="qr" />
            <Feature icon={<BellRingIcon />} name="reminders" />
            <Feature icon={<HistoryIcon />} name="history" />
            <Feature icon={<LanguagesIcon />} name="languages" />
            <Feature icon={<SmartphoneIcon />} name="install" />
          </dl>
        </section>

        {/* ---------- What happens to the photo ---------- */}
        <section
          className="mx-auto max-w-6xl px-5 pb-20 sm:px-8 sm:pb-28"
          aria-labelledby="privacy-title"
        >
          <div className="flex flex-col gap-6 rounded-3xl border-2 border-dashed border-border p-6 sm:flex-row sm:p-10">
            <ShieldCheckIcon className="size-10 shrink-0 text-chart-3" aria-hidden />
            <div className="flex flex-col gap-3">
              <h2 id="privacy-title" className="text-2xl font-bold tracking-tight">
                {t("landing.privacyTitle")}
              </h2>
              <ul className="flex max-w-[70ch] list-disc flex-col gap-2 pl-5 text-muted-foreground">
                <li>{t("landing.privacy.openai")}</li>
                <li>{t("landing.privacy.review")}</li>
                <li>{t("landing.privacy.money")}</li>
              </ul>
            </div>
          </div>
        </section>

        {/* ---------- Last call ---------- */}
        <section className="bg-stool-yellow text-stool-deep" aria-labelledby="cta-title">
          <div className="mx-auto grid max-w-6xl items-end gap-10 px-5 pt-16 sm:px-8 lg:grid-cols-2">
            <div className="flex flex-col gap-6 pb-16">
              <h2
                id="cta-title"
                className="max-w-[14ch] text-4xl leading-[1.02] font-extrabold tracking-tight text-balance sm:text-5xl"
              >
                {t("landing.ctaTitle")}
              </h2>
              <Button
                size="lg"
                className="w-fit"
                render={<Link to={signedIn ? "/" : "/register"} />}
                nativeButton={false}
              >
                {signedIn ? t("landing.openApp") : t("landing.startGroup")}
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </div>
            <StoolScene className="max-w-md justify-self-end" />
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <Wordmark className="text-base text-foreground" />
        <p>{t("landing.footer")}</p>
        <LanguageSwitch className="sm:hidden" />
      </footer>
    </div>
  )
}

type FeatureName = "plans" | "qr" | "reminders" | "history" | "languages" | "install"

function Feature({ icon, name }: { icon: React.ReactNode; name: FeatureName }) {
  const { t } = useTranslation()
  return (
    <div className="flex gap-4 border-t py-6 [&_svg]:size-6 [&_svg]:shrink-0 [&_svg]:text-stool-red">
      {icon}
      <div className="flex flex-col gap-1">
        <dt className="font-bold">{t(`landing.features.${name}.title`)}</dt>
        <dd className="text-muted-foreground">{t(`landing.features.${name}.body`)}</dd>
      </div>
    </div>
  )
}

/**
 * The one orchestrated moment on the page: a paper bill on the table, a scan line passes over it,
 * and the split appears beside it. Still for people who prefer reduced motion.
 */
function BillDemo() {
  const { t } = useTranslation()
  return (
    <figure
      className="relative mx-auto grid w-full max-w-lg grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] items-end gap-4 pb-10 sm:gap-6"
      aria-label={t("landing.demoLabel")}
    >
      {/* The thermal-paper bill */}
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

      {/* The split, as the app shows it */}
      <figcaption className="landing-split flex flex-col gap-2 rounded-2xl bg-card p-4 text-card-foreground shadow-[0_18px_40px_-12px_rgba(142,34,25,0.35)]">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-primary">
          <StoolMark />
          {t("landing.demoRead")}
        </span>
        <p className="text-sm leading-snug font-bold">{BILL.shop}</p>
        <p className="text-2xl font-extrabold tracking-tight tabular-nums">{BILL.total} ₫</p>
        <p className="text-xs text-muted-foreground">{t("landing.demoSplit")}</p>
        <ul className="mt-1 flex flex-col gap-1.5">
          {FRIENDS.map((friend, i) => (
            <li
              key={friend.name}
              className="landing-split-row flex items-center gap-2 text-xs sm:text-sm"
              style={{ "--row": i } as React.CSSProperties}
            >
              <span
                className={`flex size-6 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-stool-deep/15 ${friend.tone}`}
                aria-hidden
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

/** A bank app's "transfer done" screen, and what the scan makes of it. */
function TransferDemo() {
  const { t } = useTranslation()
  return (
    <figure
      className="grid gap-4 sm:grid-cols-2 sm:items-center"
      aria-label={t("landing.transferDemoLabel")}
    >
      <div
        className="mx-auto w-full max-w-60 rotate-2 rounded-[1.75rem] border-[6px] border-[#2b1b15] bg-white p-4 text-center text-[#2b1b15] shadow-xl"
        aria-hidden
      >
        <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-[#e5f4ec] text-lg text-[#2f7a56]">
          ✓
        </div>
        <p className="text-xs font-semibold text-[#2f7a56]">Chuyển tiền thành công</p>
        <p className="mt-1 text-2xl font-extrabold tabular-nums">120.000 VND</p>
        <dl className="mt-4 flex flex-col gap-2 text-left text-[11px]">
          <div className="flex justify-between gap-2">
            <dt className="text-[#7a6255]">Người nhận</dt>
            <dd className="font-semibold">TRAN THI LAN</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[#7a6255]">Ngân hàng</dt>
            <dd className="font-semibold">Vietcombank</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-[#7a6255]">Nội dung</dt>
            <dd className="font-semibold">TWG8F2K bun cha</dd>
          </div>
        </dl>
      </div>

      <figcaption className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{t("scan.kind.transfer")}</Badge>
          <span className="text-sm font-semibold tabular-nums">120.000 ₫</span>
        </div>
        <p className="text-sm">{t("landing.transferSummary")}</p>
        <p className="flex items-center gap-2 text-sm">
          <span className="font-medium">Minh</span>
          <ArrowRightIcon className="size-4 text-muted-foreground" aria-label={t("scan.sentTo")} />
          <span className="font-medium">Lan</span>
          <span className="text-muted-foreground">Vietcombank</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {t("scan.reference")} <span className="font-medium text-foreground">TWG8F2K bun cha</span>
        </p>
      </figcaption>
    </figure>
  )
}
