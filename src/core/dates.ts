const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/

function iso(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day))
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null
  return d.toISOString().slice(0, 10)
}

/** Reads "Feb 3, 2001", "July 9, 2002" or "2001-02-03". Returns null for anything else. */
export function parseDate(text: string): string | null {
  const t = text.trim()
  const i = ISO.exec(t)
  if (i) return iso(+i[1], +i[2], +i[3])
  const m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(t)
  if (!m) return null
  const month = MONTHS.indexOf(m[1][0].toUpperCase() + m[1].slice(1, 3).toLowerCase())
  return month < 0 ? null : iso(+m[3], month + 1, +m[2])
}

export const isIsoDate = (text: string) => ISO.test(text) && parseDate(text) !== null

/** "2001-02-03" -> "Feb 3, 2001". Text that is not a date is returned as is. */
export function formatDate(text: string): string {
  if (!isIsoDate(text)) return text
  const [y, m, d] = text.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}, ${y}`
}

export function splitEmailDate(text: string): { username: string; startDate: string } {
  const t = text.trim()
  // The separator is not always " - ": files also contain "userd- Dec 7, 2004".
  const m = /^(.*?)\s*-\s*([A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})$/.exec(t)
  if (m) return { username: m[1].trim(), startDate: parseDate(m[2]) ?? m[2] }
  const at = t.indexOf(' - ')
  if (at >= 0) return { username: t.slice(0, at).trim(), startDate: t.slice(at + 3).trim() }
  return { username: t, startDate: '' }
}

export function joinEmailDate(username: string, startDate: string): string {
  return [username, formatDate(startDate)].filter(Boolean).join(' - ')
}
