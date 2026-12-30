/** The Storage SDK, loaded the first time a photo is shown or saved. */
const sdk = () => import("@/lib/storage")

/** At most this many photos on one expense (firestore.rules and storage.rules agree). */
export const MAX_PHOTOS = 4

/** What the AI assistant reads: sharp enough for a receipt, a few hundred KB. */
const LONGEST_SIDE = 1600
/**
 * A saved expense photo at full resolution, for when it's opened. Most phone photos (12 MP,
 * 4032 px) are kept at their own size; bigger ones come down to this, the largest picture
 * Safari on an iPhone can draw.
 */
const FULL_SIDE = 4096
/** The small copy the expense list shows (48 px squares, sharp on a 3x screen). */
const THUMB_SIDE = 320
/**
 * Saved photos never change (a new photo gets a new name), so browsers may keep them for a year
 * instead of asking Storage again each time.
 */
const CACHE_FOREVER = "private, max-age=31536000, immutable"

/** A photo the browser can't open (a HEIC on some desktops, a broken file). Its message is for people. */
export class PhotoError extends Error {}

async function photoRef(groupId: string, expenseId: string, name: string) {
  const { ref, storage } = await sdk()
  return ref(storage, `groups/${groupId}/expenses/${expenseId}/${name}`)
}

async function open(file: File) {
  return createImageBitmap(file).catch(() => {
    throw new PhotoError(`Couldn't open “${file.name}”. Try a JPEG or PNG photo.`)
  })
}

/**
 * Draws part of a picture onto a canvas of the given size, as a JPEG (drops metadata like
 * location). Leaves the bitmap open: the caller may draw it again at another size.
 */
function toJpeg(
  bitmap: ImageBitmap,
  crop: { x: number; y: number; w: number; h: number },
  size: { w: number; h: number },
  name: string,
  quality = 0.82,
): Promise<Blob> {
  const canvas = document.createElement("canvas")
  canvas.width = size.w
  canvas.height = size.h
  canvas.getContext("2d")?.drawImage(bitmap, crop.x, crop.y, crop.w, crop.h, 0, 0, size.w, size.h)
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        // Frees the canvas's memory now rather than whenever it's collected (a 4096 px one is 64 MB).
        canvas.width = canvas.height = 0
        if (blob) resolve(blob)
        else reject(new PhotoError(`Couldn't open “${name}”.`))
      },
      "image/jpeg",
      quality,
    ),
  )
}

/** The whole picture, at most `longest` px on its longest side (never enlarged). */
function scaled(bitmap: ImageBitmap, longest: number, name: string, quality?: number) {
  const { width: w, height: h } = bitmap
  const scale = Math.min(1, longest / Math.max(w, h))
  const size = { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) }
  return toJpeg(bitmap, { x: 0, y: 0, w, h }, size, name, quality)
}

/**
 * A phone photo is often 4 to 10 MB. Redrawn at 1600 px on its longest side as a JPEG it's a few
 * hundred KB and still sharp enough to read a receipt.
 */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await open(file)
  try {
    return await scaled(bitmap, LONGEST_SIDE, file.name)
  } finally {
    bitmap.close()
  }
}

/**
 * The two copies of an expense photo: full resolution (a few MB) for opening it, and a thumbnail
 * (about 15 KB) for the list. Both are redrawn, so neither keeps where the photo was taken.
 */
async function expenseCopies(file: File): Promise<{ full: Blob; thumb: Blob }> {
  const bitmap = await open(file)
  try {
    const full = await scaled(bitmap, FULL_SIDE, file.name, 0.9)
    const thumb = await scaled(bitmap, THUMB_SIDE, file.name, 0.75)
    return { full, thumb }
  } finally {
    bitmap.close()
  }
}

/** The thumbnail saved next to an expense photo: photo-1.jpg → thumb-1.jpg. */
export function thumbName(name: string): string {
  return name.replace(/^photo-/, "thumb-")
}

/**
 * A photo for the AI assistant to read (src/lib/assistant.ts): the same shrunk JPEG as an
 * upload, as base64.
 * Shrinking keeps it to a few hundred KB, and drops metadata such as where it was taken.
 */
