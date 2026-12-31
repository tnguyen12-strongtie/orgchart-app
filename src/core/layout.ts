import { joinEmailDate } from './dates'
import { childrenByParent } from './edit'
import { levelOf, type Level, type OrgNode } from './types'
import { cycleBreakers } from './validate'

export type Measure = (text: string, size: number, bold: boolean) => number

export interface ChartOptions {
  showGroups: boolean
  stackStaff: boolean
  /** Only staff cards have a service line. */
  staffService: boolean
}

export interface TextLine {
  text: string
  x: number
  y: number
  size: number
  bold: boolean
  color: string
}

export interface Card {
  node: OrgNode
  level: Level
  x: number
  y: number
  w: number
  h: number
  lines: TextLine[]
  /** Offset of the divider from the top of the card; null for a group label. */
  dividerY: number | null
}

export interface Layout {
  width: number
  height: number
  cards: Card[]
  edges: string[]
}

/** Cards grow from the minimum up to the maximum so that a title fits on one line. */
const CARD_MIN_W = 230
const CARD_MAX_W = 340
const GROUP_W = 140
export const PHOTO = 40
export const TEXT_X = 47
export const BODY_SIZE = 13
const NAME_SIZE = 16
const TEXT_PAD = 9
export const DIVIDER_W = 157
const LINE = 16
const GAP_X = 36
const GAP_Y = 64
const STACK_GAP = 16
const STACK_INDENT = 22
const MAX_PER_COLUMN = 8
const RADIUS = 7
const MARGIN = 40
const MIN_H: Record<Level, number> = { director: 148, manager: 148, lead: 134, staff: 112 }

export function wrap(text: string, max: number, size: number, bold: boolean, measure: Measure): string[] {
  const lines: string[] = []
  let line = ''
  for (let word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word
    if (measure(joined, size, bold) <= max) {
      line = joined
      continue
    }
    if (line) lines.push(line)
    // A single word wider than the card has to be cut.
    while (measure(word, size, bold) > max && word.length > 1) {
      let cut = word.length - 1
      while (cut > 1 && measure(word.slice(0, cut), size, bold) > max) cut--
      lines.push(word.slice(0, cut))
      word = word.slice(cut)
    }
    line = word
  }
  if (line) lines.push(line)
  return lines
}

function personWidth(node: OrgNode, measure: Measure): number {
  const text = Math.max(
    measure(node.name, NAME_SIZE, true),
    ...[node.department, joinEmailDate(node.username, node.startDate), `Title: ${node.title}`]
      .map((t) => measure(t, BODY_SIZE, false)),
  )
  return Math.min(CARD_MAX_W, Math.max(CARD_MIN_W, Math.ceil(text) + 1 + TEXT_X + TEXT_PAD))
}

function makeCard(node: OrgNode, opts: ChartOptions, measure: Measure, width?: number): Card {
  const lines: TextLine[] = []
  const level = levelOf(node)

  if (node.kind === 'group') {
    const rows = wrap(node.name || '(chưa có tên)', GROUP_W - 16, BODY_SIZE, true, measure)
    const h = Math.max(36, 16 + rows.length * LINE)
    const top = (h - rows.length * LINE) / 2
    rows.forEach((text, i) =>
      lines.push({
        text, size: BODY_SIZE, bold: true, color: '#ffffff',
        x: (GROUP_W - measure(text, BODY_SIZE, true)) / 2, y: top + 12.5 + i * LINE,
      }),
    )
    return { node, level, x: 0, y: 0, w: GROUP_W, h, lines, dividerY: null }
  }

  const w = width ?? personWidth(node, measure)
  let y = 2
  const put = (text: string, size: number, bold: boolean, color: string, step: number) => {
    for (const t of wrap(text, w - TEXT_X - TEXT_PAD, size, bold, measure)) {
      y += step
      lines.push({ text: t, x: TEXT_X, y, size, bold, color })
    }
  }
  put(node.name || '(chưa có tên)', NAME_SIZE, true, '#111111', 18)
  put(node.department, BODY_SIZE, false, '#111111', LINE + 1)
  put(joinEmailDate(node.username, node.startDate), BODY_SIZE, false, '#8c8c8c', LINE)
  y = Math.max(y, 53)
  const dividerY = y + 15
  y = dividerY + 9
  if (node.title) put(`Title: ${node.title}`, BODY_SIZE, false, '#111111', LINE)
  if (opts.staffService && level === 'staff' && node.service) {
    y += 5
    put(`Service: ${node.service}`, BODY_SIZE, false, '#111111', LINE)
  }
  return { node, level, x: 0, y: 0, w, h: Math.max(MIN_H[level], y + 16), lines, dividerY }
}

interface Tree {
  card: Card
  depth: number
  /** Children in order; an array holds staff that are stacked in columns. */
  blocks: (Tree | Card[][])[]
  width: number
  /** From the left edge of the tree to the center of its card. */
  center: number
  /** From the left edge of the tree to its first block. */
  start: number
}

