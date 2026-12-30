import { Sparkles } from "lucide-react"
import * as React from "react"
import { Navigate } from "react-router"

import { useConfirm } from "@/components/confirm"
import {
  Avatar,
  Button,
  Empty,
  ErrorText,
  Field,
  Input,
  Loading,
  Panel,
  useAction,
} from "@/components/ui"
import { useUser } from "@/lib/auth"
import {
  adminErrorMessage,
  listAiAccess,
  setAiAccess,
  useIsAdmin,
  type AiAccessPerson,
} from "@/lib/admin"
import { CHAT_MESSAGES_PER_DAY } from "@/shared/chat"

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })

/** For admins: who may use the AI assistant, and turning it on or off by email. */
export function AiAccessPage() {
  const user = useUser()
  const admin = useIsAdmin(user.uid)
  if (admin === undefined) return <Loading />
  return admin ? <AiAccess /> : <Navigate to="/" replace />
}

function AiAccess() {
  const [people, setPeople] = React.useState<AiAccessPerson[]>()
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [email, setEmail] = React.useState("")
  const [done, setDone] = React.useState<string | null>(null)
  const grant = useAction()
  const revoke = useAction()
  const { confirm, dialog } = useConfirm()

  const load = React.useCallback(() => {
    setLoadError(null)
    listAiAccess().then(setPeople, (e: unknown) => setLoadError(adminErrorMessage(e)))
  }, [])
  React.useEffect(load, [load])

  const turnOn = async (e: React.FormEvent) => {
    e.preventDefault()
    setDone(null)
    const typed = email.trim()
    if (!typed) return grant.setError("Enter their email.")
    let person: AiAccessPerson | null = null
    const ok = await grant.run(async () => {
      person = (await setAiAccess(typed, true)).person
    }, adminErrorMessage)
    if (!ok) return
    setEmail("")
    setDone(`The AI assistant is on for ${typed.toLowerCase()}.`)
    if (person) {
      const added: AiAccessPerson = person
      setPeople((list) => [added, ...(list ?? []).filter((p) => p.uid !== added.uid)])
    }
  }

  const turnOff = async (person: AiAccessPerson) => {
    const who = person.email ?? person.name ?? "this account"
    const sure = await confirm({
      title: "Turn off the AI assistant?",
      body: `${who} won't see Assistant any more. Their chats stay, and you can turn it back on later.`,
      action: "Turn off",
    })
    if (!sure || !person.email) return
    setDone(null)
    const ok = await revoke.run(() => setAiAccess(person.email!, false), adminErrorMessage)
    if (!ok) return
    setPeople((list) => list?.filter((p) => p.uid !== person.uid))
    setDone(`The AI assistant is off for ${who}.`)
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">AI access</h1>
        <p className="mt-1 text-sm text-muted">
          Choose who can use the AI assistant. Each person can ask {CHAT_MESSAGES_PER_DAY} questions
          a day, and every question is billed to your OpenAI account.
        </p>
      </div>

      <Panel title="Turn it on for someone">
        <form onSubmit={turnOn} className="flex flex-col gap-3" noValidate>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Field
              label="Their email"
              hint="The one they sign in to TogetherWeGo with. They need to have signed in once."
              className="flex-1"
            >
              <Input
                type="email"
                inputMode="email"
                autoComplete="off"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  grant.setError(null)
                }}
                placeholder="name@example.com"
              />
            </Field>
            <Button type="submit" disabled={grant.busy} className="sm:mb-[1.375rem]">
              <Sparkles className="size-4" aria-hidden />
              {grant.busy ? "Turning on…" : "Turn on"}
            </Button>
          </div>
          <ErrorText>{grant.error}</ErrorText>
        </form>
      </Panel>

      {done && (
        <p role="status" className="-mt-2 text-sm text-owed">
          {done}
        </p>
      )}

      <Panel title={people ? `People with AI access (${people.length})` : "People with AI access"}>
        {loadError ? (
          <div className="flex flex-col items-start gap-3">
            <ErrorText>{loadError}</ErrorText>
            <Button variant="secondary" size="sm" onClick={load}>
              Try again
            </Button>
          </div>
        ) : !people ? (
          <Loading />
        ) : people.length === 0 ? (
          <Empty>Nobody has AI access yet. Turn it on for someone above.</Empty>
        ) : (
          <ul className="-my-2 divide-y divide-line">
            {people.map((p) => (
              <Person key={p.uid} person={p} busy={revoke.busy} onTurnOff={() => void turnOff(p)} />
            ))}
          </ul>
        )}
        <div className="mt-3">
          <ErrorText>{revoke.error}</ErrorText>
        </div>
      </Panel>
      {dialog}
    </div>
  )
}

function Person({
  person,
  busy,
  onTurnOff,
}: {
  person: AiAccessPerson
  busy: boolean
  onTurnOff: () => void
}) {
  const user = useUser()
  const name = person.name ?? person.email ?? "Deleted account"
  const details = [
    `${person.today} of ${CHAT_MESSAGES_PER_DAY} questions today`,
    person.grantedAt ? `since ${day.format(person.grantedAt)}` : null,
  ]
    .filter(Boolean)
    .join(", ")
  return (
    <li className="flex items-center gap-3 py-3">
      <Avatar name={name} uid={person.uid} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {name}
          {person.uid === user.uid && <span className="font-normal text-muted"> (you)</span>}
        </p>
        {person.name && person.email && (
          <p className="truncate text-xs text-muted">{person.email}</p>
        )}
        <p className="text-xs text-muted">{details}</p>
      </div>
      {person.email && (
        <Button variant="danger" size="sm" disabled={busy} onClick={onTurnOff}>
          Turn off
        </Button>
      )}
    </li>
  )
}
