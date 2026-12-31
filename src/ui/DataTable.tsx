import { memo } from 'react'
import type { OrgNode } from '../core/types'
import { useStore } from '../store'
import { DateField, IdField, LevelField, SupervisorField, TextField } from './fields'

export function DataTable() {
  const nodes = useStore((s) => s.file!.nodes)
  const add = useStore((s) => s.add)
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Tên</th><th>Phòng ban / team</th><th>Title</th><th>Quản lý</th><th>Cấp bậc</th>
            <th>Username</th><th>Ngày vào làm</th><th>Service</th><th>Employee ID</th><th />
          </tr>
        </thead>
        <tbody>{nodes.map((n) => <Row key={n.uid} node={n} />)}</tbody>
      </table>
      <div className="table-actions">
        <button onClick={() => add(null, 'person')}>Thêm người</button>
        <button onClick={() => add(null, 'group')}>Thêm nhóm</button>
      </div>
    </div>
  )
}

const Row = memo(function Row({ node }: { node: OrgNode }) {
  const remove = useStore((s) => s.remove)
  const person = node.kind === 'person'
  return (
    <tr className={person ? '' : 'group'}>
      <td><TextField node={node} field="name" label="Tên" /></td>
      <td>{person ? <TextField node={node} field="department" label="Phòng ban" /> : <span className="muted">Nhóm</span>}</td>
      <td>{person && <TextField node={node} field="title" label="Title" />}</td>
      <td><SupervisorField node={node} /></td>
      <td>{person && <LevelField node={node} />}</td>
      <td>{person && <TextField node={node} field="username" label="Username" />}</td>
      <td>{person && <DateField node={node} />}</td>
      <td>{person && <TextField node={node} field="service" label="Service" />}</td>
      <td><IdField node={node} /></td>
      <td><button className="danger" onClick={() => remove(node.uid)}>Xóa</button></td>
    </tr>
  )
})
