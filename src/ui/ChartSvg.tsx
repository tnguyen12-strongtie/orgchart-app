import { memo } from 'react'
import { DIVIDER_W, PHOTO, TEXT_X, type Card, type Layout } from '../core/layout'
import { CHART_FONT } from '../fonts'
import type { Photo } from '../photos'

export const LEVEL_COLOR = {
  director: '#e8683a',
  manager: '#e8683a',
  lead: '#e8c53a',
  staff: '#a9b7c2',
} as const

interface Props {
  layout: Layout
  photos: Record<string, Photo>
  onSelect?: (uid: string) => void
}

/** Plain SVG shapes only: the same markup is drawn on screen and converted to PDF. */
export function ChartSvg({ layout, photos, onSelect }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={layout.width}
      height={layout.height}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      fontFamily={CHART_FONT}
    >
      {layout.edges.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="#a3adb5" strokeWidth={1.4} />
      ))}
      {layout.cards.map((c) => (
        <CardSvg key={c.node.uid} card={c} photo={photos[c.node.image]} onSelect={onSelect} />
      ))}
    </svg>
  )
}

const CardSvg = memo(function CardSvg({
  card: c, photo, onSelect,
}: { card: Card; photo?: Photo; onSelect?: (uid: string) => void }) {
  const isGroup = c.node.kind === 'group'
  const interactive = onSelect && {
    role: 'button',
    tabIndex: 0,
    'aria-label': c.node.name,
    'data-card': c.node.uid,
    style: { cursor: 'pointer' },
    onClick: () => onSelect(c.node.uid),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      onSelect(c.node.uid)
    },
  }
  return (
    <g transform={`translate(${c.x} ${c.y})`} {...interactive}>
      {isGroup ? (
        <>
          <rect x={1.5} y={2.5} width={c.w} height={c.h} rx={2} fill="#d3d7da" />
          <rect width={c.w} height={c.h} rx={2} fill="#ff5307" stroke="#98a3ab" strokeWidth={2} />
        </>
      ) : (
        <>
          <rect x={1.5} y={2.5} width={c.w} height={c.h} rx={3} fill="#d3d7da" />
          <rect width={c.w} height={c.h} rx={3} fill="#ffffff" stroke={LEVEL_COLOR[c.level]} strokeWidth={2} />
          {photo?.status === 'ready' ? (
            <image x={1} y={1} width={PHOTO} height={PHOTO} href={photo.data} />
          ) : (
            <Placeholder name={c.node.name} />
          )}
          {c.dividerY !== null && (
            <line x1={TEXT_X} x2={TEXT_X + DIVIDER_W} y1={c.dividerY} y2={c.dividerY} stroke="#6b6b6b" strokeWidth={1} />
          )}
        </>
      )}
      {c.lines.map((l, i) => (
        <text key={i} x={l.x} y={l.y} fontSize={l.size} fontWeight={l.bold ? 'bold' : 'normal'} fill={l.color}>
          {l.text}
        </text>
      ))}
    </g>
  )
})

function Placeholder({ name }: { name: string }) {
  const words = name.split(/\s+/).filter(Boolean)
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : ''].map((w) => w?.[0] ?? '').join('')
  return (
    <>
      <rect x={1} y={1} width={PHOTO} height={PHOTO} fill="#dfe4e8" />
      <text x={1 + PHOTO / 2} y={27} textAnchor="middle" fontSize={15} fontWeight="bold" fill="#5c6a75">
        {initials.toUpperCase()}
      </text>
    </>
  )
}
