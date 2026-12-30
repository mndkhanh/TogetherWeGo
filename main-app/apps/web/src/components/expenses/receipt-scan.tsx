import type { Currency, ScanResult } from "@twg/shared"
import { ArrowRightIcon, ScanTextIcon, SparklesIcon, XIcon } from "lucide-react"
import * as React from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { StoolLoader } from "@/components/stools"
import { money, ReceiptError, scanReceipt, uploadReceipt } from "@/lib/expenses"
import { formErrorMessage } from "@/lib/form-errors"

type Step = "idle" | "uploading" | "reading"

const ITEMS_SHOWN = 5

/**
 * The first thing in the expense form: pick a photo of a bill or a bank transfer, and AI fills in
 * the form. The photo is uploaded as the expense's receipt first, then read.
 */
export function ReceiptScan({
  groupId,
  onUploaded,
  onScanned,
  disabled,
}: {
  groupId: string
  /** The photo is now the expense's receipt, whatever the scan finds. */
  onUploaded: (key: string, preview: string) => void
  onScanned: (result: ScanResult) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const [step, setStep] = React.useState<Step>("idle")
  // Shown in the panel, next to the button that retries it, rather than as a toast that
  // disappears under a tall dialog on a phone.
  const [error, setError] = React.useState<string | null>(null)
  const fileInput = React.useRef<HTMLInputElement>(null)

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setError(null)
    setStep("uploading")
    try {
      const key = await uploadReceipt(groupId, file)
      onUploaded(key, URL.createObjectURL(file))
      setStep("reading")
      onScanned(await scanReceipt(groupId, key))
    } catch (error) {
      setError(
        error instanceof ReceiptError
          ? error.message
          : (formErrorMessage(error) ?? t("scan.failed"))
      )
    } finally {
      setStep("idle")
    }
  }

  const busy = step !== "idle"
  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-dashed border-stool-yellow bg-stool-yellow/15 p-4 sm:flex-row sm:items-center"
      aria-busy={busy || undefined}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-stool-yellow text-stool-deep">
          {busy ? (
            <StoolLoader onYellow className="h-6" />
          ) : (
            <SparklesIcon className="size-4" aria-hidden />
          )}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm font-semibold">{t("scan.title")}</p>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {step === "uploading"
              ? t("scan.uploading")
              : step === "reading"
                ? t("scan.reading")
                : t("scan.hint")}
          </p>
          {error && !busy && (
            <p className="text-sm font-medium text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => void onPick(e)}
      />
      <Button
        type="button"
        variant="secondary"
        className="w-full sm:w-fit"
        disabled={busy || disabled}
        onClick={() => fileInput.current?.click()}
      >
        <ScanTextIcon data-icon="inline-start" />
        {busy ? t("scan.working") : t("scan.choose")}
      </Button>
    </div>
  )
}

/** What the AI saw, under the scan button, so people can check it against the form. */
export function ScanInsight({
  result,
  filled,
  currency,
  onDismiss,
}: {
  result: ScanResult
  /** Labels of the form fields the scan filled in. */
  filled: string[]
  currency: Currency
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  const [allItems, setAllItems] = React.useState(false)
  const items = allItems ? result.items : result.items.slice(0, ITEMS_SHOWN)
  const transfer = result.transfer

  return (
    <section
      aria-label={t("scan.insightLabel")}
      className="flex flex-col gap-3 rounded-xl border bg-card p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={result.kind === "other" ? "outline" : "secondary"}>
            {t(`scan.kind.${result.kind}`)}
          </Badge>
          {result.amount !== null && (
            <span className="text-sm font-semibold tabular-nums">
              {money(result.amount, currency)}
            </span>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("scan.dismiss")}
          onClick={onDismiss}
        >
          <XIcon />
        </Button>
      </div>

      <p className="text-sm text-pretty">{result.summary}</p>

      {transfer && (transfer.from || transfer.to) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{transfer.from ?? t("scan.someone")}</span>
          <ArrowRightIcon className="size-4 text-muted-foreground" aria-label={t("scan.sentTo")} />
          <span className="font-medium">{transfer.to ?? t("scan.someone")}</span>
          {transfer.bank && <span className="text-muted-foreground">· {transfer.bank}</span>}
        </div>
      )}
      {transfer?.reference && (
        <p className="text-sm text-muted-foreground">
          {t("scan.reference")}{" "}
          <span className="font-mono text-foreground">{transfer.reference}</span>
        </p>
      )}

      {items.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border text-sm">
          {items.map((item, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-3 py-1.5">
              <span className="min-w-0 truncate">{item.name}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {item.amount !== null ? money(item.amount, currency) : "—"}
              </span>
            </li>
          ))}
          {result.items.length > ITEMS_SHOWN && (
            <li>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-3 py-1.5"
                onClick={() => setAllItems((v) => !v)}
              >
                {allItems
                  ? t("scan.fewerItems")
                  : t("scan.moreItems", { count: result.items.length - ITEMS_SHOWN })}
              </Button>
            </li>
          )}
        </ul>
      )}

      {result.otherCurrency && (
        <Alert>
          <AlertDescription>
            {t("scan.otherCurrency", { currency: result.otherCurrency })}
          </AlertDescription>
        </Alert>
      )}

      <p className="text-xs text-muted-foreground">
        {filled.length > 0
          ? t("scan.filled", { fields: filled.join(", ") })
          : t("scan.nothingFilled")}
      </p>
    </section>
  )
}
