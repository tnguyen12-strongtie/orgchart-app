import { isIsoDate } from './dates'
import { childrenByParent, indexById } from './edit'
import type { OrgNode } from './types'

export interface Issue {
  uid: string
  severity: 'error' | 'warning'
  message: string
}

/** UTF-8 text that was decoded as Windows-1252, once or several times. */
const MOJIBAKE = /Ã[\u0080-\u00bfƒ‚„…†‡‰‹Š]|Â[\u0080-\u00bf]|â[€‚\u0080-\u009f]|\ufffd/

export function validate(nodes: OrgNode[]): Issue[] {
  const issues: Issue[] = []
  const byId = indexById(nodes)
  const add = (n: OrgNode, severity: Issue['severity'], message: string) =>
    issues.push({ uid: n.uid, severity, message })

  for (const n of nodes) {
    const who = n.name || n.id || 'Dòng không tên'
    if (!n.id) add(n, 'error', `${who}: thiếu Employee ID.`)
    else if (byId.get(n.id) !== n) add(n, 'error', `${who}: ID "${n.id}" bị trùng với ${byId.get(n.id)!.name}.`)
    if (!n.name) add(n, 'error', `${who}: thiếu tên.`)
    if (n.supervisorId && !byId.has(n.supervisorId))
      add(n, 'warning', `${who}: không có quản lý ID "${n.supervisorId}" trong file, nên đang nằm ở gốc.`)
    if (n.kind === 'person') {
      if (!n.title) add(n, 'warning', `${who}: thiếu title.`)
      if (n.startDate && !isIsoDate(n.startDate))
        add(n, 'warning', `${who}: không đọc được ngày vào làm "${n.startDate}".`)
    }
    if ([n.name, n.title, n.department, n.service].some((t) => MOJIBAKE.test(t)))
      add(n, 'warning', `${who}: có ký tự bị lỗi mã hóa.`)
  }

  for (const n of cycleBreakers(nodes)) add(n, 'error', `${n.name || n.id}: quan hệ quản lý bị lặp vòng.`)
  return issues.sort((a, b) => Number(a.severity === 'warning') - Number(b.severity === 'warning'))
}

/** One node for each group of nodes that report to each other in a loop. */
export function cycleBreakers(nodes: OrgNode[]): OrgNode[] {
  const { roots, children } = childrenByParent(nodes)
  const seen = new Set<string>()
  const visit = (n: OrgNode) => {
    if (seen.has(n.uid)) return
    seen.add(n.uid)
    children.get(n.uid)?.forEach(visit)
  }
  roots.forEach(visit)

  const byId = indexById(nodes)
  const breakers: OrgNode[] = []
  for (const n of nodes) {
    if (seen.has(n.uid)) continue
    // Walk up until a node repeats: that one is on the loop, not merely below it.
    const path = new Set<string>()
    let cur = n
    while (!path.has(cur.uid)) {
      path.add(cur.uid)
      cur = byId.get(cur.supervisorId)!
    }
    breakers.push(cur)
    visit(cur)
  }
  return breakers
}
