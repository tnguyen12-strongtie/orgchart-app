import { useCallback, useEffect, useMemo, useState } from 'react'
import { matchPhoto } from '../core/edit'
import { readOrgFile, writeOrgFile } from '../core/excel'
import { layoutChart } from '../core/layout'
import { sampleFile } from '../core/sample'
import { validate } from '../core/validate'
import { measureText } from '../fonts'
import { bodyPoints, chartToPdf, download, PAPER, type Paper } from '../pdf'
import { ensurePhotos, retryPhotos, toSquareJpeg, usePhotos } from '../photos'
import { useStore } from '../store'
import { ChartView } from './ChartView'
import { DataTable } from './DataTable'
import { SidePanel } from './SidePanel'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function App() {
  const hasFile = useStore((s) => s.file !== null)
  const [notice, setNotice] = useState('')

  const openFile = useCallback(async (file?: File) => {
    if (!file) return
    const { dirty, open } = useStore.getState()
    if (dirty && !confirm('Mở file mới sẽ bỏ các thay đổi chưa lưu ra Excel. Tiếp tục?')) return
    try {
      open(await readOrgFile(await file.arrayBuffer(), file.name))
      setNotice('')
    } catch (e) {
      setNotice(message(e))
    }
  }, [])

  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void openFile(e.dataTransfer.files[0])
      }}
    >
      {hasFile ? <Workspace openFile={openFile} setNotice={setNotice} /> : <Welcome openFile={openFile} />}
      {notice && (
        <div className="notice" role="alert">
          <span>{notice}</span>
          <button onClick={() => setNotice('')}>Đóng</button>
        </div>
      )}
    </div>
  )
}

type OpenFile = (file?: File) => Promise<void>

function FileButton({ openFile, children, className = 'button' }: { openFile: OpenFile; children: string; className?: string }) {
  return (
    <label className={className}>
      {children}
      <input type="file" accept=".xlsx" hidden onChange={(e) => {
        void openFile(e.target.files?.[0])
        e.target.value = ''
      }} />
    </label>
  )
}

function Welcome({ openFile }: { openFile: OpenFile }) {
  const open = useStore((s) => s.open)
  return (
    <main className="welcome">
      <h1>Tạo orgchart từ Excel</h1>
      <p>Kéo file .xlsx vào đây, xem và sửa sơ đồ, rồi xuất PDF.</p>
      <div className="welcome-actions">
        <FileButton openFile={openFile} className="button primary">Chọn file Excel</FileButton>
        <button onClick={() => open(sampleFile())}>Thử với dữ liệu mẫu</button>
      </div>
      <p className="muted">
        Cần có các cột <code>Employee ID</code>, <code>Name</code> và <code>Supervisor ID</code>. File được xử lý
        ngay trên máy bạn và không được tải lên máy chủ nào.
      </p>
    </main>
  )
}

