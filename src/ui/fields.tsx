import { useEffect, useMemo, useState } from 'react'
import { isIsoDate } from '../core/dates'
import { descendants } from '../core/edit'
import { LEVEL_LABEL, levelOf, type Level, type OrgNode } from '../core/types'
import { useStore } from '../store'

type TextKey = 'name' | 'title' | 'department' | 'service' | 'username' | 'associateType' | 'note'

export function TextField({ node, field, label }: { node: OrgNode; field: TextKey; label: string }) {
  const update = useStore((s) => s.update)
  return (
    <input
      aria-label={label}
      value={node[field]}
      onChange={(e) => update(node.uid, { [field]: e.target.value.normalize('NFC') })}
    />
  )
}

/** Commits on blur: a half-typed ID could match someone else's and mix up their reports. */
export function IdField({ node }: { node: OrgNode }) {
  const rename = useStore((s) => s.rename)
  const [text, setText] = useState(node.id)
  const [rejected, setRejected] = useState(false)
  useEffect(() => {
    setText(node.id)
    setRejected(false)
  }, [node.id, node.uid])
  const commit = () => {
    if (text.trim() === node.id) return setText(node.id)
    setRejected(!rename(node.uid, text))
  }
  return (
    <>
      <input
        aria-label="Employee ID"
        aria-invalid={rejected}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {rejected && <small className="field-error">ID trống hoặc đã có người dùng. Vẫn giữ ID cũ "{node.id}".</small>}
    </>
  )
}

export function DateField({ node }: { node: OrgNode }) {
  const update = useStore((s) => s.update)
  // Unreadable dates stay visible as text next to the picker until one is chosen.
  const raw = node.startDate !== '' && !isIsoDate(node.startDate)
  return (
    <>
      <input
        type="date"
        aria-label="Ngày vào làm"
        value={raw ? '' : node.startDate}
        onChange={(e) => update(node.uid, { startDate: e.target.value })}
      />
      {raw && <small className="field-error">Trong file: "{node.startDate}"</small>}
    </>
  )
}

export function SupervisorField({ node }: { node: OrgNode }) {
  const nodes = useStore((s) => s.file!.nodes)
  const update = useStore((s) => s.update)
  const options = useMemo(() => {
    const below = descendants(nodes, node.uid)
    return nodes
      .filter((n) => n.id && n.uid !== node.uid && !below.has(n.uid))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [nodes, node.uid])
  const known = !node.supervisorId || options.some((n) => n.id === node.supervisorId)
  return (
    <select
      aria-label="Quản lý"
      value={node.supervisorId}
      onChange={(e) => update(node.uid, { supervisorId: e.target.value })}
    >
      <option value="">Không có (ở gốc)</option>
      {!known && <option value={node.supervisorId}>ID {node.supervisorId} (không hợp lệ)</option>}
      {options.map((n) => (
        <option key={n.uid} value={n.id}>
          {n.kind === 'group' ? `Nhóm: ${n.name}` : n.name} ({n.id})
        </option>
      ))}
    </select>
  )
}

export function LevelField({ node }: { node: OrgNode }) {
  const update = useStore((s) => s.update)
  const auto = LEVEL_LABEL[levelOf({ ...node, level: '' })]
  return (
    <select
      aria-label="Cấp bậc"
      value={node.level}
      onChange={(e) => update(node.uid, { level: e.target.value as Level | '' })}
    >
      <option value="">Theo title ({auto})</option>
      {Object.entries(LEVEL_LABEL).map(([k, v]) => (
        <option key={k} value={k}>{v}</option>
      ))}
    </select>
  )
}