export function layoutChart(nodes: OrgNode[], opts: ChartOptions, measure: Measure): Layout {
  const { roots, children } = childrenByParent(nodes)
  const placed = new Set<string>()

  /** Hidden groups are replaced by their members. */
  const visible = (list: OrgNode[]): OrgNode[] =>
    list.flatMap((n) => {
      if (placed.has(n.uid)) return []
      placed.add(n.uid)
      return n.kind === 'group' && !opts.showGroups ? visible(children.get(n.uid) ?? []) : [n]
    })

  const build = (node: OrgNode, depth: number): Tree => {
    const kids = visible(children.get(node.uid) ?? [])
    const isLeafStaff = (n: OrgNode) =>
      n.kind === 'person' && levelOf(n) === 'staff' && !(children.get(n.uid)?.length)
    const isManager = (n: OrgNode) => n.kind === 'person' && ['director', 'manager'].includes(levelOf(n))
    const stack = opts.stackStaff ? kids.filter(isLeafStaff) : []
    const stacked = new Set(stack.length > 1 ? stack : [])
    const nextToManager = kids.some(isManager)

    const blocks: Tree['blocks'] = []
    for (const k of kids) {
      if (stacked.has(k)) {
        if (k !== stack[0]) continue
        const w = Math.max(...stack.map((n) => personWidth(n, measure)))
        const cards = stack.map((n) => makeCard(n, opts, measure, w))
        const columns = Math.ceil(cards.length / MAX_PER_COLUMN)
        const per = Math.ceil(cards.length / columns)
        blocks.push(Array.from({ length: columns }, (_, c) => cards.slice(c * per, (c + 1) * per)))
      } else {
        // A lead who reports straight to a senior manager lines up with the other leads.
        const skip = nextToManager && k.kind === 'person' && levelOf(k) === 'lead' ? 1 : 0
        blocks.push(build(k, depth + 1 + skip))
      }
    }
    const card = makeCard(node, opts, measure)
    let inner = 0
    const centers: number[] = []
    for (const b of blocks) {
      if (inner) inner += GAP_X
      if (Array.isArray(b)) {
        const half = b[0][0].w / 2
        centers.push(inner + STACK_INDENT + half, inner + blockWidth(b) - half)
      } else centers.push(inner + b.center)
      inner += blockWidth(b)
    }
    // The card sits midway between its first and last child, and may stick out on either side.
    const middle = centers.length ? (centers[0] + centers[centers.length - 1]) / 2 : card.w / 2
    const start = Math.max(0, card.w / 2 - middle)
    const width = start + Math.max(inner, middle + card.w / 2)
    return { card, depth, blocks, width, center: start + middle, start }
  }

  // Loops have no root of their own, so one member of each becomes a root.
  const trees = visible(roots).map((n) => build(n, 0))
  for (const n of cycleBreakers(nodes)) trees.push(...visible([n]).map((v) => build(v, 0)))

  const rowH: number[] = []
  const scan = (t: Tree) => {
    // Nothing hangs below a leaf, so a tall one must not push down the rows of its neighbors.
    rowH[t.depth] = Math.max(rowH[t.depth] ?? 0, t.blocks.length ? t.card.h : 0)
    for (const b of t.blocks) if (!Array.isArray(b)) scan(b)
  }
  trees.forEach(scan)
  const rowY = [MARGIN]
  for (let d = 0; d < rowH.length; d++) rowY[d + 1] = rowY[d] + (rowH[d] ?? 0) + GAP_Y

  const cards: Card[] = []
  const edges: string[] = []

  /** Places a tree with its left edge at x. */
  const place = (t: Tree, x: number) => {
    const top = rowY[t.depth + 1]
    const bus = top - GAP_Y / 2
    const links: ((px: number, py: number) => string)[] = []
    let cx = x + t.start

    for (const b of t.blocks) {
      if (Array.isArray(b)) {
        b.forEach((column, c) => {
          const left = cx + c * (STACK_INDENT + column[0].w + GAP_X) + STACK_INDENT
          const spine = left - STACK_INDENT / 2
          let y = top
          column.forEach((card, i) => {
            card.x = left
            card.y = y
            cards.push(card)
            const mid = y + card.h / 2
            if (i === column.length - 1) links.push((px, py) => elbow(px, py, bus, spine, mid, left))
            else links.push(() => `M${spine} ${mid}H${left}`)
            y += card.h + STACK_GAP
          })
        })
      } else {
        place(b, cx)
        const childX = cx + b.center
        const childTop = rowY[b.depth]
        links.push((px, py) => elbow(px, py, bus, childX, childTop))
      }
      cx += blockWidth(b) + GAP_X
    }

    const center = x + t.center
    t.card.x = center - t.card.w / 2
    t.card.y = rowY[t.depth]
    cards.push(t.card)
    for (const link of links) edges.push(link(center, t.card.y + t.card.h))
  }

  let x = MARGIN
  for (const t of trees) {
    place(t, x)
    x += t.width + GAP_X * 2
  }

  const right = Math.max(CARD_MIN_W, ...cards.map((c) => c.x + c.w))
  const bottom = Math.max(0, ...cards.map((c) => c.y + c.h))
  return { width: Math.ceil(right + MARGIN), height: Math.ceil(bottom + MARGIN), cards, edges }
}

function blockWidth(b: Tree | Card[][]): number {
  return Array.isArray(b) ? b.length * (STACK_INDENT + b[0][0].w) + (b.length - 1) * GAP_X : b.width
}

/** Down from (px, py), along the bus to x, down to y, then optionally right to endX. */
function elbow(px: number, py: number, bus: number, x: number, y: number, endX?: number): string {
  const dx = x - px
  const r = Math.min(RADIUS, Math.abs(dx) / 2)
  const s = Math.sign(dx)
  let d = `M${px} ${py}`
  if (r < 0.5) d += `V${endX === undefined ? y : y - RADIUS}`
  else {
    d += `V${bus - r}Q${px} ${bus} ${px + s * r} ${bus}H${x - s * r}Q${x} ${bus} ${x} ${bus + r}`
    d += `V${endX === undefined ? y : y - RADIUS}`
  }
  if (endX !== undefined) d += `Q${x} ${y} ${x + RADIUS} ${y}H${endX}`
  return d
}
