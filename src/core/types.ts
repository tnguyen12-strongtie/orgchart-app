export type Level = 'director' | 'manager' | 'lead' | 'staff'

export interface OrgNode {
  /** Internal key. Employee IDs can be missing or duplicated in a file, this cannot. */
  uid: string
  kind: 'person' | 'group'
  id: string
  supervisorId: string
  name: string
  title: string
  department: string
  associateType: string
  service: string
  username: string
  /** yyyy-mm-dd, or the original text when it could not be read as a date. */
  startDate: string
  note: string
  /** http(s) URL or data URL. */
  image: string
  /** Empty means "derive it from the title". */
  level: Level | ''
  /** Columns the app does not use, kept so that exporting loses nothing. */
  extra: Record<string, string>
}

export interface OrgFile {
  fileName: string
  sheetName: string
  headers: string[]
  nodes: OrgNode[]
}

export const LEVEL_LABEL: Record<Level, string> = {
  director: 'Director',
  manager: 'Manager',
  lead: 'Lead',
  staff: 'Nhân viên',
}

export function emptyNode(patch: Partial<OrgNode> = {}): OrgNode {
  return {
    uid: crypto.randomUUID(),
    kind: 'person',
    id: '',
    supervisorId: '',
    name: '',
    title: '',
    department: '',
    associateType: '',
    service: '',
    username: '',
    startDate: '',
    note: '',
    image: '',
    level: '',
    extra: {},
    ...patch,
  }
}

export function levelOf(node: OrgNode): Level {
  if (node.level) return node.level
  const t = node.title.toLowerCase()
  if (/\b(director|president|chief|vp|head)\b/.test(t)) return 'director'
  if (/\bmanager\b/.test(t)) return 'manager'
  if (/\b(lead|leader|supervisor)\b/.test(t)) return 'lead'
  return 'staff'
}