export async function photoForAssistant(file: File): Promise<string> {
  const bytes = new Uint8Array(await (await shrink(file)).arrayBuffer())
  let binary = ""
  // In slices: spreading a whole photo into fromCharCode overflows the call stack.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

/**
 * Uploads the photos for an expense that's about to be saved, each as photo-N.jpg (full
 * resolution) with thumb-N.jpg beside it. Returns the photo names; the expense lists only those.
 * One photo at a time: several full-resolution canvases at once can run a phone out of memory.
 */
export async function uploadExpensePhotos(
  groupId: string,
  expenseId: string,
  files: File[],
): Promise<string[]> {
  const { uploadBytes } = await sdk()
  const names: string[] = []
  const uploads: Promise<unknown>[] = []
  for (const [i, file] of files.slice(0, MAX_PHOTOS).entries()) {
    const name = `photo-${i + 1}.jpg`
    const { full, thumb } = await expenseCopies(file)
    const meta = { contentType: "image/jpeg", cacheControl: CACHE_FOREVER }
    for (const [file, blob] of [
      [name, full],
      [thumbName(name), thumb],
    ] as const) {
      const upload = photoRef(groupId, expenseId, file).then((r) => uploadBytes(r, blob, meta))
      // Seen by Promise.all below; this only stops an early failure being reported as unhandled
      // while the next photo is still being drawn.
      upload.catch(() => undefined)
      uploads.push(upload)
    }
    names.push(name)
  }
  await Promise.all(uploads)
  return names
}

export async function deleteExpensePhotos(groupId: string, expenseId: string, names: string[]) {
  const { deleteObject } = await sdk()
  return Promise.all(
    names
      .flatMap((name) => [name, thumbName(name)])
      .map(async (name) =>
        deleteObject(await photoRef(groupId, expenseId, name)).catch((e: { code?: string }) => {
          // Already gone is fine.
          if (e.code !== "storage/object-not-found") throw e
        }),
      ),
  )
}

/**
 * Download links found so far, so a list that comes back (another tab, scrolling) doesn't ask
 * Storage again. Failures aren't kept: the next look tries again.
 */
const links = new Map<string, Promise<string>>()

function link(path: string): Promise<string> {
  let found = links.get(path)
  if (!found) {
    found = sdk().then(({ getDownloadURL, ref, storage }) => getDownloadURL(ref(storage, path)))
    found.catch(() => links.delete(path))
    links.set(path, found)
  }
  return found
}

/** The link to an expense photo at full resolution. */
export function expensePhotoUrl(groupId: string, expenseId: string, name: string) {
  return link(`groups/${groupId}/expenses/${expenseId}/${name}`)
}

/**
 * The link to its thumbnail. Photos saved before thumbnails existed have none (and are only
 * 1600 px): those show the photo itself.
 */
export function expenseThumbUrl(groupId: string, expenseId: string, name: string) {
  return link(`groups/${groupId}/expenses/${expenseId}/${thumbName(name)}`).catch(() =>
    expensePhotoUrl(groupId, expenseId, name),
  )
}

// ---------- Profile photos ----------

const AVATAR_SIDE = 256

/** A square part of a picture, in its own pixels (top-left corner and side). */
export interface Crop {
  x: number
  y: number
  side: number
}

/**
 * The chosen square of the picture (the middle one if none was chosen), at most 256 px: a few KB,
 * plenty for a round avatar.
 */
export async function squareAvatar(file: File, crop?: Crop): Promise<Blob> {
  const bitmap = await open(file)
  const short = Math.min(bitmap.width, bitmap.height)
  // Kept inside the picture, whatever rounding did.
  const side = Math.min(short, Math.max(1, crop?.side ?? short))
  const x = Math.min(bitmap.width - side, Math.max(0, crop?.x ?? (bitmap.width - side) / 2))
  const y = Math.min(bitmap.height - side, Math.max(0, crop?.y ?? (bitmap.height - side) / 2))
  const out = Math.round(Math.min(AVATAR_SIDE, side))
  try {
    return await toJpeg(bitmap, { x, y, w: side, h: side }, { w: out, h: out }, file.name)
  } finally {
    bitmap.close()
  }
}

/**
 * Uploads a new profile photo and returns its link. Each upload gets a new file name, so
 * nobody keeps seeing the old picture from their browser's cache.
 */
export async function uploadAvatar(uid: string, file: File, crop?: Crop): Promise<string> {
  const name = `avatar-${Date.now().toString(36)}.jpg`
  const { getDownloadURL, ref, storage, uploadBytes } = await sdk()
  const target = ref(storage, `avatars/${uid}/${name}`)
  await uploadBytes(target, await squareAvatar(file, crop), {
    contentType: "image/jpeg",
    cacheControl: CACHE_FOREVER,
  })
  return getDownloadURL(target)
}

/** Removes a profile photo you no longer use, given its link. Already gone is fine. */
export async function deleteAvatar(url: string) {
  const path = /\/o\/([^?]+)/.exec(url)?.[1]
  if (!path) return
  const { deleteObject, ref, storage } = await sdk()
  await deleteObject(ref(storage, decodeURIComponent(path))).catch((e: { code?: string }) => {
    if (e.code !== "storage/object-not-found") throw e
  })
}
