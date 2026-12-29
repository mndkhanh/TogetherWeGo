import { useQuery } from "@tanstack/react-query"
import { type ClientFlagName, FLAGS, type FlagsResponse } from "@twg/shared"

import { api } from "@/lib/api"

export const flagKeys = { all: ["flags"] as const }

/**
 * A feature flag for the signed-in user, as evaluated by the API (`GET /v1/flags`), so no flag
 * SDK or key ships to the browser. Until it loads, or if it fails, the flag's default applies.
 */
export function useFlag(name: ClientFlagName): boolean {
  const { data } = useQuery({
    queryKey: flagKeys.all,
    queryFn: () => api<FlagsResponse>("/flags"),
    staleTime: 60_000,
    // A kill switch reaches open tabs within a few minutes.
    refetchInterval: 5 * 60_000,
  })
  return data?.flags[name] ?? FLAGS[name].default
}
