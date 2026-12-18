import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Check, Copy, ExternalLink, Eye, History, Layers, Link2, Loader2, MessagesSquare, Pencil, QrCode, RefreshCw,
  Search, Settings2, Share2, Square, Trash2, Undo2, CloudCheck, Clock3, X,
} from 'lucide-react'
import { useTradeShareStore } from '../../store/tradeShareStore'
import { useUiStore } from '../../store/uiStore'
import { useTradeAnalysisStore } from '../../store/tradeAnalysisStore'
import { tradeShareUrl } from '../../lib/tradeShare'

const SPRING = { type: 'spring', stiffness: 520, damping: 34 }
const POP = { type: 'spring', stiffness: 620, damping: 28 }
const EASE = [0.23, 1, 0.32, 1]
const MUTED = 'var(--ta-slate)'

const statusOf = (l, now) => {
  if (l.endedAt) return 'ended'
  if (l.expiresAt && new Date(l.expiresAt).getTime() <= now) return 'expired'
  if (l.expiresAt && new Date(l.expiresAt).getTime() - now < 24 * 3600e3) return 'soon'
  return 'live'
}
const STATUS = {
  live: { color: '#3fa66a', label: 'Live' },
  soon: { color: '#e0a100', label: 'Expiring soon' },
  expired: { color: '#94a3b8', label: 'Expired' },
  ended: { color: '#c1443c', label: 'Ended' },
}

function timeLeft(iso, now) {
  if (!iso) return 'No expiry'
  const ms = new Date(iso).getTime() - now
  if (ms <= 0) return 'Expired'
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24)
  if (d >= 2) return `${d}d ${h % 24}h left`
  if (h >= 1) return `${h}h ${m % 60}m left`
  return `${Math.max(1, m)}m left`
}
function ago(iso, now) {
  if (!iso) return ''
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { window.prompt('Copy this link:', text); return false }
}

function Switch({ on, onChange, label, hint, busy }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onChange} disabled={busy} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-black/5 disabled:opacity-60">
      <span className="min-w-0 flex-1">
        <span className="block text-[10.5px] font-semibold" style={{ color: 'var(--ta-ink)' }}>{label}</span>
        {hint && <span className="block text-[9px] leading-snug" style={{ color: MUTED }}>{hint}</span>}
      </span>
      <span className="relative flex h-[18px] w-[32px] shrink-0 items-center rounded-full px-[2px]" style={{ backgroundColor: on ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 35%, transparent)', justifyContent: on ? 'flex-end' : 'flex-start', transition: 'background-color 160ms ease-out' }}>
        <motion.span layout transition={POP} className="h-[14px] w-[14px] rounded-full bg-white shadow" />
      </span>
    </button>
  )
}

function IconBtn({ children, onClick, title, active, danger, disabled, wide }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      whileHover={disabled ? undefined : { scale: 1.06 }}
      whileTap={disabled ? undefined : { scale: 0.9 }}
      transition={POP}
      className={`flex h-7 items-center justify-center gap-1 rounded-lg border text-[10px] font-semibold disabled:opacity-50 ${wide ? 'flex-1 px-2' : 'w-7'}`}
      style={{
        borderColor: danger ? '#c1443c' : active ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 40%, transparent)',
        color: danger ? '#c1443c' : active ? 'var(--ta-accent)' : 'var(--ta-ink)',
        backgroundColor: active ? 'color-mix(in srgb, var(--ta-accent) 14%, transparent)' : 'transparent',
      }}
    >
      {children}
    </motion.button>
  )
}

function QrBox({ url }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let alive = true
    import('qrcode').then((m) => (m.default || m).toDataURL(url, { margin: 1, width: 220, color: { dark: '#111111', light: '#ffffff' } })).then((d) => alive && setSrc(d)).catch(() => alive && setSrc('fail'))
    return () => { alive = false }
  }, [url])
  return (
    <div className="flex items-center gap-3 rounded-lg p-2" style={{ backgroundColor: 'var(--ta-bg)' }}>
      <div className="flex h-[96px] w-[96px] shrink-0 items-center justify-center overflow-hidden rounded-md bg-white">
        {src && src !== 'fail' ? <img src={src} alt="QR code of the share link" className="h-full w-full" /> : src === 'fail' ? <span className="px-1 text-center text-[9px] text-black/60">QR unavailable</span> : <Loader2 size={16} className="animate-spin text-black/50" />}
      </div>
      <p className="text-[10px] leading-snug" style={{ color: MUTED }}>Scan with a phone camera to open this link on another device.</p>
    </div>
  )
}

