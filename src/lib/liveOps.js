// Guest edits travel as small operations, never as a whole map, so two people
// editing different things don't overwrite each other. Pure functions.
export const PERMISSION_KEYS = [
  { key: 'add', label: 'Add nodes', hint: 'Create new child nodes' },
  { key: 'delete', label: 'Delete nodes', hint: 'Central and locked nodes stay safe' },
  { key: 'text', label: 'Edit text & tasks', hint: 'Names, to-dos and dates' },
  { key: 'style', label: 'Change style', hint: 'Shape, colour, size, font' },
  { key: 'move', label: 'Move nodes', hint: 'Drag nodes around' },
  { key: 'connect', label: 'Edit connectors', hint: 'Draw or remove lines' },
]
export const DEFAULT_PERMISSIONS = { edit: false, add: true, delete: false, text: true, style: true, move: true, connect: false }

// Must match live_share_clean() in supabase-live-share-edit.sql.
const SYNC_KEYS = [
  'label', 'date', 'task', 'shape', 'color', 'textColor', 'bold', 'italic', 'underline',
  'fontSize', 'sizeScale', 'fontFamily', 'customBg', 'bgSize', 'glowColor', 'customBorder', 'animationClass',
]

const byId = (list) => new Map(list.map((x) => [x.id, x]))
const same = (a, b) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export function diffOps(prev, next) {
  const ops = []
  const before = byId(prev.nodes)
  const after = byId(next.nodes)
  for (const n of next.nodes) {
    const old = before.get(n.id)
    if (!old) {
      ops.push({ t: 'addNode', node: { id: n.id, position: n.position, data: n.data } })
      continue
    }
    const patch = {}
    for (const k of SYNC_KEYS) if (!same(old.data?.[k], n.data?.[k])) patch[k] = n.data?.[k] ?? null
    if (Object.keys(patch).length) ops.push({ t: 'data', id: n.id, patch })
    if (old.position.x !== n.position.x || old.position.y !== n.position.y) {
      ops.push({ t: 'move', id: n.id, position: n.position })
    }
  }
  for (const n of prev.nodes) if (!after.has(n.id)) ops.push({ t: 'delNode', id: n.id })
  const oldEdges = byId(prev.edges)
  const newEdges = byId(next.edges)
  for (const e of next.edges) if (!oldEdges.has(e.id)) ops.push({ t: 'addEdge', edge: e })
  for (const e of prev.edges) {
    // a removed node takes its lines with it, so don't report those separately
    if (!newEdges.has(e.id) && after.has(e.source) && after.has(e.target)) ops.push({ t: 'delEdge', id: e.id })
  }
  return ops
}

// Safe to run twice: adding something that exists, or deleting something that
// is gone, does nothing.
export function applyOps({ nodes, edges }, ops) {
  for (const op of ops) {
    if (op.t === 'addNode') {
      if (!nodes.some((n) => n.id === op.node.id)) nodes = [...nodes, { type: 'mindNode', ...op.node }]
    } else if (op.t === 'delNode') {
      nodes = nodes.filter((n) => n.id !== op.id)
      edges = edges.filter((e) => e.source !== op.id && e.target !== op.id)
    } else if (op.t === 'data') {
      nodes = nodes.map((n) => (n.id === op.id ? { ...n, data: { ...n.data, ...op.patch } } : n))
    } else if (op.t === 'move') {
      nodes = nodes.map((n) => (n.id === op.id ? { ...n, position: op.position } : n))
    } else if (op.t === 'addEdge') {
      if (!edges.some((e) => e.id === op.edge.id)) edges = [...edges, op.edge]
    } else if (op.t === 'delEdge') {
      edges = edges.filter((e) => e.id !== op.id)
    }
  }
  return { nodes, edges }
}
