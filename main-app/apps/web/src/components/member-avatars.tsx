import { useTranslation } from "react-i18next"
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@/components/ui/avatar"
import { initials } from "@/lib/format"

interface Person {
  userId: string
  name: string
  avatarUrl: string | null
}

/**
 * Warm tints from the app's palette, one per person (picked from their id), so overlapping
 * avatars read as different people instead of one avatar with clipped letters.
 */
const TINTS = [
  "bg-stool-yellow/45 text-stool-deep dark:bg-stool-yellow/25 dark:text-stool-cream",
  "bg-accent text-accent-foreground",
  "bg-secondary text-secondary-foreground",
  "bg-positive/15 text-foreground",
  "bg-stool-red/15 text-stool-deep dark:text-stool-cream",
]

export function tintFor(id: string): string {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return TINTS[Math.abs(hash) % TINTS.length]!
}

export function PersonAvatar({
  person,
  size,
  className,
}: {
  person: Person
  size?: "default" | "sm" | "lg"
  className?: string
}) {
  return (
    <Avatar size={size} className={className}>
      {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt="" />}
      <AvatarFallback className={tintFor(person.userId)}>{initials(person.name)}</AvatarFallback>
    </Avatar>
  )
}

/** Overlapping avatars for the first few members, then "+N". */
export function MemberAvatars({
  people,
  total,
  label,
  size,
}: {
  people: Person[]
  total: number
  label?: string
  size?: "default" | "sm"
}) {
  const { t } = useTranslation()
  const shown = people.slice(0, 4)
  return (
    <AvatarGroup
      // These sit on cards, so the separating ring takes the card's colour.
      className="*:data-[slot=avatar]:ring-card"
      aria-label={label ?? t("home.members", { count: total })}
    >
      {shown.map((person) => (
        <PersonAvatar key={person.userId} person={person} size={size} />
      ))}
      {total > shown.length && <AvatarGroupCount>+{total - shown.length}</AvatarGroupCount>}
    </AvatarGroup>
  )
}
