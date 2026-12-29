import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type {
  Currency,
  FinanceOverviewResponse,
  PersonalEntryInput,
  PersonalEntryResponse,
} from "@twg/shared"

import { api } from "@/lib/api"

export const financeKeys = {
  all: ["finance"] as const,
  overview: (month: string, currency: Currency | null) =>
    ["finance", month, currency ?? "default"] as const,
}

/** One month of the signed-in person's money. Private: the API scopes it to them. */
export function useFinance(month: string, currency: Currency | null) {
  const params = new URLSearchParams({ month })
  if (currency) params.set("currency", currency)
  return useQuery({
    queryKey: financeKeys.overview(month, currency),
    queryFn: () => api<FinanceOverviewResponse>(`/me/finance?${params.toString()}`),
    // Paging through months keeps the last one on screen instead of flashing a skeleton.
    placeholderData: keepPreviousData,
  })
}

function useFinanceMutation<TArgs>(mutationFn: (args: TArgs) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: financeKeys.all }),
  })
}

export function useSaveEntry() {
  return useFinanceMutation(({ id, input }: { id?: string; input: PersonalEntryInput }) =>
    api<PersonalEntryResponse>(id ? `/me/finance/entries/${id}` : "/me/finance/entries", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(input),
    })
  )
}

export function useDeleteEntry() {
  return useFinanceMutation((id: string) =>
    api<void>(`/me/finance/entries/${id}`, { method: "DELETE" })
  )
}

/** "2026-12" shifted by whole months. */
export function addMonths(month: string, delta: number): string {
  const [year = 0, mon = 1] = month.split("-").map(Number)
  const date = new Date(Date.UTC(year, mon - 1 + delta, 1))
  return date.toISOString().slice(0, 7)
}

/** "2026-12" → "December 2026" / "Tháng 12 2026", in the app's language. */
export function monthLabel(
  month: string,
  locale: string,
  style: "long" | "short" = "long"
): string {
  const [year = 0, mon = 1] = month.split("-").map(Number)
  return new Intl.DateTimeFormat(locale, {
    month: style,
    year: style === "long" ? "numeric" : undefined,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, mon - 1, 1)))
}