function LinkCard({ link, opinion, now, reduce }) {
  const st = useTradeShareStore.getState
  const showToast = useUiStore.getState().showToast
  const status = statusOf(link, now)
  const meta = STATUS[status]
  const active = status === 'live' || status === 'soon'
  const url = tradeShareUrl(link.id)
  const title = link.filters?.name || link.summary || 'All trades'
  const [panel, setPanel] = useState(null) // 'qr' | 'settings' | null
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)
  const inputRef = useRef(null)

  useEffect(() => { if (editing) inputRef.current?.select() }, [editing])

  const progress = useMemo(() => {
    if (!link.expiresAt || !link.createdAt) return null
    const a = new Date(link.createdAt).getTime(), b = new Date(link.expiresAt).getTime()
    return b > a ? Math.min(1, Math.max(0, (now - a) / (b - a))) : 1
  }, [link.expiresAt, link.createdAt, now])

  const run = async (key, fn, ok) => {
    setBusy(key)
    const r = await fn()
    setBusy(null)
    showToast(r?.error ? r.error : ok)
    return r
  }

  const doCopy = async () => {
    const ok = await copyText(url)
    showToast(ok ? 'Link copied to clipboard' : 'Link ready — copy it manually')
    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1400) }
  }
  const doShare = async () => {
    if (navigator.share) { try { await navigator.share({ title: `Trades · ${title}`, url }) } catch { /* cancelled */ } } else doCopy()
  }
  const saveName = async () => {
    setEditing(false)
    const name = draft.trim()
    if (name === title || (!name && !link.filters?.name)) return
    await run('name', () => st().updateSettings(link.id, { name: name || undefined }), 'Link renamed')
  }
  const syncAfter = async () => {
    const trades = useTradeAnalysisStore.getState()
    const uid = (await import('../../store/authStore')).useAuthStore.getState().user?.id
    if (uid) st().syncActiveLinks({ userId: uid, trades: trades.trades, validationRules: trades.validationRules, force: true })
  }
  const toggle = async (key, on) => {
    const r = await run(key, () => st().updateSettings(link.id, { [key]: on }), 'Link updated')
    if (!r?.error && key === 'hideValidation') syncAfter()
  }

  return (
    <motion.div
      layout={reduce ? false : 'position'}
      initial={reduce ? false : { opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92, height: 0, marginTop: 0, marginBottom: 0 }}
      transition={SPRING}
      className="relative flex flex-col gap-2 overflow-hidden rounded-xl border p-2.5"
      style={{ borderColor: `color-mix(in srgb, ${meta.color} 35%, var(--ta-slate))`, backgroundColor: 'color-mix(in srgb, var(--ta-surface) 60%, transparent)', opacity: active ? 1 : 0.9 }}
    >
      {/* status stripe */}
      <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: meta.color }} />

      <div className="flex items-start gap-2 pl-1">
        <span className="relative mt-[5px] flex h-2 w-2 shrink-0">
          {active && !reduce && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ backgroundColor: meta.color }} />}
          <span className="relative inline-flex h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
        </span>
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              ref={inputRef}
              value={draft}
              maxLength={60}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') { setDraft(title); setEditing(false) } }}
              className="w-full rounded border bg-transparent px-1 py-0.5 text-[11.5px] font-bold outline-none"
              style={{ borderColor: 'var(--ta-accent)', color: 'var(--ta-ink)' }}
            />
          ) : (
            <button type="button" onClick={() => { setDraft(title); setEditing(true) }} className="group flex max-w-full items-center gap-1 text-left" title="Rename this link">
              <span className="truncate text-[11.5px] font-bold" style={{ color: 'var(--ta-ink)' }}>{title}</span>
              <Pencil size={9} className="shrink-0 opacity-0 transition-opacity group-hover:opacity-70" style={{ color: MUTED }} />
            </button>
          )}
          {link.filters?.name && link.summary && <p className="truncate text-[9px]" style={{ color: MUTED }} title={link.summary}>{link.summary}</p>}
        </div>
        <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wide" style={{ backgroundColor: `color-mix(in srgb, ${meta.color} 16%, transparent)`, color: meta.color }}>{meta.label}</span>
      </div>

      {/* stats */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1 text-[9.5px]" style={{ color: MUTED }}>
        <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--ta-ink)' }}><Eye size={10} />{link.viewCount || 0} view{link.viewCount === 1 ? '' : 's'}</span>
        {opinion && <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--ta-ink)' }}><MessagesSquare size={10} />{link.commentCount || 0}</span>}
        {link.tradeCount != null && <span className="flex items-center gap-1"><Layers size={10} />{link.tradeCount} trade{link.tradeCount === 1 ? '' : 's'}</span>}
        <span className="flex items-center gap-1"><Clock3 size={10} />{active ? timeLeft(link.expiresAt, now) : `Created ${ago(link.createdAt, now)}`}</span>
      </div>

      {/* expiry runway */}
      {active && progress != null && (
        <div className="ml-1 h-[3px] overflow-hidden rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-slate) 22%, transparent)' }} title={link.expiresAt ? `Expires ${new Date(link.expiresAt).toLocaleString()}` : ''}>
          <motion.div className="h-full rounded-full" style={{ backgroundColor: meta.color }} initial={{ width: 0 }} animate={{ width: `${(1 - progress) * 100}%` }} transition={{ duration: 0.9, ease: EASE }} />
        </div>
      )}

      {/* actions */}
      <div className="flex items-center gap-1.5 pl-1">
        {active ? (
          <>
            <motion.button type="button" onClick={doCopy} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.95 }} transition={POP} className="relative flex h-7 flex-1 items-center justify-center gap-1 overflow-hidden rounded-lg text-[10.5px] font-bold" style={{ backgroundColor: copied ? '#3fa66a' : 'var(--ta-accent)', color: '#fffcf2', transition: 'background-color 160ms ease-out' }}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={copied ? 'c' : 'n'} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.14 }} className="flex items-center gap-1">
                  {copied ? <><Check size={11} /> Copied!</> : <><Copy size={11} /> Copy link</>}
                </motion.span>
              </AnimatePresence>
            </motion.button>
            <IconBtn title="Open in a new tab" onClick={() => window.open(url, '_blank', 'noopener')}><ExternalLink size={12} /></IconBtn>
            <IconBtn title="Share…" onClick={doShare}><Share2 size={12} /></IconBtn>
            <IconBtn title="QR code" active={panel === 'qr'} onClick={() => setPanel((p) => (p === 'qr' ? null : 'qr'))}><QrCode size={12} /></IconBtn>
            <IconBtn title="Link settings" active={panel === 'settings'} onClick={() => setPanel((p) => (p === 'settings' ? null : 'settings'))}><Settings2 size={12} /></IconBtn>
            <IconBtn
              title="End this link"
              danger
              disabled={busy === 'end'}
              onClick={async () => {
                if (!window.confirm('End this share link? Anyone with it will see "link ended" from now on.')) return
                await run('end', () => st().end(link.id).then(() => ({})), 'Share link ended')
              }}
            >
              {busy === 'end' ? <Loader2 size={11} className="animate-spin" /> : <Square size={11} />}
            </IconBtn>
          </>
        ) : (
          <>
            <IconBtn wide title="Bring this link back to life for 7 days" disabled={busy === 'restore'} onClick={() => run('restore', () => st().restore(link.id, '7d'), 'Link is live again for 7 days')}>
              {busy === 'restore' ? <Loader2 size={11} className="animate-spin" /> : <Undo2 size={12} />} Reactivate · 7 days
            </IconBtn>
            <IconBtn
              title="Delete permanently"
              danger
              disabled={busy === 'del'}
              onClick={async () => {
                if (!window.confirm('Delete this link permanently? Its comments are removed too.')) return
                await run('del', () => st().remove(link.id), 'Link deleted')
              }}
            >
              {busy === 'del' ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={12} />}
            </IconBtn>
          </>
        )}
      </div>

      <AnimatePresence initial={false}>
        {panel && active && (
          <motion.div
            key={panel}
            initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE }}
            className="overflow-hidden pl-1"
          >
            {panel === 'qr' ? (
              <QrBox url={url} />
            ) : (
              <div className="flex flex-col gap-1.5 rounded-lg p-1.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
                <Switch on={link.filters?.blurChartName !== false} busy={busy === 'blurChartName'} onChange={() => toggle('blurChartName', !(link.filters?.blurChartName !== false))} label="Blur username on charts" hint="Hides the TradingView name, even when zoomed" />
                <Switch on={!!link.filters?.hideValidation} busy={busy === 'hideValidation'} onChange={() => toggle('hideValidation', !link.filters?.hideValidation)} label="Hide validation details" hint="Rule badges & checklist score stay private" />
                <div className="flex flex-col gap-1 px-1.5 pb-0.5 pt-1">
                  <span className="text-[9px] font-bold uppercase tracking-wide" style={{ color: MUTED }}>Extend expiry</span>
                  <div className="flex flex-wrap gap-1">
                    {[['24h', '+24 hours'], ['7d', '+7 days'], ['30d', '+30 days'], ['never', 'No expiry']].map(([v, label]) => (
                      <motion.button key={v} type="button" whileTap={{ scale: 0.92 }} disabled={busy === 'ext'} onClick={() => run('ext', () => st().extendExpiry(link.id, v), v === 'never' ? 'Link never expires now' : `Expiry extended ${label.replace('+', 'by ')}`)} className="rounded-full border px-2 py-0.5 text-[9.5px] font-semibold disabled:opacity-50" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 45%, transparent)', color: 'var(--ta-ink)' }}>
                        {label}
                      </motion.button>
                    ))}
                  </div>
                </div>
                <p className="px-1.5 pb-0.5 text-[8.5px] leading-snug" style={{ color: MUTED }}>Created {new Date(link.createdAt).toLocaleString()} · ID {link.id}</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// "Your links" — everything comes from the server, so it is the same list on every device.
export default function ShareLinksPanel({ opinion, userId }) {
  const reduce = useReducedMotion()
  const allLinks = useTradeShareStore((s) => s.links)
  const pulling = useTradeShareStore((s) => s.pulling)
  const lastPulledAt = useTradeShareStore((s) => s.lastPulledAt)
  const [tab, setTab] = useState('active')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('new')
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (!userId) return undefined
    const pull = () => useTradeShareStore.getState().pullFromServer(userId)
    pull()
    const t = setInterval(pull, 30000)
    const c = setInterval(() => setNow(Date.now()), 30000)
    return () => { clearInterval(t); clearInterval(c) }
  }, [userId])

  const mine = useMemo(() => allLinks.filter((l) => !!l.filters?.opinion === opinion), [allLinks, opinion])
  const isActive = (l) => { const s = statusOf(l, now); return s === 'live' || s === 'soon' }
  const activeList = mine.filter(isActive)
  const historyList = mine.filter((l) => !isActive(l))
  const base = tab === 'active' ? activeList : historyList
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    let out = needle ? base.filter((l) => `${l.filters?.name || ''} ${l.summary || ''} ${l.id}`.toLowerCase().includes(needle)) : base.slice()
    if (sort === 'views') out.sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0))
    else if (sort === 'expiring') out.sort((a, b) => (a.expiresAt ? new Date(a.expiresAt).getTime() : Infinity) - (b.expiresAt ? new Date(b.expiresAt).getTime() : Infinity))
    else out.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    return out
  }, [base, q, sort])

  if (!userId && mine.length === 0) return null
  const totalViews = activeList.reduce((n, l) => n + (l.viewCount || 0), 0)

  return (
    <div className="flex flex-col gap-2 border-t pt-2.5" style={{ borderColor: 'var(--ta-slate)' }}>
      {/* header */}
      <div className="flex items-center gap-2">
        <span className="text-[9.5px] font-bold uppercase tracking-wide" style={{ color: MUTED }}>Your links</span>
        <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold tabular-nums" style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}>{mine.length}</span>
        <span className="ml-auto flex items-center gap-1 text-[9px]" style={{ color: MUTED }} title="This list is saved to your account — it shows the same links on every device you log in on.">
          <CloudCheck size={11} style={{ color: '#3fa66a' }} />
          {pulling ? 'Syncing…' : lastPulledAt ? `Synced ${ago(new Date(lastPulledAt).toISOString(), now)}` : 'Cloud'}
        </span>
        <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={() => userId && useTradeShareStore.getState().pullFromServer(userId)} title="Refresh the list from your account" aria-label="Refresh links" className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/10" style={{ color: 'var(--ta-ink)' }}>
          <motion.span className="flex" animate={pulling ? { rotate: 360 } : { rotate: 0 }} transition={pulling ? { duration: 0.8, repeat: Infinity, ease: 'linear' } : { duration: 0.2 }}><RefreshCw size={12} /></motion.span>
        </motion.button>
      </div>

      {/* overview */}
      {mine.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { k: 'Live', v: activeList.length, c: '#3fa66a' },
            { k: 'Total views', v: totalViews, c: 'var(--ta-accent)' },
            { k: 'History', v: historyList.length, c: '#94a3b8' },
          ].map((s) => (
            <div key={s.k} className="rounded-lg px-2 py-1.5" style={{ backgroundColor: `color-mix(in srgb, ${s.c} 12%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${s.c} 25%, transparent)` }}>
              <motion.p key={s.v} initial={reduce ? false : { y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={POP} className="text-[14px] font-extrabold leading-none tabular-nums" style={{ color: s.c }}>{s.v}</motion.p>
              <p className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-wide" style={{ color: MUTED }}>{s.k}</p>
            </div>
          ))}
        </div>
      )}

      {/* tabs + search + sort */}
      {mine.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative flex items-center gap-0.5 rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
            {[['active', 'Active', Link2], ['history', 'History', History]].map(([id, label, Icon]) => (
              <button key={id} type="button" onClick={() => setTab(id)} className="relative flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold" style={{ color: tab === id ? '#fffcf2' : 'var(--ta-ink)', transition: 'color 160ms ease-out' }}>
                {tab === id && <motion.span layoutId="links-tab" transition={SPRING} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)' }} />}
                <Icon size={10} className="relative" /><span className="relative">{label}</span>
              </button>
            ))}
          </div>
          <label className="flex min-w-[90px] flex-1 items-center gap-1 rounded-full px-2 py-1" style={{ backgroundColor: 'var(--ta-bg)' }}>
            <Search size={10} style={{ color: MUTED }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search links…" className="w-full min-w-0 bg-transparent text-[10px] outline-none" style={{ color: 'var(--ta-ink)' }} />
            {q && <button type="button" onClick={() => setQ('')} aria-label="Clear search"><X size={10} style={{ color: MUTED }} /></button>}
          </label>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort links" className="rounded-full border-0 px-2 py-1 text-[10px] font-semibold outline-none" style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}>
            <option value="new">Newest</option>
            <option value="views">Most viewed</option>
            <option value="expiring">Expiring soon</option>
          </select>
        </div>
      )}

      {/* list */}
      <div className="flex flex-col gap-2">
        <AnimatePresence initial={false} mode="popLayout">
          {list.map((l) => <LinkCard key={l.id} link={l} opinion={opinion} now={now} reduce={reduce} />)}
        </AnimatePresence>
        {list.length === 0 && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-lg py-5 text-center text-[10.5px]" style={{ color: MUTED, backgroundColor: 'var(--ta-bg)' }}>
            {pulling && mine.length === 0 ? 'Loading your links…' : q ? `No link matches “${q}”` : tab === 'active' ? 'No live links yet — generate one above.' : 'Ended and expired links will show up here.'}
          </motion.p>
        )}
      </div>

      {tab === 'active' && activeList.length > 1 && !q && (
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm(`End all ${activeList.length} live links? Anyone who has them will see "link ended".`)) return
            for (const l of activeList) await useTradeShareStore.getState().end(l.id)
            useUiStore.getState().showToast('All live links ended')
          }}
          className="self-end text-[9.5px] font-semibold underline-offset-2 hover:underline"
          style={{ color: '#c1443c' }}
        >
          End all live links
        </button>
      )}
    </div>
  )
}
