import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Layout } from '../core/layout'
import { usePhotos } from '../photos'
import { useStore } from '../store'
import { ChartSvg } from './ChartSvg'

interface View { x: number; y: number; k: number }
/** Height kept free for the zoom buttons, so they do not cover the chart. */
const ZOOM_BAR = 68
const clamp = (k: number) => Math.min(3, Math.max(0.05, k))

export function ChartView({ layout }: { layout: Layout }) {
  const photos = usePhotos((s) => s.photos)
  const selected = useStore((s) => s.selected)
  const select = useStore((s) => s.select)
  const fileName = useStore((s) => s.file!.fileName)
  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 })
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const layoutRef = useRef(layout)
  layoutRef.current = layout

  const fit = useCallback(() => {
    const el = box.current
    if (!el) return
    const { width, height } = layoutRef.current
    const space = el.clientHeight - ZOOM_BAR
    const k = clamp(Math.min(el.clientWidth / width, space / height, 1))
    setView({ k, x: (el.clientWidth - width * k) / 2, y: Math.max(0, (space - height * k) / 2) })
  }, [])

  // Refit for a new file, but never while the user is editing.
  useLayoutEffect(fit, [fit, fileName])

  const zoomAt = useCallback((factor: number, px?: number, py?: number) => {
    const el = box.current!
    const cx = px ?? el.clientWidth / 2
    const cy = py ?? el.clientHeight / 2
    setView((v) => {
      const k = clamp(v.k * factor)
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k }
    })
  }, [])

  useEffect(() => {
    const el = box.current!
    // React's wheel listener is passive, so it cannot stop the page from zooming.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top)
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const card = layout.cards.find((c) => c.node.uid === selected)

  // Bring the selected card into view when it is chosen from the issue list or just added.
  useEffect(() => {
    const el = box.current
    const c = layoutRef.current.cards.find((x) => x.node.uid === selected)
    if (!el || !c) return
    setView((v) => {
      const cx = v.x + (c.x + c.w / 2) * v.k
      const cy = v.y + (c.y + c.h / 2) * v.k
      if (cx > 40 && cy > 40 && cx < el.clientWidth - 40 && cy < el.clientHeight - 40) return v
      return { ...v, x: v.x + el.clientWidth / 2 - cx, y: v.y + el.clientHeight / 2 - cy }
    })
  }, [selected])

  const onSelect = useCallback((uid: string) => {
    if (!drag.current?.moved) select(uid)
  }, [select])

  return (
    <div
      className="canvas"
      ref={box}
      onPointerDown={(e) => { if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, moved: false } }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || !(e.buttons & 1)) return
        const dx = e.clientX - d.x
        const dy = e.clientY - d.y
        if (!d.moved && Math.hypot(dx, dy) < 4) return
        if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, y: e.clientY, moved: true }
        setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
      }}
      onClick={(e) => {
        if (!drag.current?.moved && !(e.target as Element).closest('[data-card], .zoom')) select(null)
      }}
    >
      <div className="stage" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        <ChartSvg layout={layout} photos={photos} onSelect={onSelect} />
        {card && (
          <div className="selection" style={{ left: card.x - 6, top: card.y - 6, width: card.w + 12, height: card.h + 12 }} />
        )}
      </div>
      <div className="zoom">
        <button aria-label="Thu nhỏ" onClick={() => zoomAt(1 / 1.25)}>−</button>
        <span>{Math.round(view.k * 100)}%</span>
        <button aria-label="Phóng to" onClick={() => zoomAt(1.25)}>+</button>
        <button onClick={fit}>Vừa màn hình</button>
      </div>
    </div>
  )
}
