/**
 * Reminder emails, sent through Gmail with an app password (GMAIL_USER, GMAIL_APP_PASSWORD:
 * `firebase functions:secrets:set`). In the emulator nothing is sent: the email is logged.
 */
import { logger } from "firebase-functions"
import { defineSecret } from "firebase-functions/params"
import nodemailer, { type Transporter } from "nodemailer"

import { formatVnd } from "../../src/shared/money.js"

export const gmailUser = defineSecret("GMAIL_USER")
export const gmailPassword = defineSecret("GMAIL_APP_PASSWORD")

export const inEmulator = process.env.FUNCTIONS_EMULATOR === "true"

/** Functions that send mail need the secrets, except in the emulator (which has none). */
export const mailSecrets = inEmulator ? [] : [gmailUser, gmailPassword]

export const APP_URL = "https://togetherwego.web.app"

export interface Reminder {
  to: string
  debtorName: string
  creditorName: string
  groupName: string
  groupId: string
  creditorId: string
  amount: number
  /** The debtor's latest expenses in the group, newest first. */
  recent: { description: string; share: number; spentOn: string }[]
  /** The person owed has a bank account set up, so it can be paid by QR. */
  canPayByBank: boolean
  /** Sent by the daily check rather than by the person owed. */
  automatic: boolean
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const day = (iso: string) =>
  new Date(`${iso}T00:00:00+07:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  })

export function reminderEmail(r: Reminder) {
  const amount = formatVnd(r.amount)
  const link = `${APP_URL}/g/${r.groupId}?pay=${r.creditorId}`
  const subject = r.automatic
    ? `Reminder: you owe ${r.creditorName} ${amount} in ${r.groupName}`
    : `${r.creditorName} is reminding you: ${amount} in ${r.groupName}`
  const opening = r.automatic
    ? `This is a friendly reminder from TogetherWeGo: you still owe ${r.creditorName} ${amount} in ${r.groupName}.`
    : `${r.creditorName} sent you a reminder: you owe them ${amount} in ${r.groupName}.`
  const action = r.canPayByBank ? "Pay by bank transfer" : "Open the group"
  const recentText = r.recent.map(
    (e) => `- ${e.description}: your share ${formatVnd(e.share)} (${day(e.spentOn)})`,
  )
  const footer = r.automatic
    ? `${r.creditorName} turned on weekly reminders for ${r.groupName}. You get one at most once a week until it's paid.`
    : `${r.creditorName} sent this from TogetherWeGo.`
  const optOut = `Don't want reminder emails? Turn them off on your profile: ${APP_URL}/settings/profile`

  const text = [
    `Hi ${r.debtorName},`,
    "",
    opening,
    ...(recentText.length ? ["", "Your latest expenses there:", ...recentText] : []),
    "",
    `${action}: ${link}`,
    "",
    "If you've already paid, ask them to record it in the app.",
    "",
    "--",
    footer,
    optOut,
  ].join("\n")

  const html = `<!doctype html><html><body style="margin:0;background:#fbf6ec;font-family:Arial,sans-serif;color:#2b1d14">
<div style="max-width:480px;margin:0 auto;padding:24px">
<p style="margin:0 0 16px;font-weight:bold;color:#c0392b">TogetherWeGo</p>
<div style="background:#ffffff;border-radius:16px;padding:24px;border:1px solid #efe3cf">
<p style="margin:0 0 8px">Hi ${escape(r.debtorName)},</p>
<p style="margin:0 0 16px">${escape(opening)}</p>
<p style="margin:0 0 16px;font-size:28px;font-weight:bold">${escape(amount)}</p>
${
  r.recent.length
    ? `<p style="margin:0 0 6px;font-size:13px;color:#7a6a5c">Your latest expenses there</p><table style="width:100%;font-size:14px;border-collapse:collapse;margin:0 0 16px">${r.recent
        .map(
          (e) =>
            `<tr><td style="padding:4px 0">${escape(e.description)} <span style="color:#7a6a5c">· ${escape(day(e.spentOn))}</span></td><td style="padding:4px 0;text-align:right">${escape(formatVnd(e.share))}</td></tr>`,
        )
        .join("")}</table>`
    : ""
}
<a href="${link}" style="display:inline-block;background:#c0392b;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">${action}</a>
<p style="margin:16px 0 0;font-size:13px;color:#7a6a5c">Already paid? Ask ${escape(r.creditorName)} to record it in the app.</p>
</div>
<p style="font-size:12px;color:#7a6a5c;margin:16px 4px 0">${escape(footer)}<br>Don't want reminder emails? <a href="${APP_URL}/settings/profile" style="color:#7a6a5c">Turn them off on your profile</a>.</p>
</div></body></html>`

  return { subject, text, html }
}

let transport: Transporter | null = null

export async function sendReminder(r: Reminder): Promise<void> {
  const { subject, text, html } = reminderEmail(r)
  if (inEmulator) {
    logger.info("Reminder email (emulator: not sent)", { subject, text })
    return
  }
  transport ??= nodemailer.createTransport({
    service: "gmail",
    // App passwords are often copied with spaces ("abcd efgh ijkl mnop").
    auth: { user: gmailUser.value().trim(), pass: gmailPassword.value().replace(/\s/g, "") },
  })
  await transport.sendMail({
    from: { name: "TogetherWeGo", address: gmailUser.value().trim() },
    to: r.to,
    subject,
    text,
    html,
  })
}
