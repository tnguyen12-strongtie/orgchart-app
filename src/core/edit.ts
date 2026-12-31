import { emptyNode, type OrgNode } from './types'

/** First node wins when an ID is duplicated; validation reports the duplicate. */
export function indexById(nodes: OrgNode[]): Map<string, OrgNode> {
  const map = new Map<string, OrgNode>()
  for (const n of nodes) if (n.id && !map.has(n.id)) map.set(n.id, n)
  return map
}

export function childrenByParent(nodes: OrgNode[]): { roots: OrgNode[]; children: Map<string, OrgNode[]> } {
  const byId = indexById(nodes)
  const children = new Map<string, OrgNode[]>()
  const roots: OrgNode[] = []
  for (const n of nodes) {
    const parent = byId.get(n.supervisorId)
    if (!parent) roots.push(n)
    else children.set(parent.uid, [...(children.get(parent.uid) ?? []), n])
  }
  return { roots, children }
}

export function descendants(nodes: OrgNode[], uid: string): Set<string> {
  const { children } = childrenByParent(nodes)
  const seen = new Set<string>()
  const visit = (u: string) => {
    for (const c of children.get(u) ?? []) {
      if (seen.has(c.uid)) continue
      seen.add(c.uid)
      visit(c.uid)
    }
  }
  visit(uid)
  return seen
}

export function updateNode(nodes: OrgNode[], uid: string, patch: Partial<OrgNode>): OrgNode[] {
  return nodes.map((n) => (n.uid === uid ? { ...n, ...patch } : n))
}

/** Changes an ID and keeps the reports attached. Returns null when the ID is empty or taken. */
export function renameId(nodes: OrgNode[], uid: string, nextId: string): OrgNode[] | null {
  const id = nextId.trim()
  if (!id || nodes.some((n) => n.uid !== uid && n.id === id)) return null
  const old = nodes.find((n) => n.uid === uid)
  if (!old) return null
  const ownsReports = old.id !== '' && indexById(nodes).get(old.id)?.uid === uid
  return nodes.map((n) => {
    const next = n.uid === uid ? { ...n, id } : n
    return ownsReports && n.supervisorId === old.id ? { ...next, supervisorId: id } : next
  })
}

/** The nodes under the same supervisor, in drawing order. */
export function siblings(nodes: OrgNode[], uid: string): OrgNode[] {
  const { roots, children } = childrenByParent(nodes)
  return [roots, ...children.values()].find((list) => list.some((n) => n.uid === uid)) ?? []
}

/** Swaps a node with the sibling before (-1) or after (1) it. File order is drawing order. */
export function moveNode(nodes: OrgNode[], uid: string, step: -1 | 1): OrgNode[] {
  const list = siblings(nodes, uid)
  const i = list.findIndex((n) => n.uid === uid)
  const other = list[i + step]
  if (i < 0 || !other) return nodes
  return nodes.map((n) => (n === list[i] ? other : n === other ? list[i] : n))
}

/** Removes a node and moves its direct reports up to its supervisor. */
export function removeNode(nodes: OrgNode[], uid: string): OrgNode[] {
  const gone = nodes.find((n) => n.uid === uid)
  if (!gone) return nodes
  const ownsReports = gone.id !== '' && indexById(nodes).get(gone.id)?.uid === uid
  return nodes
    .filter((n) => n.uid !== uid)
    .map((n) => (ownsReports && n.supervisorId === gone.id ? { ...n, supervisorId: gone.supervisorId } : n))
}

export function addNode(
  nodes: OrgNode[],
  parent: OrgNode | undefined,
  kind: OrgNode['kind'],
): { nodes: OrgNode[]; uid: string } {
  const taken = new Set(nodes.map((n) => n.id))
  let i = 1
  while (taken.has(`NEW-${i}`)) i++
  const node = emptyNode({
    kind,
    id: `NEW-${i}`,
    supervisorId: parent?.id ?? '',
    name: kind === 'group' ? 'Nhóm mới' : 'Người mới',
    department: kind === 'person' ? (parent?.department ?? '') : '',
  })
  return { nodes: [...nodes, node], uid: node.uid }
}

const key = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '')

/** Finds whose photo a file is from its name: username, employee ID, or an unambiguous full name. */
export function matchPhoto(nodes: OrgNode[], fileName: string): OrgNode | null {
  const k = key(fileName.replace(/\.[^.]+$/, ''))
  if (!k) return null
  const people = nodes.filter((n) => n.kind === 'person')
  for (const field of ['username', 'id', 'name'] as const) {
    const hits = people.filter((n) => key(n[field]) === k)
    if (hits.length === 1) return hits[0]
  }
  return null
}
