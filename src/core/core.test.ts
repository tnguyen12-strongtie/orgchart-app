import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { joinEmailDate, splitEmailDate } from './dates'
import { descendants, matchPhoto, moveNode, removeNode, renameId } from './edit'
import { DEFAULT_HEADERS, readOrgFile, writeOrgFile } from './excel'
import { layoutChart, type Card, type ChartOptions, type Layout, type Measure } from './layout'
import { sampleFile } from './sample'
import { emptyNode, levelOf, type OrgNode } from './types'
import { validate } from './validate'

const measure: Measure = (t, size, bold) => t.length * size * (bold ? 0.56 : 0.5)
const OPTS: ChartOptions = { showGroups: true, stackStaff: true, staffService: true }
const node = (id: string, supervisorId: string, patch: Partial<OrgNode> = {}) =>
  emptyNode({ uid: id, id, supervisorId, name: id, title: 'Engineer', ...patch })

async function workbook(rows: unknown[][]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook()
  wb.addWorksheet('PD').addRows(rows)
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}

describe('email - start date', () => {
  it.each([
    ['user11 - Feb 3, 2001', 'user11', '2001-02-03'],
    ['userb - July 9, 2002', 'userb', '2002-07-09'],
    ['userc -  Jun 5, 2003', 'userc', '2003-06-05'],
    ['userd- Dec 7, 2004', 'userd', '2004-12-07'],
    ['a-b - Mar 9, 2005', 'a-b', '2005-03-09'],
    ['someone', 'someone', ''],
    ['x - Feb 31, 2023', 'x', 'Feb 31, 2023'],
    ['x - soon', 'x', 'soon'],
  ])('reads %j', (text, username, startDate) => {
    expect(splitEmailDate(text)).toEqual({ username, startDate })
  })
  it('writes the usual format', () => {
    expect(joinEmailDate('userd', '2004-12-07')).toBe('userd - Dec 7, 2004')
  })
})

describe('Excel', () => {
  const D = '_'.repeat(28)
  const rows = [
    DEFAULT_HEADERS,
    ['H1', 'Ánh', 33, 'Title: Service Manager, PD', 'PD', null, D, null, 'Service: SOS', 'anh - Mar 9, 2005', null, 'https://x.test/a', null, null, 'keep me'],
    ['G1', 'SME 1', 'H1'],
    [],
    ['H2', 'Bình', 'G1', 'Engineering Coordinator', 'SME 1', 'PROBATION', D, null, null, 'binh - Apr 6, 2006'],
  ]

  it('reads people, groups and unused columns', async () => {
    const f = await readOrgFile(await workbook(rows), 'a.xlsx')
    expect(f.nodes.map((n) => [n.kind, n.id, n.supervisorId, n.title])).toEqual([
      ['person', 'H1', '33', 'Service Manager, PD'],
      ['group', 'G1', 'H1', ''],
      ['person', 'H2', 'G1', 'Engineering Coordinator'],
    ])
    expect(f.nodes[0].service).toBe('SOS')
    expect(f.nodes[0].extra).toEqual({ 'Custom (1)': 'keep me' })
  })

  it('survives a round trip, including a new person with no title and a level override', async () => {
    const f = await readOrgFile(await workbook(rows), 'a.xlsx')
    f.nodes.push(node('N1', 'H1', { title: '', level: 'lead', image: 'data:image/jpeg;base64,AAAA' }))
    const again = await readOrgFile(await writeOrgFile(f), 'a.xlsx')
    const strip = (ns: OrgNode[]) => ns.map((n) => ({ ...n, uid: '' }))
    expect(strip(again.nodes)).toEqual(strip(f.nodes))
    expect(again.headers).toEqual([...DEFAULT_HEADERS, 'Level'])
  })

  it('writes numeric IDs back as numbers', async () => {
    const f = await readOrgFile(await workbook(rows), 'a.xlsx')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await writeOrgFile(f))
    expect(wb.worksheets[0].getCell('C2').value).toBe(33)
  })

  it('explains a file it cannot use', async () => {
    await expect(readOrgFile(await workbook([['Foo'], ['bar']]), 'a.xlsx')).rejects.toThrow('Employee ID')
    await expect(readOrgFile(new TextEncoder().encode('nope').buffer as ArrayBuffer, 'a.xlsx')).rejects.toThrow('.xlsx')
  })
})

