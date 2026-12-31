import type { ReactNode } from 'react'
import { siblings } from '../core/edit'
import type { Issue } from '../core/validate'
import type { OrgNode } from '../core/types'
import { toSquareJpeg, usePhotos } from '../photos'
import { useStore } from '../store'
import { DateField, IdField, LevelField, SupervisorField, TextField } from './fields'

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="row">
    <span>{label}</span>
    {children}
  </label>
)

export function SidePanel({ issues, onError }: { issues: Issue[]; onError: (m: string) => void }) {
  const node = useStore((s) => s.file!.nodes.find((n) => n.uid === s.selected))
  return (
    <aside className="panel">
      {node ? <Editor key={node.uid} node={node} issues={issues} onError={onError} /> : <Issues issues={issues} />}
    </aside>
  )
}

function Issues({ issues }: { issues: Issue[] }) {
  const { select, add } = useStore.getState()
  return (
    <>
      <h2>{issues.length ? `Cần kiểm tra (${issues.length})` : 'Dữ liệu ổn'}</h2>
      {issues.length === 0 && <p className="muted">Không tìm thấy lỗi nào.</p>}
      <ul className="issues">
        {issues.map((i, k) => (
          <li key={k}>
            <button className={`issue ${i.severity}`} onClick={() => select(i.uid)}>
              <b>{i.severity === 'error' ? 'Lỗi' : 'Lưu ý'}</b> {i.message}
            </button>
          </li>
        ))}
      </ul>
      <p className="muted">Bấm vào một card trên sơ đồ để sửa.</p>
      <button onClick={() => add(null, 'person')}>Thêm người ở gốc</button>
    </>
  )
}

function Editor({ node, issues, onError }: { node: OrgNode; issues: Issue[]; onError: (m: string) => void }) {
  const { select, add, remove, update, move } = useStore.getState()
  const nodes = useStore((s) => s.file!.nodes)
  const peers = siblings(nodes, node.uid)
  const position = peers.findIndex((n) => n.uid === node.uid)
  const photo = usePhotos((s) => s.photos[node.image])
  const mine = issues.filter((i) => i.uid === node.uid)
  const person = node.kind === 'person'

  const upload = async (file?: File) => {
    if (!file) return
    try {
      update(node.uid, { image: await toSquareJpeg(file) })
    } catch {
      onError(`Không đọc được ảnh "${file.name}".`)
    }
  }

  return (
    <>
      <header className="panel-head">
        <h2>{person ? 'Sửa thông tin' : 'Sửa nhóm'}</h2>
        <button onClick={() => select(null)}>Xong</button>
      </header>
      {mine.map((i, k) => <p key={k} className={`issue ${i.severity}`}>{i.message}</p>)}

      <Row label="Tên"><TextField node={node} field="name" label="Tên" /></Row>
      {person && (
        <>
          <Row label="Phòng ban / team"><TextField node={node} field="department" label="Phòng ban" /></Row>
          <Row label="Title"><TextField node={node} field="title" label="Title" /></Row>
        </>
      )}
      <Row label="Quản lý"><SupervisorField node={node} /></Row>
      <div className="row">
        <span>Thứ tự trong cùng quản lý: {position + 1}/{peers.length}</span>
        <div className="order">
          <button disabled={position <= 0} onClick={() => move(node.uid, -1)}>Chuyển lên trước</button>
          <button disabled={position >= peers.length - 1} onClick={() => move(node.uid, 1)}>Chuyển ra sau</button>
        </div>
      </div>
      {person && (
        <>
          <Row label="Cấp bậc (màu viền)"><LevelField node={node} /></Row>
          <Row label="Username"><TextField node={node} field="username" label="Username" /></Row>
          <Row label="Ngày vào làm"><DateField node={node} /></Row>
          <Row label="Service"><TextField node={node} field="service" label="Service" /></Row>
          <Row label="Associate type"><TextField node={node} field="associateType" label="Associate type" /></Row>
        </>
      )}
      <Row label="Employee ID"><IdField node={node} /></Row>

      {person && (
        <div className="photo-row">
          {photo?.status === 'ready' ? <img src={photo.data} alt="" /> : <div className="no-photo" />}
          <div>
            <label className="button">
              Đổi ảnh
              <input type="file" accept="image/*" hidden onChange={(e) => {
                void upload(e.target.files?.[0])
                e.target.value = ''
              }} />
            </label>
            {node.image && <button onClick={() => update(node.uid, { image: '' })}>Bỏ ảnh</button>}
            {photo?.status === 'error' && <small className="field-error">Không tải được ảnh từ link trong file.</small>}
          </div>
        </div>
      )}

      <div className="actions">
        <button onClick={() => add(node.uid, 'person')}>Thêm cấp dưới</button>
        <button onClick={() => add(node.uid, 'group')}>Thêm nhóm</button>
        <button className="danger" onClick={() => remove(node.uid)}>Xóa</button>
      </div>
      <p className="muted">Khi xóa, cấp dưới trực tiếp chuyển lên quản lý phía trên. Có thể hoàn tác.</p>
    </>
  )
}
