import { create } from 'zustand'

const SIZE = 240
/** An Excel cell holds at most 32,767 characters, and uploaded photos are saved in one. */
const MAX_DATA_URL = 32_000

export type Photo = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: string }

export const usePhotos = create<{ photos: Record<string, Photo> }>()(() => ({ photos: {} }))

const setPhoto = (src: string, photo: Photo) =>
  usePhotos.setState((s) => ({ photos: { ...s.photos, [src]: photo } }))

/** Crops to a square, shrinks, and returns a JPEG data URL. */
export async function toSquareJpeg(blob: Blob): Promise<string> {
  const bmp = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.imageSmoothingQuality = 'high'
  const side = Math.min(bmp.width, bmp.height)
  // Faces sit in the upper part of a portrait photo.
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 4, side, side, 0, 0, SIZE, SIZE)
  bmp.close()
  let data = ''
  for (const quality of [0.88, 0.75, 0.6, 0.4]) {
    data = canvas.toDataURL('image/jpeg', quality)
    if (data.length <= MAX_DATA_URL) break
  }
  return data
}

const pending = new Map<string, Promise<void>>()

async function load(src: string) {
  setPhoto(src, { status: 'loading' })
  try {
    if (!/^(https?:|data:image\/)/i.test(src)) throw new Error('Not an image address')
    const res = await fetch(src, { credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    setPhoto(src, { status: 'ready', data: await toSquareJpeg(await res.blob()) })
  } catch {
    setPhoto(src, { status: 'error' })
  }
}

/** Loads each address once. Resolves when all of them have loaded or failed. */
export async function ensurePhotos(sources: string[]): Promise<void> {
  await Promise.all(
    [...new Set(sources.filter(Boolean))].map((src) => {
      if (!pending.has(src)) pending.set(src, load(src))
      return pending.get(src)
    }),
  )
}

export function retryPhotos() {
  const failed = Object.entries(usePhotos.getState().photos).filter(([, p]) => p.status === 'error')
  failed.forEach(([src]) => pending.delete(src))
  void ensurePhotos(failed.map(([src]) => src))
}
