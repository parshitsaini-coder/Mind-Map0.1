import { useEffect } from 'react'
import { useStrategyTesterStore } from '../store/strategyTesterStore'
import { useAuthStore } from '../store/authStore'
import { ROWS_KEY } from '../utils/strategyRows'
import { fetchOwnStrategyShares, updateStrategyShareData, fetchPendingShareEdits, markShareEditsApplied } from '../lib/strategyShare'

// ── Viewer edits → owner's data ────────────────────────────────────────────
// When a link has "Allow viewers to edit" ON, visitors' changes are saved on
// the link (and logged with a sequence number). The owner's own Strategy Tester
// is the master copy, so those changes are merged back here. Visitors are
// untrusted: every edit is validated again before it touches local data.
const HEX = /^#[0-9a-f]{3,8}$/i
function cleanValue(v) {
  if (v == null || typeof v === 'boolean' || typeof v === 'number') return { ok: true, v }
  if (typeof v === 'string') return v.length <= 6000 ? { ok: true, v } : { ok: false }
  if (Array.isArray(v) && v.length <= 60 && v.every((x) => typeof x === 'string' && x.length <= 80)) return { ok: true, v }
  return { ok: false }
}

function applyEdit(strategyId, op) {
  const store = useStrategyTesterStore
  const s = store.getState()
  const strategy = s.strategies.find((x) => x.id === strategyId)
  const field = strategy?.fields.find((f) => f.id === op?.f)
  if (!field) return false
  if (op.k === 'cell') {
    if (typeof op.rk !== 'string' || !/^\d{4}-\d{2}-\d{2}(#[A-Za-z0-9_-]{1,40})?$/.test(op.rk)) return false
    const [base, rid] = op.rk.split('#')
    // Extra rows the owner has since deleted stay deleted.
    if (rid && !(s.entries?.[ROWS_KEY]?.[strategyId]?.[base] || []).includes(rid)) return false
    const c = cleanValue(op.v)
    if (!c.ok) return false
    s.setCellValue(strategyId, op.rk, op.f, c.v)
    return true
  }
  if (op.k === 'addOption') {
    const o = op.o
    if (!o || typeof o.id !== 'string' || typeof o.label !== 'string' || !o.label.trim() || o.id.length > 40) return false
    if ((field.options || []).some((x) => x.id === o.id)) return false
    const opt = { id: o.id, label: o.label.trim().slice(0, 60), color: HEX.test(o.color || '') ? o.color : '#64748b' }
    store.setState((st) => ({
      strategies: st.strategies.map((x) =>
        x.id !== strategyId ? x : { ...x, fields: x.fields.map((f) => (f.id !== op.f ? f : { ...f, options: [...(f.options || []), opt] })) }
      ),
    }))
    return true
  }
  return false
}

let pulling = null
export function pullViewerEditsNow() {
  if (pulling) return pulling
  const userId = useAuthStore.getState().user?.id
  if (!userId) return Promise.resolve(0)
  pulling = (async () => {
    let applied = 0
    try {
      const own = await fetchOwnStrategyShares(userId)
      const pendingIds = own.filter((r) => (r.edit_seq || 0) > (r.edits_applied || 0)).map((r) => r.id)
      if (!pendingIds.length) return 0
      const rows = await fetchPendingShareEdits(pendingIds)
      for (const r of rows) {
        const list = (Array.isArray(r.edits) ? r.edits : []).filter((e) => e && e.seq > (r.edits_applied || 0)).sort((a, b) => a.seq - b.seq)
        let maxSeq = r.edits_applied || 0
        for (const e of list) {
          if (applyEdit(r.strategy_id, e)) applied += 1
          maxSeq = Math.max(maxSeq, e.seq)
        }
        if (maxSeq > (r.edits_applied || 0)) await markShareEditsApplied(r.id, maxSeq)
      }
    } catch {
      /* try again on the next poll */
    } finally {
      pulling = null
    }
    return applied
  })()
  return pulling
}

// Keeps every active share link in step with the owner's edits: while the
// Strategy Tester is open, any change to a strategy that has a live link is
// pushed (debounced) so visitors see new entries without a new link. Links with
// viewer editing ON are also polled so visitors' changes land in the sheet.
export function useStrategyShareSync(active) {
  const userId = useAuthStore((s) => s.user?.id)

  useEffect(() => {
    if (!active || !userId) return undefined
    let cancelled = false
    let byStrategy = {} // strategyId -> [shareId]
    let anyEditable = false
    let timer = null
    let poll = null
    let last = { strategies: null, entries: null }

    const load = async () => {
      const rows = await fetchOwnStrategyShares(userId)
      if (cancelled) return
      byStrategy = {}
      anyEditable = false
      for (const r of rows) {
        ;(byStrategy[r.strategy_id] ||= []).push(r.id)
        if (r.allow_edit || (r.edit_seq || 0) > (r.edits_applied || 0)) anyEditable = true
      }
    }

    const push = async () => {
      if (anyEditable) await pullViewerEditsNow() // never overwrite a visitor's edit with stale local data
      if (cancelled) return
      const s = useStrategyTesterStore.getState()
      for (const [sid, ids] of Object.entries(byStrategy)) {
        const strategy = s.strategies.find((x) => x.id === sid)
        if (!strategy) continue
        for (const id of ids) updateStrategyShareData(id, { strategy, entries: s.entries, themeName: s.theme })
      }
    }

    load().then(() => {
      // Edits visitors made while the Strategy Tester was closed land right away.
      if (anyEditable && !cancelled) pullViewerEditsNow()
      last = { strategies: useStrategyTesterStore.getState().strategies, entries: useStrategyTesterStore.getState().entries }
    })
    const unsub = useStrategyTesterStore.subscribe((s) => {
      if (s.strategies === last.strategies && s.entries === last.entries) return
      last = { strategies: s.strategies, entries: s.entries }
      if (!Object.keys(byStrategy).length) return
      clearTimeout(timer)
      timer = setTimeout(push, 2500)
    })
    // Visitor edits: check every 8 s while this tab is visible.
    poll = setInterval(() => {
      if (anyEditable && document.visibilityState === 'visible') pullViewerEditsNow()
    }, 8000)
    // The modal creates / ends / switches links — let it tell us to reload the list.
    const onChanged = () => load()
    window.addEventListener('strategy-share-changed', onChanged)

    return () => {
      cancelled = true
      clearTimeout(timer)
      clearInterval(poll)
      unsub()
      window.removeEventListener('strategy-share-changed', onChanged)
    }
  }, [active, userId])
}
