import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ReactFlow, ReactFlowProvider, Background, Controls, MiniMap, BackgroundVariant } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { fetchLiveShare, sendGuestEdit } from '../../lib/liveShare'
import { diffOps, applyOps } from '../../lib/liveOps'
import { useMapStore } from '../../store/mapStore'
import { useGuestStore } from '../../store/guestStore'
import { applyThemeVars } from '../../theme/tokens'
import { computeHidden } from '../../utils/graphUtils'
import { useIsMobile } from '../../hooks/useIsMobile'
import CustomNode from '../canvas/CustomNode'
import CustomEdge from '../canvas/CustomEdge'
import CrossEdge from '../canvas/CrossEdge'
import ConnectorDemoEdge from '../canvas/ConnectorDemoEdge'
import ViewerBoundaryGroup from './ViewerBoundaryGroup'
import ImageLightbox from '../common/ImageLightbox'
import GuestInspector from './GuestInspector'

const NAME_KEY = 'mindmap-guest-name'
const readName = () => {
  try {
    return localStorage.getItem(NAME_KEY) || 'Guest'
  } catch {
    return 'Guest'
  }
}
const nodeTypes = { mindNode: CustomNode, boundaryGroup: ViewerBoundaryGroup }
const edgeTypes = { mindEdge: CustomEdge, crossEdge: CrossEdge, demoEdge: ConnectorDemoEdge }
const STATUS = { saved: 'All changes saved', saving: 'Saving…', offline: 'Offline — will retry', ended: 'This link has ended' }

// Server state wins, but selection, measured size and collapsed branches are
// this visitor's own view and must survive a refresh.
function withLocalView(server, local) {
  const mine = new Map(local.nodes.map((n) => [n.id, n]))
  const picked = new Set(local.edges.filter((e) => e.selected).map((e) => e.id))
  return {
    nodes: server.nodes.map((n) => {
      const m = mine.get(n.id)
      if (!m) return n
      return { ...n, selected: m.selected, measured: m.measured, data: { ...n.data, collapsed: m.data.collapsed } }
    }),
    edges: server.edges.map((e) => (picked.has(e.id) ? { ...e, selected: true } : e)),
  }
}

function useGuestSync(shareId, initial, onReadOnly) {
  const [status, setStatus] = useState('saved')
  const name = useRef(readName())
  // Load the shared map into the editor store, once. The store only persists
  // style presets, so this never touches the visitor's own saved maps.
  const [first] = useState(() => {
    const map = { nodes: initial.nodes || [], edges: initial.edges || [] }
    useMapStore.setState({ ...map, history: { past: [], future: [] } })
    useGuestStore.setState({
      guest: { permissions: initial.permissions, checklists: initial.checklists || [], trades: initial.trades || [] },
    })
    return map
  })
  const base = useRef(first)

  useEffect(() => {
    let busy = false
    let stopped = false
    let lastFetch = Date.now()

    const tick = async () => {
      if (busy || stopped) return
      const sent = useMapStore.getState()
      if (sent.nodes.some((n) => n.dragging)) return
      const ops = diffOps(base.current, sent)
      if (!ops.length && (Date.now() - lastFetch < 4000 || document.hidden)) return
      busy = true
      let server = null
      if (ops.length) {
        setStatus('saving')
        const res = await sendGuestEdit(shareId, ops.slice(0, 300), name.current)
        if (res.data) server = res.data
      }
      if (!server) {
        const res = await fetchLiveShare(shareId)
        if (res.error === 'ended' || res.error === 'expired') {
          stopped = true
          setStatus('ended')
        } else if (res.data && !res.data.permissions?.edit) {
          stopped = true
          onReadOnly()
        } else if (res.data && !ops.length) {
          server = res.data
        } else {
          setStatus('offline') // unsent changes stay local and are retried
        }
      }
      lastFetch = Date.now()
      const now = useMapStore.getState()
      if (server && !now.nodes.some((n) => n.dragging)) {
        const next = { nodes: server.nodes || [], edges: server.edges || [] }
        const pending = diffOps(sent, now) // edits made while the request was out
        base.current = next
        useMapStore.setState(applyOps(withLocalView(next, now), pending))
        useGuestStore.setState((s) => ({ guest: { ...s.guest, permissions: server.permissions } }))
        setStatus(pending.length ? 'saving' : 'saved')
      }
      busy = false
    }

    const timer = setInterval(tick, 1000)
    const warn = (e) => {
      if (!stopped && diffOps(base.current, useMapStore.getState()).length) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      stopped = true
      clearInterval(timer)
      window.removeEventListener('beforeunload', warn)
    }
  }, [shareId, onReadOnly])

  const rename = (value) => {
    name.current = value
    try {
      localStorage.setItem(NAME_KEY, value)
    } catch {
      /* private mode: the name just isn't remembered */
    }
  }
  return { status, rename }
}

