# TogetherWeGo demo (React + Firebase)

A small version of TogetherWeGo that runs entirely on Firebase:

- **Hosting** serves the React app (Vite, Tailwind v4), with SPA rewrites and cache headers.
- **Auth** signs people in with email/password or Google.
- **Firestore** stores groups, members, expenses, payments, plans and RSVPs. Screens update live
  (`onSnapshot`), so everyone in a group sees changes as they happen.
- **Security rules** ([`firestore.rules`](firestore.rules)) are the whole access-control layer: only
  members see a group, you can only join with its invite code and only as yourself, amounts must be
  whole positive dong, nobody can edit an expense after the fact, and so on. They're tested in
  [`tests/rules.test.ts`](tests/rules.test.ts) against the emulator.
- **Cloud Functions** ([`functions/src/index.ts`](functions/src/index.ts)) do the few things a
  client can't be trusted with: bank accounts, starting a bank-transfer payment, SePay keys and the
  SePay webhook, reminder emails, and the AI assistant.

Deploying the functions needs the pay-as-you-go **Blaze** plan (with a free monthly allowance a demo
won't get near). Locally, everything runs in the emulators for free.

What it does: a landing page for people who aren't signed in; create a group and share its invite
link (the owner can replace the link, which stops old ones working); add expenses split equally, by
shares or by amounts, with receipt photos; ask an AI assistant about your money, or have it draft
an expense from a message or a photo (for people you turn it on for); see your balance and the fewest transfers that settle
the group; pay by bank transfer (VietQR) or record cash; remind people who owe you; plan hangouts
and RSVP; and **My money**, a private page for your own money in and out, with your share of every
group's spending added in.

Compared with [`main-app`](../main-app/README.md) it leaves out group chat, sorting out unmatched
transfers, and Vietnamese UI.

## AI assistant

People with access get **Assistant** in the left sidebar (and a ✦ button in the bar on phones). It
opens a panel on the right: docked beside the page on wide screens, sliding over it on laptops,
full screen on a phone. It can:

- answer questions about your groups, balances, expenses and My money ("Who do I owe?", "What did I
  spend on food this month?");
- draft a group expense from a message ("Add 150k for coffee, split with everyone"), or a My money
  entry ("I spent 65k on lunch", "I got paid 25m today");
- read up to 6 photos at once (bills, receipts, transfer screenshots), sort each into a group
  expense or a My money entry with a category, and draft one card per photo. Every card is saved
  only when you tap **Add expense** / **Add to My money**, as your own write, checked by the
  security rules like the forms; an expense keeps the photo it came from;
- explain how to use the app.

How it works: each question calls the `assistant` function
([`functions/src/assistant.ts`](functions/src/assistant.ts)), which asks the OpenAI Responses API
(`store: false`, so OpenAI doesn't keep the conversation). The model looks things up through tools
the function runs itself: `get_groups`, `get_expenses`, `get_my_money`, and `propose_expense` /
`propose_entry`, which check a draft (`checkDraft` / `checkEntry` in
[`src/shared/chat.ts`](src/shared/chat.ts)) but save nothing. The tools only read groups you're in
and your own My money.

**Chats** live in Firestore at `users/{uid}/chats/{chatId}` (a title from the first question) with
their `messages`, so they follow you between devices. Only you can read them. Start a **New chat**
or go back to one under **Your chats**; each chat is its own conversation, and the model sees its
last 20 messages. The function starts a chat with its first question and writes each question with
its answer once the answer is in (a failed question leaves nothing, and the app offers **Try
again**). From the app you can only mark drafts added or dismissed, and delete a chat. Photos
aren't kept: a message just notes how many were sent.

- **Who can use it:** only people with an `aiAccess/{uid}` document. The rules let you read your own
  and nobody can write one from the app. Admins turn it on and off on the **AI access** page
  (account menu, `/settings/ai-access`): type someone's email to turn it on, see everyone who has
  it with today's question count, and turn it off. The page calls the `listAiAccess` and
  `setAiAccess` functions ([`functions/src/admin.ts`](functions/src/admin.ts)), which refuse
  anyone without an `admins/{uid}` document. The person must have signed in once.

  **Admins** are added by hand: in the Firebase console, create `admins/<their uid>` with a
  `grantedAt` timestamp (the uid is under Authentication), or use the script below with `--admin`.
  The script can also grant AI access directly:

  ```bash
  pnpm ai:access --emulator someone@example.com          # local emulators
  pnpm ai:access --project <project-id> someone@example.com
  pnpm ai:access --project <project-id> --list           # who has it
  pnpm ai:access --project <project-id> --revoke someone@example.com
  pnpm ai:access --project <project-id> --admin someone@example.com   # make them an admin
  ```

  (For a real project the script uses your Application Default Credentials:
  `gcloud auth application-default login`.)

- **Limits:** 60 questions per person per day (Vietnam time), messages up to 2,000 characters, up
  to 6 photos per message, each shrunk well under 4 MB.
- **The key:** `pnpm exec firebase functions:secrets:set OPENAI_API_KEY` before deploying. For the
  emulators, put `OPENAI_API_KEY=sk-...` in `functions/.secret.local` (gitignored). Without a key
  it answers "The AI assistant isn't set up yet." In `functions/.env` (or `.env.local` for the
  emulators), `OPENAI_MODEL` changes the model (default `gpt-5.4-mini`) and `OPENAI_BASE_URL`
  points at another Responses-compatible endpoint.

## My money

**My money** (header link) is only ever visible to you: entries live in `users/{uid}/entries`, which
the rules keep to their owner. Add money in (pay, gifts…) and money out (rent, food…) by category.
For each month it shows money in, money out (yours plus your share of group expenses), what's left
over, the last six months, where the money went, and what each group owes you or you owe it. Your
entries show 15 a page.

**Budgets** (the **Budgets** button on "Where it went"): a monthly limit for all money out, for your
share in groups, or for any money-out category, kept in `users/{uid}/budgets/monthly` (only you).
Each budget shows as a bar that fills to the limit, green, then amber from 80%, then red when it's
gone over, with the same in words ("82% of 2.000.000 ₫, 360.000 ₫ left", "Over the … budget by
…"). Group expenses have no category, so they count toward "Your share in groups" and "All money
out", not toward food or travel. The assistant's `get_my_money` tool reports them too.

**The month's note** (for people with AI access): at 8:00 on the 1st (Vietnam time),
`monthlyInsights` ([`functions/src/insights.ts`](functions/src/insights.ts)) writes each of them
one or two sentences about the month that ended, such as "You spent 30% more on food than in
October, mostly group dinners in Đà Lạt trip.", and sends a bell notification. The numbers are
worked out in code (`monthFacts` in [`src/shared/insight.ts`](src/shared/insight.ts): each
category against the month before, the biggest group expenses and own spending, budgets); the
model only picks what's worth saying and words it. It shows at the top of My money until you hide
it, and is stored at `users/{uid}/insights/{YYYY-MM}` (you can read it and hide it, nothing else).
Someone who gets AI access mid-month has theirs written when they first open My money
(`monthInsight`, one of their 60 questions that day). Locally, call `runInsightsNow` to try the
1st-of-the-month run.

## Long lists

Group expenses, group payments, Activity and your My money entries show a page at a time with page
numbers below (30 a page; 15 for entries). Group expenses and payments get their page count from a
Firestore count query; Activity merges six queries, so its pages run to what's loaded plus one more
while there's more. A search over group expenses looks through the latest 300 and splits the
matches into pages. Firestore has no "skip N" for the web, so page N loads the first N pages (kept
loaded, so going back doesn't load again).

## Bank transfers and SePay

Same design as main-app:

1. **Getting paid** (header link): save the bank account people should pay you into. Only you can
   read it.
2. In a group's **Balances**, whoever owes taps **Pay by bank transfer**. A function makes a payment
   with a code like `TWG8K3F2QHN` and copies the payee's bank details into a document only the
   payer and payee can read. The payer sees a VietQR code (from `qr.sepay.vn`) that fills in the
   account, amount and code in any banking app.
3. The payee confirms it arrived (**Mark as received**), or SePay does it for them:
   - In **Getting paid**, **Set up SePay** shows a webhook URL and an API key, once.
   - In SePay (my.sepay.vn), add a webhook for that bank account with that URL, authentication
     type **API Key** with that key, and event money in ("Có tiền vào").
   - When money arrives with the code in the note, SePay calls the webhook and the payment turns
     to paid on everyone's screen.

The webhook (`/api/sepay-webhook`, a Hosting rewrite to the `sepayWebhook` function) is public, so
it trusts nothing until the API key matches someone. Only the key's SHA-256 is stored, a key can
only confirm payments owed to its owner, money for any other account is ignored, and SePay's
retries are recorded once. Moving to a different bank account turns SePay off.

**Try it locally without real money:** set up SePay in the app, start a bank transfer from a second
account, then pretend to be SePay:

```bash
pnpm sepay:simulate --key <the API key> --account <payee's account number> --amount 300000 --content "<payment code>"
```

SePay can't reach `localhost`, so a real SePay account needs the deployed app (or a tunnel to it).

## Run it locally

Needs Node 24, pnpm (`corepack enable`) and Java 21+ (for the Firestore emulator).

```bash
cd demo
pnpm install
npm install --prefix functions   # the functions are deployed on their own, so they use npm
cp .env.example .env.local       # points the app at the emulators
pnpm emulators                   # builds the functions; Auth :9099, Firestore :8085, Functions :5001, Storage :9199, UI http://localhost:4005
pnpm dev                         # http://localhost:5180 (separate terminal)
```

The emulators use the project id `demo-togetherwego`: a `demo-` project never touches a real Firebase
project, and needs no login. Their data is gone when they stop.

## Checks

```bash
pnpm format:check && pnpm typecheck && pnpm test   # unit tests (money maths, reminders, assistant drafts, My money)
pnpm test:rules                                     # starts the Firestore emulator, runs the rules tests
pnpm test:payments                                  # Auth + Firestore + Functions emulators: bank transfers and the SePay webhook
pnpm build
```

## Deploy to a real Firebase project

1. Create a project in the [Firebase console](https://console.firebase.google.com/), add a **Web app**,
   enable **Authentication** (Email/Password and Google), create a **Firestore** database, and
   upgrade to the **Blaze** plan (needed for Cloud Functions).
2. Put the web app's config in `.env.production.local` (see `.env.example`; set
   `VITE_USE_EMULATORS=false`). These values are public by design: the rules protect the data.
3. Deploy:

   ```bash
   pnpm exec firebase login
   pnpm exec firebase use --add          # pick the project, alias it e.g. "prod"
   pnpm firebase:deploy                  # build, then deploy Hosting, Firestore rules and indexes, Functions
   ```

4. In Authentication > Settings > Authorized domains, check that your Hosting domain is listed.

## Layout

| Path                                        | What                                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `src/lib/firebase.ts`                       | Firebase setup; connects to the emulators when `VITE_USE_EMULATORS=true`              |
| `src/lib/data.ts`                           | Every Firestore read and write, as hooks and functions                                |
| `src/lib/money.ts`                          | Parsing VND, equal splits, balances, settling debts                                   |
| `src/lib/payments.ts`                       | Bank accounts, bank-transfer payments, SePay (calls the functions)                    |
| `src/shared/`                               | Bank list and payment codes, used by the app and the functions (copied from main-app) |
| `functions/src/index.ts`                    | Cloud Functions: bank accounts, payments, SePay key and webhook                       |
| `functions/src/assistant.ts`                | The `assistant` function: the AI assistant and its tools                              |
| `functions/src/admin.ts`                    | The AI access page's functions, for admins                                            |
| `functions/src/insights.ts`                 | The assistant's note on each month, on the 1st and on request                         |
| `functions/src/money-data.ts`               | Reads someone's My money and budgets, for the assistant and the notes                 |
| `functions/scripts/ai-access.mjs`           | Turn the AI assistant on or off for someone (`pnpm ai:access`)                        |
| `scripts/sepay-simulate.mjs`                | Pretend to be SePay locally                                                           |
| `src/pages`, `src/components`               | Screens                                                                               |
| `firestore.rules`, `firestore.indexes.json` | Access control and indexes (deployed with `pnpm firebase:deploy`)                     |
| `firebase.json`                             | Hosting (rewrites, headers), emulator ports                                           |