describe('editing', () => {
  const nodes = [node('A', ''), node('B', 'A'), node('C', 'B'), node('D', 'B')]
  it('renames an ID together with its reports', () => {
    expect(renameId(nodes, 'B', 'Z')!.map((n) => n.supervisorId)).toEqual(['', 'A', 'Z', 'Z'])
    expect(renameId(nodes, 'B', 'A')).toBeNull()
    expect(renameId(nodes, 'B', ' ')).toBeNull()
  })
  it('moves reports up when someone is removed', () => {
    expect(removeNode(nodes, 'B').map((n) => [n.id, n.supervisorId])).toEqual([['A', ''], ['C', 'A'], ['D', 'A']])
  })
  it('reorders siblings only', () => {
    const list = [node('A', ''), node('B', 'A'), node('X', 'B'), node('C', 'A'), node('D', 'A')]
    const ids = (ns: OrgNode[]) => ns.map((n) => n.id).join('')
    expect(ids(moveNode(list, 'D', -1))).toBe('ABXDC')
    expect(ids(moveNode(list, 'B', 1))).toBe('ACXBD')
    expect(moveNode(list, 'B', -1)).toBe(list)
    expect(moveNode(list, 'A', 1)).toBe(list)
  })
  it('finds everyone below a node, even in a loop', () => {
    expect([...descendants(nodes, 'A')].sort()).toEqual(['B', 'C', 'D'])
    expect(descendants([node('A', 'B'), node('B', 'A')], 'A').has('B')).toBe(true)
  })
  it('matches photos by username, ID or unique name', () => {
    const people = [
      node('H1', '', { name: 'Đỗ Hải Đăng', username: 'dang.do' }),
      node('H2', '', { name: 'An Lê' }),
      node('H3', '', { name: 'An Lê' }),
    ]
    expect(matchPhoto(people, 'Dang.Do.JPG')?.id).toBe('H1')
    expect(matchPhoto(people, 'do hai dang.png')?.id).toBe('H1')
    expect(matchPhoto(people, 'h2.png')?.id).toBe('H2')
    expect(matchPhoto(people, 'an le.png')).toBeNull()
  })
})

describe('validation', () => {
  it('reports broken data', () => {
    const text = validate([
      node('A', '33'),
      node('B', 'A', { startDate: 'soon' }),
      node('C', 'A', { uid: 'c2', id: 'B', name: 'Trùng' }),
      node('X', 'Y'), node('Y', 'X'), node('W', 'X'),
      node('S', 'A', { service: 'FEAÃƒÂ¢' }),
    ]).map((i) => i.message).join('\n')
    expect(text).toContain('không có quản lý ID "33"')
    expect(text).toContain('"soon"')
    expect(text).toContain('bị trùng')
    expect(text.match(/lặp vòng/g)).toHaveLength(1)
    expect(text).not.toMatch(/^W:/m)
    expect(text).toContain('lỗi mã hóa')
  })
  it('accepts Vietnamese capitals and the sample', () => {
    expect(validate([node('A', '', { name: 'LÃ VĂN ÂN', title: 'ĐÃ, Ân' })])).toEqual([])
    expect(validate(sampleFile().nodes)).toEqual([])
  })
})

