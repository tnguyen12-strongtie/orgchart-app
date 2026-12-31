import { create } from 'zustand'
import { addNode, moveNode, removeNode, renameId, updateNode } from './core/edit'
import type { ChartOptions } from './core/layout'
import type { OrgFile, OrgNode } from './core/types'

const DRAFT_KEY = 'orgchart-draft'
const HISTORY_LIMIT = 100

interface State {
  file: OrgFile | null
  options: ChartOptions
  selected: string | null
  past: OrgNode[][]
  future: OrgNode[][]
  /** There are edits that have not been saved to an Excel file. */
  dirty: boolean
  /** False when the browser refused to keep the draft. */
  draftSaved: boolean

  open: (file: OrgFile) => void
  close: () => void
  select: (uid: string | null) => void
  setOptions: (patch: Partial<ChartOptions>) => void
  update: (uid: string, patch: Partial<OrgNode>) => void
  /** Returns false when the ID is empty or already used. */
  rename: (uid: string, id: string) => boolean
  add: (parentUid: string | null, kind: OrgNode['kind']) => void
  remove: (uid: string) => void
  /** Moves a node before or after its neighbor under the same supervisor. */
  move: (uid: string, step: -1 | 1) => void
  setPhotos: (photos: Map<string, string>) => void
  undo: () => void
  redo: () => void
  markSaved: () => void
}

const DEFAULT_OPTIONS: ChartOptions = { showGroups: true, stackStaff: true, staffService: true }

type Draft = Pick<State, 'file' | 'options' | 'dirty'>

function loadDraft(): Partial<Draft> {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}') as Partial<Draft>
  } catch {
    return {}
  }
}

/** Typing in one field is one undo step, not one per keystroke. */
let lastEdit = { key: '', at: 0 }

export const useStore = create<State>()((set, get) => {
  const commit = (nodes: OrgNode[], key = '') => {
    const { file, past } = get()
    if (!file) return
    const now = Date.now()
    const merge = key !== '' && key === lastEdit.key && now - lastEdit.at < 1500
    lastEdit = { key, at: now }
    set({
      file: { ...file, nodes },
      past: merge ? past : [...past, file.nodes].slice(-HISTORY_LIMIT),
      future: [],
      dirty: true,
    })
  }
  const travel = (nodes: OrgNode[], past: OrgNode[][], future: OrgNode[][]) => {
    lastEdit = { key: '', at: 0 }
    const { file, selected } = get()
    set({
      file: { ...file!, nodes },
      past,
      future,
      dirty: true,
      selected: nodes.some((n) => n.uid === selected) ? selected : null,
    })
  }
  const draft = loadDraft()

  return {
    file: draft.file ?? null,
    options: { ...DEFAULT_OPTIONS, ...draft.options },
    dirty: draft.dirty ?? false,
    selected: null,
    past: [],
    future: [],
    draftSaved: true,

    open: (file) => set({ file, selected: null, past: [], future: [], dirty: false }),
    close: () => set({ file: null, selected: null, past: [], future: [], dirty: false }),
    select: (selected) => set({ selected }),
    setOptions: (patch) => set((s) => ({ options: { ...s.options, ...patch } })),
    update: (uid, patch) =>
      commit(updateNode(get().file!.nodes, uid, patch), `${uid}:${Object.keys(patch).join()}`),
    rename: (uid, id) => {
      const nodes = renameId(get().file!.nodes, uid, id)
      if (nodes) commit(nodes)
      return nodes !== null
    },
    add: (parentUid, kind) => {
      const { nodes } = get().file!
      const next = addNode(nodes, nodes.find((n) => n.uid === parentUid), kind)
      commit(next.nodes)
      set({ selected: next.uid })
    },
    remove: (uid) => {
      commit(removeNode(get().file!.nodes, uid))
      set({ selected: null })
    },
    move: (uid, step) => {
      const { nodes } = get().file!
      const next = moveNode(nodes, uid, step)
      if (next !== nodes) commit(next)
    },
    setPhotos: (photos) =>
      commit(get().file!.nodes.map((n) => (photos.has(n.uid) ? { ...n, image: photos.get(n.uid)! } : n))),
    undo: () => {
      const { file, past, future } = get()
      if (file && past.length) travel(past[past.length - 1], past.slice(0, -1), [file.nodes, ...future])
    },
    redo: () => {
      const { file, past, future } = get()
      if (file && future.length) travel(future[0], [...past, file.nodes], future.slice(1))
    },
    markSaved: () => set({ dirty: false }),
  }
})

// sessionStorage survives a refresh but is wiped when the tab closes, which suits HR data.
useStore.subscribe((s, prev) => {
  if (s.file === prev.file && s.options === prev.options && s.dirty === prev.dirty) return
  let ok = true
  try {
    if (s.file) {
      const draft: Draft = { file: s.file, options: s.options, dirty: s.dirty }
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    } else sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    // An outdated draft would silently bring back old data after a refresh.
    sessionStorage.removeItem(DRAFT_KEY)
    ok = false
  }
  if (ok !== s.draftSaved) useStore.setState({ draftSaved: ok })
})

window.addEventListener('beforeunload', (e) => {
  if (useStore.getState().dirty) e.preventDefault()
})
