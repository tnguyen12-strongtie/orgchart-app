import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { BODY_SIZE, type Layout } from './core/layout'
import { CHART_FONT, fontFiles } from './fonts'
import { usePhotos } from './photos'
import { ChartSvg } from './ui/ChartSvg'

/** Portrait sizes in points. */
export const PAPER = {
  fit: null,
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  A2: [1190.55, 1683.78],
  A1: [1683.78, 2383.94],
  A0: [2383.94, 3370.39],
} as const
export type Paper = keyof typeof PAPER

const PAGE_MARGIN = 20
const PX_TO_PT = 0.75
/** Acrobat does not open pages larger than 200 inches. */
const MAX_PAGE = 14_400

/** Page size and scale for a chart. The page turns to whichever side fits better. */
export function pageFor(layout: Pick<Layout, 'width' | 'height'>, paper: Paper) {
  const size = PAPER[paper]
  if (!size) {
    const scale = Math.min(PX_TO_PT, MAX_PAGE / layout.width, MAX_PAGE / layout.height)
    return { width: layout.width * scale, height: layout.height * scale, scale }
  }
  const options = [size, [size[1], size[0]]].map(([width, height]) => ({
    width,
    height,
    scale: Math.min(
      (width - PAGE_MARGIN * 2) / layout.width,
      (height - PAGE_MARGIN * 2) / layout.height,
      PX_TO_PT,
    ),
  }))
  return options[0].scale > options[1].scale ? options[0] : options[1]
}

export const bodyPoints = (layout: Layout, paper: Paper) => pageFor(layout, paper).scale * BODY_SIZE

function toBinaryString(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return s
}

export async function chartToPdf(layout: Layout, paper: Paper, title: string): Promise<Blob> {
  const [{ jsPDF }, { svg2pdf }, fonts] = await Promise.all([import('jspdf'), import('svg2pdf.js'), fontFiles()])
  const { width, height, scale } = pageFor(layout, paper)
  const doc = new jsPDF({
    unit: 'pt',
    format: [width, height],
    orientation: width > height ? 'landscape' : 'portrait',
    compress: true,
  })
  doc.setProperties({ title })
  for (const [style, data] of [['normal', fonts.regular], ['bold', fonts.bold]] as const) {
    doc.addFileToVFS(`${CHART_FONT}-${style}.ttf`, toBinaryString(data))
    doc.addFont(`${CHART_FONT}-${style}.ttf`, CHART_FONT, style)
  }

  const host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:-99999px;top:0'
  document.body.append(host)
  const root = createRoot(host)
  try {
    flushSync(() => root.render(<ChartSvg layout={layout} photos={usePhotos.getState().photos} />))
    const w = layout.width * scale
    const h = layout.height * scale
    await svg2pdf(host.querySelector('svg')!, doc, {
      x: (width - w) / 2, y: (height - h) / 2, width: w, height: h,
    })
  } finally {
    root.unmount()
    host.remove()
  }
  return doc.output('blob')
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
