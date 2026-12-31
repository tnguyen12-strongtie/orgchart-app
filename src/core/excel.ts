import type { CellValue } from 'exceljs'
import { joinEmailDate, splitEmailDate } from './dates'
import { emptyNode, type Level, type OrgFile, type OrgNode } from './types'

const COL = {
  id: 'Employee ID',
  name: 'Name',
  supervisor: 'Supervisor ID',
  title: 'Title',
  department: 'Division - Team',
  associate: 'Associate Type',
  divider: 'Blank 1 - divider',
  service: 'Service',
  emailDate: 'Email - Start Date',
  note: 'Note',
  image: 'Image',
  level: 'Level',
} as const

const REQUIRED = [COL.id, COL.name, COL.supervisor]
const KNOWN = new Set<string>(Object.values(COL))
const LEVELS: Level[] = ['director', 'manager', 'lead', 'staff']
const DIVIDER = '_'.repeat(28)

export const DEFAULT_HEADERS: string[] = [
  COL.id, COL.name, COL.supervisor, COL.title, COL.department, COL.associate, COL.divider,
  'Blank 2', COL.service, COL.emailDate, COL.note, COL.image, 'Blank 3', 'Blank 4', 'Custom (1)',
]

async function newWorkbook() {
  const mod = await import('exceljs')
  const ExcelJS = mod.default ?? mod
  return new ExcelJS.Workbook()
}

function cellText(v: CellValue): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v !== 'object') return String(v)
  if ('richText' in v) return v.richText.map((r) => r.text).join('')
  if ('hyperlink' in v) return cellText(v.text as CellValue)
  if ('result' in v) return cellText(v.result as CellValue)
  return ''
}

const canonical = (h: string) =>
  Object.values(COL).find((c) => c.toLowerCase() === h.trim().toLowerCase()) ?? h.trim()

const stripLabel = (text: string, label: string) =>
  text.replace(new RegExp(`^\\s*${label}\\s*:\\s*`, 'i'), '').trim()

export async function readOrgFile(data: ArrayBuffer, fileName: string): Promise<OrgFile> {
  const wb = await newWorkbook()
  try {
    await wb.xlsx.load(data)
  } catch {
    throw new Error('Không đọc được file. Hãy dùng file Excel dạng .xlsx.')
  }

  // The header is not always on the first sheet or the first row.
  for (const ws of wb.worksheets) {
    for (let r = 1; r <= Math.min(ws.rowCount, 10); r++) {
      const headers: string[] = []
      ws.getRow(r).eachCell({ includeEmpty: true }, (c, i) => {
        headers[i - 1] = canonical(cellText(c.value))
      })
      if (!REQUIRED.every((h) => headers.includes(h))) continue

      const nodes: OrgNode[] = []
      for (let i = r + 1; i <= ws.rowCount; i++) {
        const row = ws.getRow(i)
        const values: Record<string, string> = {}
        headers.forEach((h, c) => {
          if (h && !(h in values)) values[h] = cellText(row.getCell(c + 1).value).normalize('NFC').trim()
        })
        if (Object.values(values).some(Boolean)) nodes.push(toNode(values))
      }
      if (!nodes.length) throw new Error('File không có dòng dữ liệu nào.')
      return { fileName, sheetName: ws.name, headers: [...new Set(headers.filter(Boolean))], nodes }
    }
  }
  throw new Error(`Không tìm thấy đủ các cột bắt buộc: ${REQUIRED.join(', ')}.`)
}

function toNode(v: Record<string, string>): OrgNode {
  const get = (c: string) => v[c] ?? ''
  const isGroup = ![COL.title, COL.emailDate, COL.image, COL.divider].some(get)
  const level = get(COL.level).toLowerCase() as Level
  return emptyNode({
    kind: isGroup ? 'group' : 'person',
    id: get(COL.id),
    name: get(COL.name),
    supervisorId: get(COL.supervisor),
    title: stripLabel(get(COL.title), 'Title'),
    department: get(COL.department),
    associateType: get(COL.associate),
    service: stripLabel(get(COL.service), 'Service'),
    ...splitEmailDate(get(COL.emailDate)),
    note: get(COL.note),
    image: get(COL.image),
    level: LEVELS.includes(level) ? level : '',
    extra: Object.fromEntries(Object.entries(v).filter(([h, x]) => !KNOWN.has(h) && x)),
  })
}

/** Plain integers go back as numbers, as they were in the source file. */
const idCell = (id: string) => (/^[1-9]\d{0,14}$/.test(id) ? Number(id) : id)

export async function writeOrgFile(file: OrgFile): Promise<ArrayBuffer> {
  const wb = await newWorkbook()
  const ws = wb.addWorksheet(file.sheetName || 'Orgchart')
  const headers = [...file.headers]
  // A file may lack optional columns that the user has since filled in.
  const need = (h: string, used: boolean) => used && !headers.includes(h) && headers.push(h)

  const rows = file.nodes.map((n) => {
    const person = n.kind === 'person'
    const row: Record<string, string | number> = {
      ...n.extra,
      [COL.id]: idCell(n.id),
      [COL.name]: n.name,
      [COL.supervisor]: idCell(n.supervisorId),
      [COL.title]: n.title && `Title: ${n.title}`,
      [COL.department]: n.department,
      [COL.associate]: n.associateType,
      [COL.divider]: person ? DIVIDER : '',
      [COL.service]: n.service && `Service: ${n.service}`,
      [COL.emailDate]: joinEmailDate(n.username, n.startDate),
      [COL.note]: n.note,
      [COL.image]: n.image,
      [COL.level]: n.level,
    }
    for (const [h, x] of Object.entries(row)) need(h, x !== '')
    return row
  })

  ws.addRow(headers).font = { bold: true }
  for (const row of rows) ws.addRow(headers.map((h) => (row[h] === '' ? null : (row[h] ?? null))))
  ws.columns.forEach((c, i) => (c.width = headers[i].startsWith('Blank') ? 12 : 24))
  ws.views = [{ state: 'frozen', ySplit: 1 }]
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}
