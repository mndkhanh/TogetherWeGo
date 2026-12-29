import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from "firebase/firestore"
import * as React from "react"

import { addExpense } from "@/lib/data"
import { saveEntry } from "@/lib/finance"
import { db } from "@/lib/firebase"
import { callFunction } from "@/lib/payments"
import { photoForAssistant } from "@/lib/photos"
import {
  isEntryDraft,
  type ChatAnswer,
  type ChatDoc,
  type ChatRequest,
  type ChatSession,
  type DraftState,
} from "@/shared/chat"

export type { Draft, DraftState } from "@/shared/chat"

/**
 * Whether you may use the AI assistant: someone granted it (aiAccess/{uid}, `pnpm ai:access`).
 * False while it's loading, so the assistant never flashes up for people without access.
 */
export function useAiAccess(uid: string): boolean {
  const [allowed, setAllowed] = React.useState(false)
  React.useEffect(
    () =>
      onSnapshot(
        doc(db, "aiAccess", uid),
        (snap) => setAllowed(snap.exists()),
        () => setAllowed(false),
      ),
    [uid],
  )
  return allowed
}

export interface ChatMessage extends ChatDoc {
  id: string
  /** The chat it's in. */
  chatId: string
  createdAt: Date | null
}

export interface Chat extends ChatSession {
  id: string
  updatedAt: Date | null
}

/** Chats listed: the most recent ones. */
const CHATS_SHOWN = 50
/** Messages shown in a chat: the newest ones. */
const SHOWN = 100

/** Your chats (users/{uid}/chats), most recent first. Undefined while loading. */
export function useChats(uid: string): Chat[] | undefined {
  const [chats, setChats] = React.useState<Chat[]>()
  React.useEffect(
    () =>
      onSnapshot(
        query(
          collection(db, "users", uid, "chats"),
          orderBy("updatedAt", "desc"),
          limit(CHATS_SHOWN),
        ),
        (snap) =>
          setChats(
            snap.docs.map((d) => ({
              id: d.id,
              title: String(d.get("title") ?? "Chat"),
              updatedAt: d.get("updatedAt")?.toDate?.() ?? null,
            })),
          ),
        () => setChats([]),
      ),
    [uid],
  )
  return chats
}

/** A chat's messages, oldest first. Undefined while loading; empty for a new chat (null). */
export function useChatMessages(
  uid: string,
  chatId: string | null,
): { messages: ChatMessage[] | undefined; failed: boolean } {
  const [state, setState] = React.useState<{
    key: string | null
    messages: ChatMessage[] | undefined
    failed: boolean
  }>({ key: null, messages: undefined, failed: false })
  React.useEffect(() => {
    if (!chatId) return
    return onSnapshot(
      query(
        collection(db, "users", uid, "chats", chatId, "messages"),
        orderBy("createdAt", "desc"),
        limit(SHOWN),
      ),
      (snap) =>
        setState({
          key: chatId,
          failed: false,
          messages: snap.docs
            .map((d) => {
              const data = d.data()
              return {
                ...(data as ChatDoc),
                id: d.id,
                chatId,
                createdAt: data.createdAt?.toDate?.() ?? null,
              }
            })
            .reverse(),
        }),
      () => setState({ key: chatId, messages: undefined, failed: true }),
    )
  }, [uid, chatId])
  if (!chatId) return { messages: [], failed: false }
  // Until the chat you switched to arrives, not the last one's messages.
  return state.key === chatId ? state : { messages: undefined, failed: false }
}

/**
 * Asks the assistant (functions/src/assistant.ts), in a chat or starting one (chatId null). The
 * question and the answer show up once it's answered; nothing is saved when it fails.
 */
export async function askAssistant(
  chatId: string | null,
  text: string,
  photos: File[],
  groupId: string | null,
): Promise<ChatAnswer> {
  const images = await Promise.all(photos.map(photoForAssistant))
  return callFunction<ChatRequest, ChatAnswer>(
    "assistant",
    { chatId, text, images, groupId },
    // Looking things up can take a few rounds with the model.
    { timeout: 190_000 },
  )
}

const messageRef = (uid: string, m: ChatMessage) =>
  doc(db, "users", uid, "chats", m.chatId, "messages", m.id)

export function setDraftState(uid: string, message: ChatMessage, index: number, state: DraftState) {
  const next = (message.drafts ?? []).map((_, i) =>
    i === index ? state : (message.draftState?.[i] ?? "new"),
  )
  return updateDoc(messageRef(uid, message), { draftState: next })
}

/**
 * Saves a draft as a real group expense or My money entry (your own write, checked by the rules),
 * with the photo it came from, then marks it added.
 */
export async function addDraft(
  uid: string,
  message: ChatMessage,
  index: number,
  photo: File | null,
) {
  const d = message.drafts?.[index]
  if (!d) return
  if (isEntryDraft(d)) {
    await saveEntry(uid, {
      kind: d.kind,
      amount: d.amount,
      category: d.category,
      note: d.note,
      occurredOn: d.occurredOn,
    })
    return setDraftState(uid, message, index, "added")
  }
  await addExpense(
    d.groupId,
    {
      description: d.description,
      amount: d.amount,
      paidBy: d.paidBy,
      participants: d.participants,
      split: d.split,
      weights: d.weights,
      spentOn: d.spentOn,
      eventId: null,
      reference: d.reference ?? "",
      photoFiles: photo ? [photo] : [],
    },
    uid,
  )
  await setDraftState(uid, message, index, "added")
}

/** Deletes a chat and its messages. */
export async function deleteChat(uid: string, chatId: string) {
  const ref = doc(db, "users", uid, "chats", chatId)
  const all = await getDocs(collection(ref, "messages"))
  for (let i = 0; i < all.docs.length; i += 400) {
    const batch = writeBatch(db)
    for (const d of all.docs.slice(i, i + 400)) batch.delete(d.ref)
    await batch.commit()
  }
  await deleteDoc(ref)
}