function Workspace({ openFile, setNotice }: { openFile: OpenFile; setNotice: (m: string) => void }) {
  const file = useStore((s) => s.file!)
  const options = useStore((s) => s.options)
  const dirty = useStore((s) => s.dirty)
  const draftSaved = useStore((s) => s.draftSaved)
  const canUndo = useStore((s) => s.past.length > 0)
  const canRedo = useStore((s) => s.future.length > 0)
  const { setOptions, undo, redo, close, markSaved, setPhotos } = useStore.getState()
  const [tab, setTab] = useState<'chart' | 'table'>('chart')
  const [paper, setPaper] = useState<Paper>('fit')
  const [busy, setBusy] = useState(false)

  const layout = useMemo(() => layoutChart(file.nodes, options, measureText), [file.nodes, options])
  const issues = useMemo(() => validate(file.nodes), [file.nodes])
  const images = useMemo(() => file.nodes.map((n) => n.image).filter(Boolean), [file.nodes])
  const failedPhotos = usePhotos((s) => images.filter((src) => s.photos[src]?.status === 'error').length)
  const baseName = file.fileName.replace(/(\.csv)?\.xlsx$/i, '')
  const points = bodyPoints(layout, paper)

  useEffect(() => void ensurePhotos(images), [images])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  const run = async (job: () => Promise<void>) => {
    setBusy(true)
    try {
      await job()
    } catch (e) {
      setNotice(`Không hoàn tất được: ${message(e)}`)
    } finally {
      setBusy(false)
    }
  }

  const exportPdf = () => run(async () => {
    await ensurePhotos(images)
    download(await chartToPdf(layout, paper, baseName), `${baseName}.pdf`)
  })

  const exportExcel = () => run(async () => {
    download(new Blob([await writeOrgFile(file)], { type: XLSX }), `${baseName} - edited.xlsx`)
    markSaved()
  })

  const importPhotos = (files: File[]) => run(async () => {
    const photos = new Map<string, string>()
    const skipped: string[] = []
    for (const f of files) {
      const node = matchPhoto(file.nodes, f.name)
      const data = node && (await toSquareJpeg(f).catch(() => null))
      if (node && data) photos.set(node.uid, data)
      else skipped.push(f.name)
    }
    if (photos.size) setPhotos(photos)
    setNotice(
      `Đã gắn ${photos.size} ảnh.` +
      (skipped.length ? ` Không khớp hoặc không đọc được: ${skipped.join(', ')}. Hãy đặt tên ảnh theo username.` : ''),
    )
  })

  return (
    <>
      <header className="toolbar">
        <strong className="file-name" title={file.fileName}>{baseName}</strong>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'chart'} onClick={() => setTab('chart')}>Sơ đồ</button>
          <button role="tab" aria-selected={tab === 'table'} onClick={() => setTab('table')}>Bảng dữ liệu</button>
        </div>
        <button disabled={!canUndo} onClick={undo}>Hoàn tác</button>
        <button disabled={!canRedo} onClick={redo}>Làm lại</button>
        <span className="spacer" />
        <FileButton openFile={openFile}>Mở file khác</FileButton>
        <label className="button">
          Thêm ảnh
          <input type="file" accept="image/*" multiple hidden onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            if (files.length) void importPhotos(files)
          }} />
        </label>
        <button disabled={busy} onClick={exportExcel}>Tải Excel{dirty ? ' (có thay đổi)' : ''}</button>
        <select aria-label="Khổ giấy" value={paper} onChange={(e) => setPaper(e.target.value as Paper)}>
          {Object.keys(PAPER).map((p) => <option key={p} value={p}>{p === 'fit' ? 'Vừa sơ đồ' : p}</option>)}
        </select>
        <button className="primary" disabled={busy} onClick={exportPdf}>{busy ? 'Đang xử lý…' : 'Xuất PDF'}</button>
      </header>

      <div className="subbar">
        <label><input type="checkbox" checked={options.showGroups} onChange={(e) => setOptions({ showGroups: e.target.checked })} /> Hiện nhóm</label>
        <label><input type="checkbox" checked={options.stackStaff} onChange={(e) => setOptions({ stackStaff: e.target.checked })} /> Xếp nhân viên theo cột</label>
        <label><input type="checkbox" checked={options.staffService} onChange={(e) => setOptions({ staffService: e.target.checked })} /> Hiện service của nhân viên</label>
        {failedPhotos > 0 && (
          <span className="warn">{failedPhotos} ảnh không tải được. <button className="link" onClick={retryPhotos}>Thử lại</button></span>
        )}
        {points < 5 && <span className="warn">Chữ trên khổ {paper} chỉ khoảng {points.toFixed(1)} pt, khó đọc khi in. Nên chọn khổ lớn hơn.</span>}
        {!draftSaved && <span className="warn">Trình duyệt không lưu được bản nháp. Hãy tải Excel trước khi refresh.</span>}
        <span className="spacer" />
        <button className="link" onClick={() => {
          if (!dirty || confirm('Đóng file và xóa các thay đổi chưa lưu ra Excel?')) close()
        }}>Đóng và xóa dữ liệu</button>
      </div>

      <div className="body">
        {tab === 'chart' ? (
          <>
            <ChartView layout={layout} />
            <SidePanel issues={issues} onError={setNotice} />
          </>
        ) : <DataTable />}
      </div>
    </>
  )
}
