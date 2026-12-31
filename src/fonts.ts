import regularUrl from '@expo-google-fonts/arimo/400Regular/Arimo_400Regular.ttf?url'
import boldUrl from '@expo-google-fonts/arimo/700Bold/Arimo_700Bold.ttf?url'
import type { Measure } from './core/layout'

/** Arimo has the same metrics as Arial and covers Vietnamese. */
export const CHART_FONT = 'Arimo'

let files: Promise<{ regular: ArrayBuffer; bold: ArrayBuffer }> | undefined

export function fontFiles() {
  const get = async (url: string) => {
    const res = await fetch(url)
    if (!res.ok) throw new Error('Không tải được font chữ.')
    return res.arrayBuffer()
  }
  files ??= Promise.all([get(regularUrl), get(boldUrl)]).then(([regular, bold]) => ({ regular, bold }))
  return files
}

/** Text is measured with this font, so layout must wait for it. */
export async function loadChartFont() {
  const { regular, bold } = await fontFiles()
  const faces = [
    new FontFace(CHART_FONT, regular.slice(0), { weight: '400' }),
    new FontFace(CHART_FONT, bold.slice(0), { weight: '700' }),
  ]
  for (const f of faces) document.fonts.add(await f.load())
}

const ctx = document.createElement('canvas').getContext('2d')!

export const measureText: Measure = (text, size, bold) => {
  ctx.font = `${bold ? 700 : 400} ${size}px ${CHART_FONT}`
  return ctx.measureText(text).width
}
