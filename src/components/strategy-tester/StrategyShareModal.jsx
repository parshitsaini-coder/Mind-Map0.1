import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Share2, X, Link2, Copy, Check, ExternalLink, Eye, Loader2, Clock3, RefreshCw, LogIn, Sparkles, Ban, Send, EyeOff, ChevronDown, Pencil, PencilOff, SlidersHorizontal, Search, RotateCcw } from 'lucide-react'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'
import { useAuthStore } from '../../store/authStore'
import { useUiStore } from '../../store/uiStore'
import { isSupabaseConfigured } from '../../lib/supabaseClient'
import { pullViewerEditsNow } from '../../hooks/useStrategyShareSync'
import {
  createStrategyShare,
  updateStrategyShareData,
  fetchOwnStrategyShares,
  endStrategyShare,
  setStrategyShareEditing,
  updateStrategyShareSettings,
  strategyShareUrl,
  expiryLabel,
  LIVE_EXPIRY_OPTIONS,
} from '../../lib/strategyShare'

const SPRING = { type: 'spring', stiffness: 640, damping: 40, mass: 0.6 }

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    window.prompt('Copy this link:', text)
    return false
  }
}

const notify = () => window.dispatchEvent(new Event('strategy-share-changed'))

// Share popup for ONE strategy: pick how long the link lives → Create →
// copy / send / open it. Existing links for this strategy are listed below
// with views, time left, Copy and End. Links stay in sync while the Strategy
// Tester is open (see useStrategyShareSync), "Sync now" forces it.
export default function StrategyShareModal({ open, strategyId, onClose }) {
  const strategies = useStrategyTesterStore((s) => s.strategies)
  const entries = useStrategyTesterStore((s) => s.entries)
  const user = useAuthStore((s) => s.user)
  const strategy = strategies.find((s) => s.id === strategyId)

  const [expiry, setExpiry] = useState('7d')
  const [links, setLinks] = useState([])
  const [loading, setLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [copiedId, setCopiedId] = useState(null)
  const [justCreated, setJustCreated] = useState(null)
  const [syncing, setSyncing] = useState(null)
  const [blurName, setBlurName] = useState(true)
  const [allowEdit, setAllowEdit] = useState(false) // viewers may edit the sheet
  const [hiddenIds, setHiddenIds] = useState([]) // field ids hidden from viewers
  const [showMore, setShowMore] = useState(false)
  const [visId, setVisId] = useState(null) // link whose visibility popup is open

  const stats = useMemo(() => {
    if (!strategy) return null
    const own = entries?.[strategy.id] || {}
    const rows = Object.keys(own).length
    const months = new Set(Object.keys(own).map((k) => k.slice(0, 7))).size
    return { rows, months, fields: strategy.fields.length }
  }, [strategy, entries])

  // `prefill` (only when the popup opens) copies the newest link's choices into the form.
  const reload = useCallback(async (prefill = false) => {
    if (!user?.id || !strategyId) return
    setLoading(true)
    const rows = await fetchOwnStrategyShares(user.id, strategyId)
    setLinks(rows)
    if (prefill && rows.length) {
      setAllowEdit(rows[0].allow_edit === true)
      setBlurName(rows[0].blur !== 'false')
      setHiddenIds(Array.isArray(rows[0].hidden) ? rows[0].hidden : [])
    }
    setLoading(false)
  }, [user?.id, strategyId])

  useEffect(() => {
    if (!open) return
    setError('')
    setJustCreated(null)
    setVisId(null)
    reload(true)
  }, [open, reload])

  useEffect(() => {
    if (!open || visId) return undefined // while the visibility popup is up, Esc closes only that
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onClose, visId])


  const copy = async (id) => {
    const ok = await copyText(strategyShareUrl(id))
    if (ok) {
      setCopiedId(id)
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600)
    }
  }

  const create = async () => {
    if (!strategy || creating) return
    setCreating(true)
    setError('')
    const res = await createStrategyShare({
      userId: user?.id,
      strategy,
      entries: useStrategyTesterStore.getState().entries,
      themeName: useStrategyTesterStore.getState().theme,
      expiryValue: expiry,
      blurChartName: blurName,
      hiddenFields: hiddenIds,
      allowEdit,
    })
    setCreating(false)
    if (res.error) {
      setError(res.error)
      return
    }
    setJustCreated(res.id)
    notify()
    await reload()
    if (await copyText(strategyShareUrl(res.id))) {
      setCopiedId(res.id)
      setTimeout(() => setCopiedId((c) => (c === res.id ? null : c)), 1600)
      useUiStore.getState().showToast('Link created & copied')
    }
  }

  const end = async (id) => {
    setLinks((l) => l.filter((x) => x.id !== id))
    await endStrategyShare(id)
    notify()
    useUiStore.getState().showToast('Link closed')
  }

  const sync = async (id) => {
    setSyncing(id)
    await pullViewerEditsNow() // merge what viewers changed first, so a push never overwrites it
    const st = useStrategyTesterStore.getState()
    const res = await updateStrategyShareData(id, { strategy, entries: st.entries })
    setSyncing(null)
    if (res.error) setError(res.error)
    else {
      useUiStore.getState().showToast('Shared view updated')
      reload()
    }
  }

  // The switches and column list above only set up the NEXT link. Links that
  // already exist keep the settings they were created with.
  const toggleBlur = () => setBlurName((v) => !v)
  const toggleEdit = () => setAllowEdit((v) => !v)
  // One link only.
  const toggleLinkEdit = async (id) => {
    const cur = links.find((l) => l.id === id)
    if (!cur) return
    const next = !cur.allow_edit
    const res = await setStrategyShareEditing(id, next)
    if (res.error) {
      setError(res.error)
      return
    }
    setError('')
    const nextLinks = links.map((l) => (l.id === id ? { ...l, allow_edit: next } : l))
    setLinks(nextLinks)
    notify()
    useUiStore.getState().showToast(next ? 'Editing ON for this link' : 'Editing OFF for this link')
  }

  // Hide / show one column for viewers of the next link.
  const toggleField = (fieldId) => setHiddenIds((ids) => (ids.includes(fieldId) ? ids.filter((x) => x !== fieldId) : [...ids, fieldId]))
  const setAllFields = (hideAll) => setHiddenIds(hideAll ? strategy.fields.map((f) => f.id) : [])

  const onVisibilitySaved = (id, next) => {
    setLinks((l) => l.map((x) => (x.id === id ? { ...x, hidden: next.hidden, blur: next.blur ? 'true' : 'false' } : x)))
    notify()
    useUiStore.getState().showToast('What viewers see was updated')
  }

  const send = async (id) => {
    const url = strategyShareUrl(id)
    if (navigator.share) {
      try {
        await navigator.share({ title: `${strategy?.name} — strategy`, url })
        return
      } catch {
        /* cancelled */
      }
    }
    copy(id)
  }

  const needsLogin = !user
  const notConfigured = !isSupabaseConfigured

  return (
    <AnimatePresence>
      {open && strategy && (
        <motion.div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
          transition={{ duration: 0.16 }}
        >
          <div className="absolute inset-0 bg-black/40" onMouseDown={onClose} />
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.12 } }}
            transition={SPRING}
            className="relative flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-2xl"
            style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-slate)', color: 'var(--ta-ink)' }}
          >
            {/* Header */}
            <div className="flex items-center gap-2 border-b px-4 py-3" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 40%, transparent)' }}>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: 'var(--ta-accent)', color: '#fffcf2' }}>
                <Share2 size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold leading-tight">Share strategy</p>
                <p className="truncate text-[9.5px]" style={{ color: 'var(--ta-slate)' }}>
                  {strategy.name}
                  {stats && ` · ${stats.rows} entries · ${stats.months} month${stats.months === 1 ? '' : 's'}`}
                </p>
              </div>
              <button type="button" onClick={onClose} className="rounded-full p-1 hover:bg-black/5" aria-label="Close">
                <X size={14} />
              </button>
            </div>

            <div className="flex flex-col gap-4 overflow-y-auto px-4 py-4">
              {needsLogin || notConfigured ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center" style={{ borderColor: 'var(--ta-slate)' }}>
                  <LogIn size={20} style={{ color: 'var(--ta-accent)' }} />
                  <p className="text-[11px] font-semibold">{notConfigured ? 'Cloud sharing isn’t set up yet' : 'Log in to create a share link'}</p>
                  <p className="max-w-[260px] text-[9.5px]" style={{ color: 'var(--ta-slate)' }}>
                    {notConfigured
                      ? 'Add your Supabase keys (see SUPABASE_SETUP.md) so links have somewhere to live.'
                      : 'A link needs your account so it can stay up to date and be closed later.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* What's shared */}
                  <div className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-[9.5px]" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-accent) 9%, transparent)' }}>
                    <Sparkles size={12} className="mt-[1px] shrink-0" style={{ color: 'var(--ta-accent)' }} />
                    <p>
                      Anyone with the link sees this strategy's <b>Table</b> and <b>Analysis</b> (all months) —{' '}
                      {allowEdit ? <b>they can also edit the sheet</b> : 'view-only'}, no login needed. Other strategies and
                      your account stay private. New entries show up by themselves while you work.
                    </p>
                  </div>

                  <p className="-mb-2 text-[9px] font-semibold leading-snug" style={{ color: 'var(--ta-slate)' }}>
                    Settings below apply to the new link only. Existing links keep theirs; use the pencil on a link to change its editing.
                  </p>

                  {/* Chart username blur */}
                  <div className="flex flex-col gap-1 rounded-xl border p-2.5" style={{ borderColor: blurName ? 'var(--ta-accent)' : 'var(--ta-slate)', transition: 'border-color .2s' }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span key={blurName ? 'on' : 'off'} initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={SPRING} className="flex">
                            {blurName ? <EyeOff size={13} /> : <Eye size={13} style={{ color: 'var(--ta-slate)' }} />}
                          </motion.span>
                        </AnimatePresence>
                        Blur username on chart images
                      </span>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={toggleBlur}
                        role="switch"
                        aria-checked={blurName}
                        title={blurName ? 'Username is blurred — tap to show it' : 'Username is shown — tap to blur it'}
                        className="relative flex h-5 w-9 shrink-0 items-center rounded-full p-0.5"
                        animate={{ backgroundColor: blurName ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 60%, transparent)' }}
                        transition={{ duration: 0.2 }}
                      >
                        <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="h-4 w-4 rounded-full shadow" style={{ backgroundColor: '#fffcf2', marginLeft: blurName ? 'auto' : 0 }} />
                      </motion.button>
                    </div>
                    <p className="text-[9px] leading-snug" style={{ color: 'var(--ta-slate)' }}>
                      {blurName
                        ? 'Blurred — the TradingView username in the top-left of chart screenshots is hidden for viewers, even when they zoom.'
                        : 'Shown — viewers see the chart screenshots exactly as uploaded, including the TradingView username.'}
                    </p>
                  </div>

                  {/* Let viewers edit the sheet */}
                  <div className="flex flex-col gap-1 rounded-xl border p-2.5" style={{ borderColor: allowEdit ? 'var(--ta-accent)' : 'var(--ta-slate)', transition: 'border-color .2s' }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span key={allowEdit ? 'on' : 'off'} initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={SPRING} className="flex">
                            {allowEdit ? <Pencil size={13} /> : <PencilOff size={13} style={{ color: 'var(--ta-slate)' }} />}
                          </motion.span>
                        </AnimatePresence>
                        Allow viewers to edit
                      </span>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={toggleEdit}
                        role="switch"
                        aria-checked={allowEdit}
                        title={allowEdit ? 'Viewers can edit — tap to make links view-only' : 'View-only — tap to let viewers edit'}
                        className="relative flex h-5 w-9 shrink-0 items-center rounded-full p-0.5"
                        animate={{ backgroundColor: allowEdit ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 60%, transparent)' }}
                        transition={{ duration: 0.2 }}
                      >
                        <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="h-4 w-4 rounded-full shadow" style={{ backgroundColor: '#fffcf2', marginLeft: allowEdit ? 'auto' : 0 }} />
                      </motion.button>
                    </div>
                    <p className="text-[9px] leading-snug" style={{ color: 'var(--ta-slate)' }}>
                      {allowEdit
                        ? 'ON — people with the new link can pick options, add new options and edit cells. Their changes appear in your sheet while the Strategy Tester is open. Hidden columns stay hidden.'
                        : 'OFF — the new link is view-only. You can change this later with the pencil on the link.'}
                    </p>
                  </div>

                  {/* More — choose which columns viewers can see */}
                  <div className="rounded-xl border" style={{ borderColor: hiddenIds.length ? 'var(--ta-accent)' : 'var(--ta-slate)', transition: 'border-color .2s' }}>
                    <button type="button" onClick={() => setShowMore((v) => !v)} className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left" aria-expanded={showMore}>
                      <span className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                        <Eye size={13} style={{ color: 'var(--ta-slate)' }} />
                        More — choose what viewers see
                      </span>
                      <span className="flex items-center gap-1.5 text-[9px]" style={{ color: 'var(--ta-slate)' }}>
                        {hiddenIds.length > 0 ? `${hiddenIds.length} hidden` : 'All visible'}
                        <motion.span animate={{ rotate: showMore ? 180 : 0 }} transition={SPRING} className="flex">
                          <ChevronDown size={13} />
                        </motion.span>
                      </span>
                    </button>
                    <AnimatePresence initial={false}>
                      {showMore && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
                          <div className="flex flex-col gap-1 px-2.5 pb-2.5">
                            <p className="text-[9px] leading-snug" style={{ color: 'var(--ta-slate)' }}>
                              Hidden columns are removed from the shared Table and Analysis — their data is not sent to viewers. Your own data stays as is.
                            </p>
                            <div className="flex gap-2 text-[9px] font-semibold" style={{ color: 'var(--ta-accent)' }}>
                              <button type="button" onClick={() => setAllFields(false)} disabled={!hiddenIds.length} className="disabled:opacity-40">Show all</button>
                              <span style={{ color: 'var(--ta-slate)' }}>·</span>
                              <button type="button" onClick={() => setAllFields(true)} disabled={hiddenIds.length === strategy.fields.length} className="disabled:opacity-40">Hide all</button>
                            </div>
                            <div className="mt-0.5 flex max-h-[190px] flex-col gap-1 overflow-y-auto pr-0.5">
                              {strategy.fields.map((f) => {
                                const hidden = hiddenIds.includes(f.id)
                                return (
                                  <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => toggleField(f.id)}
                                    aria-pressed={!hidden}
                                    title={hidden ? 'Hidden from viewers — tap to show' : 'Visible to viewers — tap to hide'}
                                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[10px] font-semibold"
                                    style={{ backgroundColor: 'var(--ta-bg)', opacity: hidden ? 0.6 : 1, transition: 'opacity .15s' }}
                                  >
                                    <span className="min-w-0 flex-1 truncate" style={{ textDecoration: hidden ? 'line-through' : 'none' }}>{f.label || 'Untitled'}</span>
                                    <span className="flex shrink-0 items-center gap-1 text-[9px]" style={{ color: hidden ? 'var(--ta-slate)' : 'var(--ta-accent)' }}>
                                      {hidden ? <EyeOff size={12} /> : <Eye size={12} />}
                                      {hidden ? 'Hidden' : 'Visible'}
                                    </span>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Expiry */}
                  <div>
                    <p className="mb-1.5 flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide" style={{ color: 'var(--ta-slate)' }}>
                      <Clock3 size={10} /> Link stays open for
                    </p>
                    <div className="grid grid-cols-5 gap-1 rounded-xl p-1" style={{ backgroundColor: 'var(--ta-bg)' }}>
                      {LIVE_EXPIRY_OPTIONS.map((o) => {
                        const on = expiry === o.value
                        return (
                          <button
                            key={o.value}
                            type="button"
                            onClick={() => setExpiry(o.value)}
                            className="relative rounded-lg px-1 py-1.5 text-[9px] font-semibold"
                            style={{ color: on ? '#fffcf2' : 'var(--ta-ink)', transition: 'color 0.15s ease' }}
                          >
                            {on && (
                              <motion.span
                                layoutId="st-share-expiry"
                                transition={SPRING}
                                className="absolute inset-0 rounded-lg"
                                style={{ backgroundColor: 'var(--ta-accent)' }}
                              />
                            )}
                            <span className="relative">{o.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={create}
                    disabled={creating}
                    className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[11px] font-bold disabled:opacity-70"
                    style={{ background: 'var(--ta-accent)', color: '#fffcf2' }}
                  >
                    {creating ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />}
                    {creating ? 'Creating…' : 'Create share link'}
                  </motion.button>

                  <AnimatePresence>
                    {error && (
                      <motion.p
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden rounded-lg px-3 py-2 text-[9.5px]"
                        style={{ backgroundColor: '#dc262614', color: '#dc2626' }}
                      >
                        {error}
                      </motion.p>
                    )}
                  </AnimatePresence>

                  {/* Existing links */}
                  <div>
                    <p className="mb-1.5 flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide" style={{ color: 'var(--ta-slate)' }}>
                      Active links {loading && <Loader2 size={9} className="animate-spin" />}
                    </p>
                    {links.length === 0 && !loading ? (
                      <p className="rounded-xl border border-dashed px-3 py-4 text-center text-[9.5px]" style={{ borderColor: 'var(--ta-slate)', color: 'var(--ta-slate)' }}>
                        No links yet — create one above.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <AnimatePresence initial={false}>
                          {links.map((l) => {
                            const url = strategyShareUrl(l.id)
                            const fresh = justCreated === l.id
                            return (
                              <motion.div
                                key={l.id}
                                layout
                                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, x: 16, transition: { duration: 0.12 } }}
                                transition={SPRING}
                                className="rounded-xl border p-2.5"
                                style={{
                                  borderColor: fresh ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 45%, transparent)',
                                  boxShadow: fresh ? '0 0 0 3px color-mix(in srgb, var(--ta-accent) 18%, transparent)' : 'none',
                                }}
                              >
                                <div className="flex items-center gap-1.5">
                                  <input
                                    readOnly
                                    value={url}
                                    onFocus={(e) => e.target.select()}
                                    className="min-w-0 flex-1 rounded-md bg-transparent px-2 py-1 text-[9.5px] outline-none"
                                    style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}
                                  />
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.92 }}
                                    onClick={() => copy(l.id)}
                                    className="flex w-[64px] items-center justify-center gap-1 rounded-md py-1 text-[9px] font-bold"
                                    style={{ background: copiedId === l.id ? '#16a34a' : 'var(--ta-accent)', color: '#fffcf2', transition: 'background-color 0.18s ease' }}
                                  >
                                    {copiedId === l.id ? <Check size={11} /> : <Copy size={11} />}
                                    {copiedId === l.id ? 'Copied' : 'Copy'}
                                  </motion.button>
                                </div>
                                <div className="mt-2 flex items-center gap-2 text-[9px]" style={{ color: 'var(--ta-slate)' }}>
                                  <span className="flex items-center gap-0.5">
                                    <Eye size={10} /> {l.view_count ?? 0}
                                  </span>
                                  <span className="flex items-center gap-0.5">
                                    <Clock3 size={10} /> {expiryLabel(l.expires_at)}
                                  </span>
                                  {/* This link's own settings */}
                                  <span>
                                    {Array.isArray(l.hidden) && l.hidden.length ? `${l.hidden.length} hidden` : 'All columns'}
                                    {l.blur === 'false' ? ', name shown' : ', name blurred'}
                                  </span>
                                  {l.allow_edit && (
                                    <span className="flex items-center gap-0.5 font-semibold" style={{ color: 'var(--ta-accent)' }} title="Viewers can edit this link">
                                      <Pencil size={10} /> Editable
                                    </span>
                                  )}
                                  <span className="ml-auto flex items-center gap-1">
                                    <IconBtn title="Choose what viewers see on this link" onClick={() => setVisId(l.id)}>
                                      <span className="relative flex">
                                        <SlidersHorizontal size={11} style={Array.isArray(l.hidden) && l.hidden.length ? { color: 'var(--ta-accent)' } : undefined} />
                                        {Array.isArray(l.hidden) && l.hidden.length > 0 && (
                                          <span className="absolute -right-1.5 -top-1.5 flex h-[11px] min-w-[11px] items-center justify-center rounded-full px-[2px] text-[7px] font-bold leading-none" style={{ background: 'var(--ta-accent)', color: '#fffcf2' }}>{l.hidden.length}</span>
                                        )}
                                      </span>
                                    </IconBtn>
                                    <IconBtn title={l.allow_edit ? 'Editing ON — tap to make this link view-only' : 'View-only — tap to let viewers edit this link'} onClick={() => toggleLinkEdit(l.id)}>
                                      {l.allow_edit ? <Pencil size={11} style={{ color: 'var(--ta-accent)' }} /> : <PencilOff size={11} />}
                                    </IconBtn>
                                    <IconBtn title="Send / share" onClick={() => send(l.id)}>
                                      <Send size={11} />
                                    </IconBtn>
                                    <IconBtn title="Open in new tab" onClick={() => window.open(url, '_blank', 'noopener')}>
                                      <ExternalLink size={11} />
                                    </IconBtn>
                                    <IconBtn title="Update now" onClick={() => sync(l.id)}>
                                      <RefreshCw size={11} className={syncing === l.id ? 'animate-spin' : ''} />
                                    </IconBtn>
                                    <IconBtn title="End link" danger onClick={() => end(l.id)}>
                                      <Ban size={11} />
                                    </IconBtn>
                                  </span>
                                </div>
                              </motion.div>
                            )
                          })}
                        </AnimatePresence>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </motion.div>
          <AnimatePresence>
            {visId && links.find((x) => x.id === visId) && (
              <LinkVisibilityPopup
                key={visId}
                link={links.find((x) => x.id === visId)}
                strategy={strategy}
                onClose={() => setVisId(null)}
                onSaved={onVisibilitySaved}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function IconBtn({ children, title, onClick, danger }) {
  return (
    <motion.button
      type="button"
      title={title}
      whileTap={{ scale: 0.88 }}
      onClick={onClick}
      className="flex h-5 w-5 items-center justify-center rounded-md hover:bg-black/5"
      style={{ color: danger ? '#dc2626' : 'var(--ta-ink)' }}
    >
      {children}
    </motion.button>
  )
}

// Popup for ONE existing link: pick which columns viewers see and whether the
// chart username is blurred. Saving rebuilds that link's data, so hidden
// columns are really gone from what viewers download — not just masked.
export function LinkVisibilityPopup({ link, strategy, onClose, onSaved }) {
  const startHidden = useMemo(() => (Array.isArray(link.hidden) ? link.hidden.filter((id) => strategy.fields.some((f) => f.id === id)) : []), [link.hidden, strategy.fields])
  const startBlur = link.blur !== 'false'
  const [hidden, setHidden] = useState(startHidden)
  const [blur, setBlur] = useState(startBlur)
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const total = strategy.fields.length
  const visible = total - hidden.length
  const dirty = blur !== startBlur || hidden.length !== startHidden.length || hidden.some((id) => !startHidden.includes(id))

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const toggle = (id) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]))
  const shown = strategy.fields.filter((f) => !query.trim() || (f.label || 'Untitled').toLowerCase().includes(query.trim().toLowerCase()))

  const save = async () => {
    if (!dirty || saving) return
    setSaving(true)
    setError('')
    await pullViewerEditsNow() // merge anything viewers changed first so this push never overwrites it
    const st = useStrategyTesterStore.getState()
    const res = await updateStrategyShareSettings(link.id, { strategy, entries: st.entries, blurChartName: blur, hiddenFields: hidden })
    setSaving(false)
    if (res.error) {
      setError(res.error)
      return
    }
    onSaved(link.id, { hidden, blur })
    onClose()
  }

  return (
    <motion.div className="absolute inset-0 z-[10] flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.14 }}>
      <div className="absolute inset-0 bg-black/45" onMouseDown={onClose} />
      <motion.div
        role="dialog"
        aria-label="Choose what viewers see"
        initial={{ opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.12 } }}
        transition={SPRING}
        className="relative flex max-h-[84vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-slate)', color: 'var(--ta-ink)' }}
      >
        <div className="flex items-center gap-2 border-b px-4 py-3" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 40%, transparent)' }}>
          <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: 'var(--ta-accent)', color: '#fffcf2' }}>
            <SlidersHorizontal size={14} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-bold leading-tight">What viewers see</p>
            <p className="truncate text-[9.5px]" style={{ color: 'var(--ta-slate)' }}>…{link.id.slice(-6)} · {expiryLabel(link.expires_at)}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1 hover:bg-black/5" aria-label="Close">
            <X size={14} />
          </button>
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto px-4 py-3.5">
          {/* summary */}
          <div className="rounded-xl px-3 py-2" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-accent) 9%, transparent)' }}>
            <div className="flex items-center justify-between text-[10px] font-semibold">
              <span>
                <b className="tabular-nums">{visible}</b> of {total} columns visible
              </span>
              {dirty && <span className="rounded-full px-1.5 py-[1px] text-[8.5px] font-bold" style={{ background: 'var(--ta-accent)', color: '#fffcf2' }}>Unsaved</span>}
            </div>
            <div className="mt-1.5 h-[3px] overflow-hidden rounded-full" style={{ background: 'color-mix(in srgb, var(--ta-ink) 14%, transparent)' }}>
              <motion.div className="h-full rounded-full" style={{ background: 'var(--ta-accent)' }} animate={{ width: `${total ? (visible / total) * 100 : 0}%` }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} />
            </div>
          </div>

          {/* username blur */}
          <div className="flex items-center justify-between gap-2 rounded-xl border p-2.5" style={{ borderColor: blur ? 'var(--ta-accent)' : 'var(--ta-slate)', transition: 'border-color .2s' }}>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                {blur ? <EyeOff size={13} /> : <Eye size={13} style={{ color: 'var(--ta-slate)' }} />}
                Blur username on chart images
              </span>
              <span className="text-[9px] leading-snug" style={{ color: 'var(--ta-slate)' }}>{blur ? 'Hidden for viewers, even when they zoom.' : 'Viewers see the screenshots exactly as uploaded.'}</span>
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setBlur((v) => !v)}
              role="switch"
              aria-checked={blur}
              className="relative flex h-5 w-9 shrink-0 items-center rounded-full p-0.5"
              animate={{ backgroundColor: blur ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 60%, transparent)' }}
              transition={{ duration: 0.2 }}
            >
              <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="h-4 w-4 rounded-full shadow" style={{ backgroundColor: '#fffcf2', marginLeft: blur ? 'auto' : 0 }} />
            </motion.button>
          </div>

          {/* columns */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-[9px] font-bold uppercase tracking-wide" style={{ color: 'var(--ta-slate)' }}>Columns</p>
              <div className="flex items-center gap-2 text-[9px] font-semibold" style={{ color: 'var(--ta-accent)' }}>
                <button type="button" onClick={() => setHidden([])} disabled={!hidden.length} className="disabled:opacity-40">Show all</button>
                <span style={{ color: 'var(--ta-slate)' }}>·</span>
                <button type="button" onClick={() => setHidden(strategy.fields.map((f) => f.id))} disabled={hidden.length === total} className="disabled:opacity-40">Hide all</button>
                <span style={{ color: 'var(--ta-slate)' }}>·</span>
                <button type="button" onClick={() => { setHidden(startHidden); setBlur(startBlur) }} disabled={!dirty} className="flex items-center gap-0.5 disabled:opacity-40" title="Undo unsaved changes">
                  <RotateCcw size={9} /> Reset
                </button>
              </div>
            </div>
            {total > 8 && (
              <div className="mb-1.5 flex items-center gap-1.5 rounded-lg px-2 py-1.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
                <Search size={11} style={{ color: 'var(--ta-slate)' }} />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a column" className="min-w-0 flex-1 bg-transparent text-[10px] outline-none" style={{ color: 'var(--ta-ink)' }} />
              </div>
            )}
            <div className="flex max-h-[260px] flex-col gap-1 overflow-y-auto pr-0.5">
              {shown.length === 0 && <p className="px-2 py-3 text-center text-[9.5px]" style={{ color: 'var(--ta-slate)' }}>No column matches “{query}”.</p>}
              {shown.map((f, i) => {
                const isHidden = hidden.includes(f.id)
                return (
                  <motion.button
                    key={f.id}
                    type="button"
                    layout="position"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ ...SPRING, delay: Math.min(i, 10) * 0.018 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => toggle(f.id)}
                    aria-pressed={!isHidden}
                    title={isHidden ? 'Hidden from viewers — tap to show' : 'Visible to viewers — tap to hide'}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[10.5px] font-semibold"
                    style={{ backgroundColor: 'var(--ta-bg)', opacity: isHidden ? 0.62 : 1, transition: 'opacity .15s' }}
                  >
                    <span className="min-w-0 flex-1 truncate" style={{ textDecoration: isHidden ? 'line-through' : 'none' }}>{f.label || 'Untitled'}</span>
                    <span className="flex shrink-0 items-center gap-1 text-[9px]" style={{ color: isHidden ? 'var(--ta-slate)' : 'var(--ta-accent)' }}>
                      {isHidden ? <EyeOff size={12} /> : <Eye size={12} />}
                      {isHidden ? 'Hidden' : 'Visible'}
                    </span>
                  </motion.button>
                )
              })}
            </div>
          </div>

          <p className="text-[9px] leading-snug" style={{ color: 'var(--ta-slate)' }}>
            Hidden columns are removed from this link’s Table and Analysis — their data isn’t sent to viewers. Your own sheet is never changed. Viewers see the update when they refresh.
          </p>

          <AnimatePresence>
            {error && (
              <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden rounded-lg px-3 py-2 text-[9.5px]" style={{ backgroundColor: '#dc262614', color: '#dc2626' }}>
                {error}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="flex items-center gap-2 border-t px-4 py-3" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 40%, transparent)' }}>
          <button type="button" onClick={onClose} className="rounded-xl px-3 py-2 text-[10.5px] font-semibold hover:bg-black/5">Cancel</button>
          <motion.button
            type="button"
            whileTap={dirty ? { scale: 0.97 } : undefined}
            onClick={save}
            disabled={!dirty || saving}
            className="ml-auto flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-[11px] font-bold disabled:opacity-45"
            style={{ background: 'var(--ta-accent)', color: '#fffcf2' }}
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
            {saving ? 'Saving…' : 'Save changes'}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  )
}