function Editor({ shareId, initial, onReadOnly }) {
  const { status, rename } = useGuestSync(shareId, initial, onReadOnly)
  const nodes = useMapStore((s) => s.nodes)
  const edges = useMapStore((s) => s.edges)
  const onNodesChange = useMapStore((s) => s.onNodesChange)
  const onEdgesChange = useMapStore((s) => s.onEdgesChange)
  const onConnect = useMapStore((s) => s.onConnect)
  const perms = useGuestStore((s) => s.guest?.permissions) || initial.permissions
  const isMobile = useIsMobile()
  const reduce = useReducedMotion()
  const selected = nodes.some((n) => n.selected && n.type === 'mindNode')
  const ended = status === 'ended'

  useEffect(() => {
    applyThemeVars(initial.theme_name || 'default')
  }, [initial.theme_name])

  const { hiddenNodeIds, hiddenEdgeIds } = useMemo(
    () => computeHidden(nodes, edges, { revealManualHidden: true }),
    [nodes, edges]
  )

  const onBeforeDelete = useCallback(
    async ({ nodes: n, edges: e }) => {
      const gone = perms.delete ? n.filter((x) => x.type === 'mindNode' && !x.data.isRoot && !x.data.locked) : []
      const ids = new Set(gone.map((x) => x.id))
      return { nodes: gone, edges: e.filter((x) => ids.has(x.source) || ids.has(x.target) || perms.connect) }
    },
    [perms]
  )

  const deselect = () => useMapStore.setState((s) => ({ nodes: s.nodes.map((n) => ({ ...n, selected: false })) }))
  const panel = <GuestInspector permissions={perms} onClose={deselect} />

  return (
    <div className="flex h-screen w-screen overflow-hidden" style={{ backgroundColor: 'var(--color-bg-main)' }}>
      <main className="relative min-w-0 flex-1">
        <ReactFlow
          nodes={nodes.filter((n) => !hiddenNodeIds.has(n.id))}
          edges={edges.filter((e) => !hiddenEdgeIds.has(e.id))}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onBeforeDelete={onBeforeDelete}
          nodesDraggable={perms.move && !ended}
          nodesConnectable={perms.connect && !ended}
          elementsSelectable={!ended}
          deleteKeyCode={ended ? null : ['Backspace', 'Delete']}
          fitView
          minZoom={0.15}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="var(--color-sage)" />
          <Controls showInteractive={false} className="!shadow-md !rounded-md overflow-hidden" />
          {!isMobile && <MiniMap pannable zoomable nodeColor={() => 'var(--color-accent)'} />}
        </ReactFlow>
        <div
          className="absolute left-1/2 top-3 z-20 flex max-w-[94%] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-medium shadow"
          style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-cream)' }}
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${status === 'saved' ? 'bg-[#3fa66a]' : 'bg-[#f5cb5c]'}`} />
          <span role="status">{STATUS[status]}</span>
          <input
            defaultValue={readName()}
            maxLength={40}
            onChange={(e) => rename(e.target.value)}
            aria-label="Your name"
            title="Your name, shown to the owner"
            className="w-20 rounded-full bg-white/15 px-2 py-0.5 text-[11px] outline-none focus:bg-white/25"
          />
        </div>
      </main>
      {!ended &&
        (isMobile ? (
          <AnimatePresence>
            {selected && (
              <motion.aside
                initial={{ opacity: 0, transform: reduce ? 'translateY(0%)' : 'translateY(100%)' }}
                animate={{ opacity: 1, transform: 'translateY(0%)' }}
                exit={{ opacity: 0, transform: reduce ? 'translateY(0%)' : 'translateY(100%)' }}
                transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
                className="fixed inset-x-0 bottom-0 z-40 max-h-[50vh] overflow-y-auto rounded-t-2xl border-t p-4 shadow-2xl"
                style={{ backgroundColor: 'var(--color-cream)', borderColor: 'var(--color-sage)' }}
              >
                {panel}
              </motion.aside>
            )}
          </AnimatePresence>
        ) : (
          <aside
            className="w-[240px] shrink-0 overflow-y-auto border-l p-3"
            style={{ backgroundColor: 'var(--color-cream)', borderColor: 'var(--color-sage)' }}
          >
            {panel}
          </aside>
        ))}
      <ImageLightbox blurCorner />
    </div>
  )
}

export default function GuestEditor(props) {
  return (
    <ReactFlowProvider>
      <Editor {...props} />
    </ReactFlowProvider>
  )
}