describe('layout', () => {
  const overlaps = ({ cards }: Layout) =>
    cards.flatMap((a, i) => cards.slice(i + 1).filter((b) =>
      a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))
  const byId = (l: Layout): Record<string, Card> => Object.fromEntries(l.cards.map((c) => [c.node.id, c]))

  it('derives levels from titles', () => {
    const level = (title: string) => levelOf(node('A', '', { title }))
    expect(level('Division Manager, Division 1')).toBe('manager')
    expect(level('Team Lead, Product Management')).toBe('lead')
    expect(level('Product Management Coordinator')).toBe('staff')
    expect(level('Director, Sales')).toBe('director')
  })

  it('lines up a lead who reports to a senior manager with the other leads', () => {
    const c = byId(layoutChart(sampleFile().nodes, OPTS, measure))
    expect(c.E04.y).toBe(c.E06.y)
    expect(c.E04.y).toBeGreaterThan(c.E03.y)
    expect(c.E03.y).toBe(c.E05.y)
  })

  it('draws every person once without overlaps, whatever the options', () => {
    const { nodes } = sampleFile()
    const many = [...nodes, ...Array.from({ length: 21 }, (_, i) => node(`S${i}`, 'E06'))]
    for (const showGroups of [true, false])
      for (const stackStaff of [true, false])
        for (const staffService of [true, false]) {
          const l = layoutChart(many, { showGroups, stackStaff, staffService }, measure)
          expect(overlaps(l)).toEqual([])
          expect(l.cards).toHaveLength(many.filter((n) => showGroups || n.kind === 'person').length)
          expect(new Set(l.cards).size).toBe(l.cards.length)
          for (const c of l.cards) {
            expect(c.x).toBeGreaterThanOrEqual(0)
            expect(c.x + c.w).toBeLessThanOrEqual(l.width)
            expect(c.y + c.h).toBeLessThanOrEqual(l.height)
          }
        }
  })

  it('does not stretch group labels because of a single card in the same row', () => {
    const base = sampleFile().nodes
    const y = (nodes: OrgNode[]) => byId(layoutChart(nodes, OPTS, measure)).E10.y
    expect(y([...base, node('S1', 'E06')])).toBe(y(base))
  })

  it('shows the service of staff only', () => {
    const l = layoutChart([
      node('M', '', { title: 'Service Manager', service: 'SOS' }),
      node('L', 'M', { title: 'Team Lead', service: 'SOS' }),
      node('S', 'L', { service: 'SOS' }),
    ], OPTS, measure)
    const has = (id: string) => byId(l)[id].lines.some((t) => t.text.startsWith('Service: '))
    expect([has('M'), has('L'), has('S')]).toEqual([false, false, true])
  })

  it('widens a card for its title and keeps a column even', () => {
    const l = layoutChart([
      node('M', '', { title: 'Service Manager, Product Dev' }),
      node('S1', 'M'), node('S2', 'M', { title: 'Product Management Coordinator 12' }),
    ], OPTS, measure)
    const c = byId(l)
    expect(c.M.lines.some((t) => t.text === 'Title: Service Manager, Product Dev')).toBe(true)
    expect(c.S1.w).toBe(c.S2.w)
    expect(c.S1.w).toBeGreaterThan(230)
  })

  it('never overlaps, for many random trees', () => {
    let seed = 7
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    const titles = ['Engineer', 'Team Lead, R&D', 'Service Manager, Structural Engineering', 'Product Management Coordinator']
    for (let k = 0; k < 150; k++) {
      const nodes = Array.from({ length: 3 + rnd(30) }, (_, i) =>
        node(`N${i}`, i ? `N${rnd(i)}` : '', { kind: rnd(4) ? 'person' : 'group', title: titles[rnd(4)] }))
      const l = layoutChart(nodes, OPTS, measure)
      expect(l.cards).toHaveLength(nodes.length)
      expect(overlaps(l)).toEqual([])
      expect(Math.min(...l.cards.map((c) => c.x))).toBeGreaterThanOrEqual(39.9)
    }
  })

  it('still draws everyone when the data is broken', () => {
    const l = layoutChart([node('X', 'Y'), node('Y', 'X'), node('W', 'X'), node('', ''), node('Z', 'gone')], OPTS, measure)
    expect(l.cards).toHaveLength(5)
    expect(overlaps(l)).toEqual([])
    expect(layoutChart([], OPTS, measure).cards).toEqual([])
  })

  it('keeps text inside the card', () => {
    const l = layoutChart([node('A', '', { name: 'W'.repeat(60), title: 'Very long title '.repeat(12) })], OPTS, measure)
    const [card] = l.cards
    for (const t of card.lines) {
      expect(t.x + measure(t.text, t.size, t.bold)).toBeLessThanOrEqual(card.w)
      expect(t.y).toBeLessThan(card.h)
    }
  })
})
