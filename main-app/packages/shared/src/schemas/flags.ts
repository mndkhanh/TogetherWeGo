/**
 * Feature flags. `key` is the flag's key in LaunchDarkly; `default` is what everyone gets when
 * the flag service can't answer (no SDK key, LaunchDarkly unreachable, unknown flag).
 * `client: true` flags are also sent to the web app by `GET /v1/flags`.
 */
export const FLAGS = {
  /** Kill switch: confirm settlements automatically from SePay transfers. Off: payees confirm by hand. */
  sepayAutoConfirm: { key: 'sepay-auto-confirm', default: true, client: false },
  /** Kill switch: the weekly Monday email to people who still owe money. */
  weeklyDebtReminders: { key: 'weekly-debt-reminders', default: true, client: false },
  /** Kill switch: attaching receipt photos to expenses (S3 uploads). */
  receiptUploads: { key: 'receipt-uploads', default: true, client: true },
  /** Kill switch: reading bill and transfer photos with AI (OpenAI). Also off without an API key. */
  aiScan: { key: 'ai-scan', default: true, client: true },
} as const satisfies Record<string, { key: string; default: boolean; client: boolean }>;

export type FlagName = keyof typeof FLAGS;

/** Flags the web app may read. */
export type ClientFlagName = {
  [K in FlagName]: (typeof FLAGS)[K]['client'] extends true ? K : never;
}[FlagName];

export interface FlagsResponse {
  flags: Record<ClientFlagName, boolean>;
}
