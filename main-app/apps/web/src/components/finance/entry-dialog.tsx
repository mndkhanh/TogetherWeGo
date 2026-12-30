import {
  type Currency,
  type EntryKind,
  formatAmountInput,
  parseAmount,
  PERSONAL_CATEGORIES,
  type PersonalEntryResponse,
  personalEntrySchema,
} from "@twg/shared"
import * as React from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ApiError } from "@/lib/api"
import { today } from "@/lib/expenses"
import { useSaveEntry } from "@/lib/finance"
import { type FieldErrors, formErrorMessage, toFieldErrors, validate } from "@/lib/form-errors"

interface FormState {
  kind: EntryKind
  amountText: string
  category: string
  note: string
  occurredOn: string
}

function initialState(entry?: PersonalEntryResponse, kind: EntryKind = "expense"): FormState {
  return {
    kind: entry?.kind ?? kind,
    amountText: entry ? formatAmountInput(entry.amount, entry.currency) : "",
    category: entry?.category ?? (kind === "income" ? "salary" : "food"),
    note: entry?.note ?? "",
    occurredOn: entry?.occurredOn ?? today(),
  }
}

/** Add or edit one private entry: money in or money out. Only its owner ever sees it. */
export function EntryDialog({
  open,
  onOpenChange,
  currency,
  entry,
  kind,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** New entries use the currency on screen; edits keep their own. */
  currency: Currency
  entry?: PersonalEntryResponse
  kind?: EntryKind
}) {
  const { t } = useTranslation()
  const [state, setState] = React.useState(() => initialState(entry, kind))
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({})
  const [formError, setFormError] = React.useState<string | null>(null)
  const save = useSaveEntry()
  const entryCurrency = entry?.currency ?? currency

  React.useEffect(() => {
    if (open) {
      setState(initialState(entry, kind))
      setFieldErrors({})
      setFormError(null)
    }
    // Reset only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setFieldErrors(({ [key === "amountText" ? "amount" : key]: _cleared, ...rest }) => rest)
    setState((s) => ({ ...s, [key]: value }))
  }

  function setKind(next: EntryKind) {
    setState((s) => ({
      ...s,
      kind: next,
      // Keep the category when it exists for both kinds ("other").
      category: (PERSONAL_CATEGORIES[next] as readonly string[]).includes(s.category)
        ? s.category
        : PERSONAL_CATEGORIES[next][0],
    }))
  }

  const amount = parseAmount(state.amountText, entryCurrency)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const { data, errors } = validate(personalEntrySchema, {
      kind: state.kind,
      amount: amount ?? 0,
      currency: entryCurrency,
      category: state.category,
      note: state.note.trim() === "" ? null : state.note,
      occurredOn: state.occurredOn,
    })
    const merged: FieldErrors = { ...errors }
    if (amount === null) {
      merged.amount =
        entryCurrency === "VND" ? t("expenseForm.amountVnd") : t("expenseForm.amountUsd")
    }
    setFieldErrors(merged)
    if (!data || amount === null) return
    try {
      await save.mutateAsync({ id: entry?.id, input: data })
      toast.success(entry ? t("finance.entry.updated") : t("finance.entry.added"))
      onOpenChange(false)
    } catch (error) {
      if (error instanceof ApiError) setFieldErrors(toFieldErrors(error.issues))
      setFormError(formErrorMessage(error))
    }
  }

  const categories = PERSONAL_CATEGORIES[state.kind]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>
              {entry ? t("finance.entry.editTitle") : t("finance.entry.addTitle")}
            </DialogTitle>
            <DialogDescription>{t("finance.entry.private")}</DialogDescription>
          </DialogHeader>

          {formError && (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          <FieldGroup>
            <ToggleGroup
              variant="outline"
              value={[state.kind]}
              onValueChange={(value: string[]) => value[0] && setKind(value[0] as EntryKind)}
              className="w-full"
              aria-label={t("finance.entry.kind")}
            >
              <ToggleGroupItem value="expense" className="flex-1">
                {t("finance.out")}
              </ToggleGroupItem>
              <ToggleGroupItem value="income" className="flex-1">
                {t("finance.in")}
              </ToggleGroupItem>
            </ToggleGroup>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!fieldErrors.amount || undefined}>
                <FieldLabel htmlFor="entry-amount">{t("expenseForm.amount")}</FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    id="entry-amount"
                    inputMode="decimal"
                    value={state.amountText}
                    onChange={(e) => set("amountText", e.target.value)}
                    onBlur={() =>
                      amount !== null && set("amountText", formatAmountInput(amount, entryCurrency))
                    }
                    placeholder={entryCurrency === "VND" ? "150.000" : "12.50"}
                    aria-invalid={!!fieldErrors.amount || undefined}
                    className="tabular-nums"
                    autoFocus
                  />
                  <InputGroupAddon align="inline-end">
                    {entryCurrency === "VND" ? "₫" : "$"}
                  </InputGroupAddon>
                </InputGroup>
                <FieldError>{fieldErrors.amount}</FieldError>
              </Field>

              <Field data-invalid={!!fieldErrors.occurredOn || undefined}>
                <FieldLabel htmlFor="entry-date">{t("expenseForm.date")}</FieldLabel>
                <Input
                  id="entry-date"
                  type="date"
                  value={state.occurredOn}
                  onChange={(e) => set("occurredOn", e.target.value)}
                  aria-invalid={!!fieldErrors.occurredOn || undefined}
                />
                <FieldError>{fieldErrors.occurredOn}</FieldError>
              </Field>
            </div>

            <Field data-invalid={!!fieldErrors.category || undefined}>
              <FieldLabel htmlFor="entry-category">{t("finance.entry.category")}</FieldLabel>
              <Select
                items={categories.map((c) => ({ value: c, label: t(`finance.category.${c}`) }))}
                value={state.category}
                onValueChange={(value) => value && set("category", value as string)}
              >
                <SelectTrigger id="entry-category" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {categories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {t(`finance.category.${c}`)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldError>{fieldErrors.category}</FieldError>
            </Field>

            <Field data-invalid={!!fieldErrors.note || undefined}>
              <FieldLabel htmlFor="entry-note">{t("expenseForm.note")}</FieldLabel>
              <Input
                id="entry-note"
                value={state.note}
                onChange={(e) => set("note", e.target.value)}
                placeholder={t("finance.entry.notePlaceholder")}
                aria-invalid={!!fieldErrors.note || undefined}
              />
              <FieldError>{fieldErrors.note}</FieldError>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Spinner data-icon="inline-start" />}
              {entry ? t("common.saveChanges") : t("finance.entry.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
