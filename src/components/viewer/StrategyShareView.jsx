import { openColumnGallery } from '../../lib/imageGallery'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import {
  Microscope,
  FlaskConical,
  Camera,
  Table2,
  LineChart,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Link2Off,
  Clock,
  SearchX,
  ServerCog,
  Lock,
  Filter,
  X,
  StickyNote,
  ExternalLink,
  Star,
  Check,
  Pencil,
  CalendarDays,
  CalendarCheck2,
  SlidersHorizontal,
  Rows3,
} from 'lucide-react'
import ShareHeadChip from './ShareHeadChip'
import { fetchStrategyShare, registerStrategyShareView, editStrategyShare } from '../../lib/strategyShare'
import { tradeThemeCssVars, tradeHeaderCssVars, themeBackdropClass, hasThemedBackdrop } from '../../theme/tradeAnalysisThemes'
import {
  MONTH_NAMES,
  WEEKDAY_SHORT,
  WEEKDAY_COLORS,
  daysInMonth,
  dateKey,
  defaultFieldWidth,
  optionTextStyle,
  SELECT_COLORS,
} from '../../utils/strategyTesterFields'
import ShareEditCell from './ShareEditCell'
import ShareLoader from './ShareLoader'
import { categoriesOf, rowHasOption, rowHasValue, computeBreakdown } from '../../utils/strategyBreakdown'
import { computeStats } from '../../utils/strategyStats'
import StrategyCompare from '../strategy-tester/StrategyCompare'
import ShareMonthsCalendar from './ShareMonthsCalendar'
import ShareFilterStats from './ShareFilterStats'
import StrategyDeepAnalysis from '../strategy-tester/StrategyDeepAnalysis'
import StrategySimulation from '../strategy-tester/StrategySimulation'
import { Card, Grid, Stat, HBar, SectionHeader, fmtPct, CountUp } from '../trade-analysis/analysis/primitives'
import { useUiStore } from '../../store/uiStore'
import ImageLightbox from '../common/ImageLightbox'
import { LITE, thumbUrl, liteImgProps, useProgressiveCount } from '../../lib/perfMode'
import { preloadFull, fallbackToOriginal } from '../../lib/fastImage'
import { takePrefetchedStrategyShare } from '../../lib/strategyShare'

const EASE = [0.23, 1, 0.32, 1]

const ERRORS = {
  ended: { icon: Link2Off, accent: '#eb5e28', title: 'This link was closed', message: 'The owner turned this share link off.' },
  expired: { icon: Clock, accent: '#e8871e', title: 'This link has expired', message: 'Its viewing window has run out.' },
  'not-found': { icon: SearchX, accent: '#dc2626', title: "This link isn't valid", message: 'It looks broken, mistyped, or the strategy it pointed to is gone.' },
  'not-configured': { icon: ServerCog, accent: '#6b7280', title: "Can't open this link yet", message: 'Sharing isn’t set up on this deployment.' },
}

function ErrorScreen({ kind, onRetry }) {
  const cfg = ERRORS[kind] || ERRORS['not-found']
  const Icon = cfg.icon
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-[#ecebe4] px-6 text-[#242423]">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="flex max-w-sm flex-col items-center gap-3 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: `${cfg.accent}1f`, color: cfg.accent }}>
          <Icon size={26} />
        </span>
        <h1 className="text-lg font-bold">{cfg.title}</h1>
        <p className="text-sm opacity-70">{cfg.message}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-1 rounded-full px-4 py-1.5 text-xs font-semibold text-white" style={{ backgroundColor: cfg.accent }}>
            Try again
          </button>
        )}
      </motion.div>
    </div>
  )
}

// Read-only version of the Table cells — same look, nothing editable.
// Cells you type in: the input fills the whole box, not a thin strip in it.
const TYPED_CELLS = new Set(['text', 'number', 'pnl', 'time'])

function ReadOnlyCell({ field, value }) {
  const dash = <span style={{ color: 'var(--ta-slate)', opacity: 0.5 }}>—</span>
  const empty = value == null || value === '' || (Array.isArray(value) && value.length === 0)
  const tag = (label, color) => (
    <span className="rounded-[3px] px-1.5 py-[1px] text-[8.5px] font-bold" style={{ backgroundColor: color, color: '#fffcf2' }}>
      {label}
    </span>
  )
  switch (field.type) {
    case 'image':
      return value ? (
        <button type="button" data-st-img={value} onPointerEnter={() => preloadFull(value)} onPointerDown={() => preloadFull(value)} onClick={(e) => openColumnGallery(e.currentTarget, value, null)} className="h-6 w-9 overflow-hidden rounded-[3px] border transition-transform hover:scale-[1.15]" style={{ borderColor: 'var(--tad-border)' }}>
          <img src={thumbUrl(value, 112, 76)} onError={fallbackToOriginal(value)} alt="" decoding="async" className="h-full w-full object-cover" {...liteImgProps} />
        </button>
      ) : (
        dash
      )
    case 'text':
      return empty ? dash : <span className="ssv-text font-extrabold uppercase tracking-wide">{value}</span>
    case 'buysell':
      return value === 'buy' ? tag('Buy', '#16a34a') : value === 'sell' ? tag('Sell', '#dc2626') : dash
    case 'sltarget': {
      const k = typeof value === 'string' ? value : value?.sl ? 'sl' : value?.target ? 'target' : null
      return k === 'sl' ? tag('SL', '#dc2626') : k === 'target' ? tag('Target', '#16a34a') : dash
    }
    case 'outcome':
      return value === 'win' ? tag('Win', '#16a34a') : value === 'loss' ? tag('Loss', '#dc2626') : value === 'be' ? tag('BE', '#64748b') : dash
    case 'select':
    case 'multiselect':
    case 'checkbox': {
      if (field.type === 'checkbox' && !(field.options || []).length) return value === true ? <Check size={12} style={{ color: '#16a34a' }} /> : dash
      const ids = Array.isArray(value) ? value : value ? [value] : []
      const opts = (field.options || []).filter((o) => ids.includes(o.id))
      if (!opts.length) return dash
      return (
        <span className="flex flex-wrap justify-center gap-0.5">
          {opts.map((o) => (
            <span key={o.id} className="rounded-[4px] px-1.5 py-[1px] text-[9px] font-semibold" style={{ backgroundColor: `${o.color}26`, color: o.color, ...optionTextStyle(o) }}>
              {o.label}
            </span>
          ))}
        </span>
      )
    }
    case 'pnl': {
      if (empty) return dash
      const n = parseFloat(value)
      return <b style={{ color: n > 0 ? '#16a34a' : n < 0 ? '#dc2626' : 'var(--ta-ink)' }}>{value}</b>
    }
    case 'rating': {
      const n = Number(value) || 0
      if (!n) return dash
      return (
        <span className="flex gap-[1px]">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} size={9} fill={i <= n ? '#f59e0b' : 'none'} style={{ color: i <= n ? '#f59e0b' : 'var(--ta-slate)', opacity: i <= n ? 1 : 0.4 }} />
          ))}
        </span>
      )
    }
    case 'notes':
      return empty ? dash : (
        <span className="flex items-center gap-0.5" title={value}>
          <StickyNote size={10} style={{ color: 'var(--ta-accent)' }} />
          <span className="max-w-[160px] truncate text-[9px]">{value}</span>
        </span>
      )
    case 'link':
      return empty ? dash : (
        <a href={/^https?:\/\//i.test(value) ? value : `https://${value}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-0.5 text-[9px] underline" style={{ color: 'var(--ta-accent)' }}>
          <span className="max-w-[120px] truncate">{value}</span>
          <ExternalLink size={9} />
        </a>
      )
    default:
      return empty ? dash : <span className="text-[10px] font-medium">{String(value)}</span>
  }
}

// A visitor counts as ONE view per link: after the first open we remember it on
// this browser (localStorage → sessionStorage → memory), so refreshing or
// reopening the link never adds another view.
const viewedMemory = new Set()
const viewedKey = (id) => `ssv-viewed:${id}`
function hasViewed(id) {
  if (viewedMemory.has(id)) return true
  for (const store of ['localStorage', 'sessionStorage']) {
    try {
      if (window[store].getItem(viewedKey(id))) return true
    } catch {
      /* storage blocked */
    }
  }
  return false
}
function markViewed(id) {
  viewedMemory.add(id)
  for (const store of ['localStorage', 'sessionStorage']) {
    try {
      window[store].setItem(viewedKey(id), String(Date.now()))
    } catch {
      /* storage blocked */
    }
  }
}

// Same strategy title as the owner's Table header — the name pill (letters rise
// in one by one) plus the green BUY / red SELL chart thumbnails — read-only.
// Click a thumbnail to open it in the zoom viewer. A side with no image still
// shows its dashed BUY / SELL chip (like the owner's header), just not clickable.
const SIDE_SLOTS = [
  { key: 'buyImage', label: 'Buy', tag: 'B', c: '#16a34a', c2: '#4ade80' },
  { key: 'sellImage', label: 'Sell', tag: 'S', c: '#dc2626', c2: '#f87171' },
]
function ShareStrategyTitle({ name, strategy }) {
  const text = name || 'Strategy'
  const slots = SIDE_SLOTS
  return (
    <motion.div
      initial={{ opacity: 0, x: -14, scale: 0.94 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className="flex min-w-0 items-center gap-2"
    >
      <h1 className="st-name min-w-0" style={{ fontSize: 13, padding: '3px 10px 3px 8px' }} title={text}>
        <motion.span
          className="st-name-dot"
          aria-hidden="true"
          animate={{ scale: [1, 1.35, 1] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
        <span key={text} className="st-name-text truncate" aria-label={text}>
          {Array.from(text).map((ch, i) => (
            <span key={i} className="st-name-ch" style={{ '--i': Math.min(i, 24) }} aria-hidden="true">
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </span>
        {/* underline that draws itself once the letters have landed */}
        <motion.span
          aria-hidden
          className="pointer-events-none absolute bottom-[1px] left-2 right-2 h-[2px] origin-left rounded"
          style={{ background: 'linear-gradient(90deg, var(--ta-accent), transparent)' }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.7, delay: 0.5, ease: EASE }}
        />
      </h1>
      {slots.map((side, i) => {
        const img = strategy?.[side.key]
        return (
          <motion.button
            key={side.key}
            type="button"
            data-side={side.label.toLowerCase()}
            title={img ? `${side.label} chart — click to view` : `No ${side.label} chart added`}
            aria-label={img ? `View ${side.label} image` : `${side.label} chart not added`}
            onPointerEnter={() => preloadFull(img)}
            onPointerDown={() => preloadFull(img)}
            onClick={img ? () => useUiStore.getState().openImageLightbox(img) : undefined}
            disabled={!img}
            initial={{ opacity: 0, scale: 0.4, rotate: i ? 10 : -10 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 520, damping: 22, delay: 0.25 + i * 0.1 }}
            whileHover={img ? { scale: 1.14, y: -1 } : { scale: 1.06 }}
            whileTap={img ? { scale: 0.9 } : undefined}
            className={`st-side ${img ? 'is-set' : ''}`}
            style={{ '--sc': side.c, '--sc2': side.c2, height: 26, ...(img ? { width: 44 } : { minWidth: 44, cursor: 'default' }) }}
          >
            {img ? <img src={thumbUrl(img, 132, 78)} onError={fallbackToOriginal(img)} alt={`${side.label} chart`} draggable={false} className="st-side-img" {...liteImgProps} /> : <Camera size={12} strokeWidth={2.4} />}
            <span className="st-side-tag">{img ? side.tag : side.label}</span>
          </motion.button>
        )
      })}
    </motion.div>
  )
}

function HeaderChip({ icon: Icon, children, i = 0, tint = 'var(--ta-slate)', title }) {
  return (
    <motion.span
      title={title}
      initial={{ opacity: 0, y: 6, scale: 0.85 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 26, delay: 0.12 + i * 0.07 }}
      whileHover={{ y: -1.5, scale: 1.05 }}
      className="relative flex items-center gap-1 overflow-hidden rounded-full border px-2 py-[3px] text-[9px] font-semibold"
      style={{ borderColor: `color-mix(in srgb, ${tint} 38%, transparent)`, backgroundColor: `color-mix(in srgb, ${tint} 10%, transparent)`, color: 'var(--ta-ink)' }}
    >
      {/* one soft light sweep after the chip lands */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 w-1/2"
        style={{ background: 'linear-gradient(100deg, transparent, rgba(255,255,255,0.55), transparent)' }}
        initial={{ x: '-120%' }}
        animate={{ x: '320%' }}
        transition={{ duration: 0.9, delay: 0.5 + i * 0.07, ease: 'easeInOut' }}
      />
      {Icon && <Icon size={10} style={{ color: tint }} className="relative" />}
      <span className="relative flex items-center gap-1">{children}</span>
    </motion.span>
  )
}

// Black "Win rate" pill for the header: a ring that draws itself, the % counting
// up, a light sweep and a soft breathing glow. Re-plays when the month changes.
function WinRateChip({ pct, wins, losses, label }) {
  const R = 11
  const C = 2 * Math.PI * R
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.7, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24, delay: 0.1 }}
      whileHover={{ scale: 1.06, y: -1 }}
      whileTap={{ scale: 0.97 }}
      title={`${label}: ${wins} win · ${losses} loss (this month)`}
      className="relative flex items-center gap-2 overflow-hidden rounded-full py-1 pl-1.5 pr-3"
      style={{ backgroundColor: '#0b0b0c', color: '#fff' }}
    >
      {/* breathing glow: box-shadow can't run on the compositor, so it repaints
          every frame forever — desktop only. */}
      {!LITE && <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-full"
        animate={{ boxShadow: ['0 0 0 0 rgba(255,255,255,0.0)', '0 0 14px 2px rgba(255,255,255,0.22)', '0 0 0 0 rgba(255,255,255,0.0)'] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      />}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 w-1/3"
        style={{ background: 'linear-gradient(100deg, transparent, rgba(255,255,255,0.35), transparent)' }}
        initial={{ x: '-150%' }}
        animate={{ x: '450%' }}
        transition={{ duration: 1.1, delay: 0.6, ease: 'easeInOut' }}
      />
      <svg width="28" height="28" viewBox="0 0 28 28" className="relative shrink-0 -rotate-90">
        <circle cx="14" cy="14" r={R} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="3" />
        <motion.circle
          cx="14"
          cy="14"
          r={R}
          fill="none"
          stroke="#4ade80"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          animate={{ strokeDashoffset: C * (1 - Math.min(100, Math.max(0, pct)) / 100) }}
          transition={{ duration: 1.1, delay: 0.25, ease: EASE }}
        />
      </svg>
      <span className="relative flex flex-col leading-none">
        <span className="text-[7.5px] font-bold uppercase tracking-[0.12em] text-white/60">Win rate</span>
        <span className="mt-[3px] text-[14px] font-extrabold tabular-nums">
          <CountUp value={pct} duration={1.1} formatter={(v) => `${v.toFixed(0)}%`} />
        </span>
      </span>
      <span className="relative ml-0.5 flex flex-col gap-[2px] border-l border-white/15 pl-2 text-[8px] font-bold leading-none tabular-nums">
        <span style={{ color: '#4ade80' }}>{wins} {label === 'Target' ? 'TP' : 'W'}</span>
        <span style={{ color: '#f87171' }}>{losses} {label === 'Target' ? 'SL' : 'L'}</span>
      </span>
    </motion.div>
  )
}

function timeAgo(iso) {
  if (!iso) return ''
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}

// Apply one visitor edit to the shared payload (pure) — used for the instant,
// optimistic update; the same edit is also sent to the link.
function patchPayload(p, op) {
  if (!p) return p
  if (op.k === 'cell') return { ...p, entries: { ...(p.entries || {}), [op.rk]: { ...((p.entries || {})[op.rk] || {}), [op.f]: op.v } } }
  if (op.k === 'addOption') {
    return {
      ...p,
      strategy: {
        ...p.strategy,
        fields: p.strategy.fields.map((f) =>
          f.id !== op.f || (f.options || []).some((o) => o.id === op.o.id) ? f : { ...f, options: [...(f.options || []), op.o] }
        ),
      },
    }
  }
  return p
}

// Table row. Desktop: the same fade-up motion row as before. Phone / tablet: a
// plain <tr> — a transform on a row with a sticky first cell forces the whole
// row into its own layer and re-rasters it while scrolling sideways.
function ShareRow({ i, children, ...rest }) {
  if (LITE) return <tr {...rest}>{children}</tr>
  return (
    <motion.tr
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay: Math.min(i, 14) * 0.012, ease: EASE }}
      {...rest}
    >
      {children}
    </motion.tr>
  )
}

// Phone / tablet: the "updated 3 min ago" text refreshes itself, so the
// 30-second tick no longer re-renders the whole table mid-scroll.
function TimeAgo({ iso }) {
  const [, setN] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setN((n) => n + 1), 30000)
    return () => clearInterval(t)
  }, [])
  return timeAgo(iso)
}


// `?strategyShare=<id>` — a read-only Table + Analysis for ONE strategy.
// Rendered by main.jsx instead of <App/>, so it never touches the visitor's
// own projects, account or local data.
export default function StrategyShareView({ shareId }) {
  const [state, setState] = useState({ status: 'loading', row: null, error: null })
  const [refreshing, setRefreshing] = useState(false)
  const [views, setViews] = useState(null)
  const counted = useRef(false)
  const [notice, setNotice] = useState('')
  const noticeTimer = useRef(0)
  const flash = useCallback((msg) => {
    setNotice(msg)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(''), 3200)
  }, [])
  const [, setTick] = useState(0)
  useEffect(() => {
    if (LITE) return undefined // phones: <TimeAgo> ticks on its own
    const t = setInterval(() => setTick((n) => n + 1), 30000)
    return () => clearInterval(t)
  }, [])
  const now = new Date()
  const [ym, setYm] = useState({ year: now.getFullYear(), month: now.getMonth() })
  const [tab, setTab] = useState('table')
  const [deepOpen, setDeepOpen] = useState(false)
  const [simOpen, setSimOpen] = useState(false)
  const [onlyLogged, setOnlyLogged] = useState(true)
  const [tblScrolled, setTblScrolled] = useState(false)
  const [loaderDone, setLoaderDone] = useState(false)
  const [filter, setFilter] = useState({})
  const [filterOpen, setFilterOpen] = useState(false)
  const filterRootRef = useRef(null)
  useEffect(() => {
    if (!filterOpen) return
    const onDown = (e) => filterRootRef.current && !filterRootRef.current.contains(e.target) && setFilterOpen(false)
    const onKey = (e) => e.key === 'Escape' && setFilterOpen(false)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [filterOpen])

  const load = async (initial) => {
    if (!initial) setRefreshing(true)
    // First load: reuse the request main.jsx started while this screen's code
    // was still downloading (null if there wasn't one).
    const res = (initial && (await takePrefetchedStrategyShare(shareId))) || (await fetchStrategyShare(shareId))
    if (res.error) setState({ status: 'error', row: null, error: res.error })
    else {
      setState({ status: 'ready', row: res.data, error: null })
      setViews(res.data.view_count ?? null)
      // Count this visitor once per link — refreshes / reopens don't add views.
      if (initial && !counted.current) {
        counted.current = true
        if (!hasViewed(shareId)) {
          registerStrategyShareView(shareId).then((n) => {
            if (n == null) return
            markViewed(shareId)
            setViews(n)
          })
        }
      }
    }
    setRefreshing(false)
  }

  useEffect(() => {
    load(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareId])

  // ── Viewer editing (only when the owner switched "Allow viewers to edit" ON) ──
  const editable = state.status === 'ready' && state.row?.allow_edit === true
  const editVersion = useRef(0) // bumps on every local edit, so a slow refresh can't undo it
  const timers = useRef(new Map()) // `${rk}|${field}` → { t, op } — typing is sent after a short pause
  const sendOp = useCallback(
    async (op) => {
      const res = await editStrategyShare(shareId, op)
      if (!res.error) return
      if (res.error === 'disabled') {
        setState((st) => (st.row ? { ...st, row: { ...st.row, allow_edit: false } } : st))
        flash('The owner turned editing off — this link is view-only now.')
      } else if (res.error === 'ended') flash('This link was closed — your last change was not saved.')
      else if (res.error === 'too-large') flash('That value is too large to save.')
      else flash('Could not save your change — check your connection.')
    },
    [shareId, flash]
  )
  const queueEdit = useCallback(
    (op) => {
      editVersion.current += 1
      setState((st) => (st.row ? { ...st, row: { ...st.row, payload: patchPayload(st.row.payload, op) } } : st))
      if (op.k !== 'cell') {
        sendOp(op) // new options go straight away, before any cell that uses them
        return
      }
      const key = `${op.rk}|${op.f}`
      const cur = timers.current.get(key)
      if (cur) clearTimeout(cur.t)
      const t = setTimeout(() => {
        timers.current.delete(key)
        sendOp(op)
      }, 450)
      timers.current.set(key, { t, op })
    },
    [sendOp]
  )
  const flushEdits = useCallback(() => {
    timers.current.forEach(({ t, op }) => {
      clearTimeout(t)
      sendOp(op)
    })
    timers.current.clear()
  }, [sendOp])
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flushEdits() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flushEdits)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flushEdits)
    }
  }, [flushEdits])
  const onCell = useCallback((rk, f, v) => queueEdit({ k: 'cell', rk, f, v }), [queueEdit])
  const viewerApi = useMemo(
    () => ({
      addOption: (fieldId, label) => {
        const id = `v${Math.random().toString(36).slice(2, 9)}`
        const n = state.row?.payload?.strategy?.fields?.find((f) => f.id === fieldId)?.options?.length || 0
        queueEdit({ k: 'addOption', f: fieldId, o: { id, label: String(label).trim().slice(0, 60), color: SELECT_COLORS[(n + 1) % SELECT_COLORS.length] } })
        return id
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queueEdit, state.row?.payload?.strategy]
  )
  // The owner's changes and other visitors' edits show up by themselves.
  useEffect(() => {
    if (state.status !== 'ready') return undefined
    const poll = setInterval(async () => {
      if (document.visibilityState !== 'visible' || timers.current.size) return
      const v = editVersion.current
      const res = await fetchStrategyShare(shareId)
      if (res.error || v !== editVersion.current || timers.current.size) return
      setState((st) => {
        if (!st.row) return st
        const same = st.row.updated_at === res.data.updated_at && st.row.allow_edit === res.data.allow_edit
        return same ? st : { status: 'ready', row: res.data, error: null }
      })
    }, 15000)
    return () => clearInterval(poll)
  }, [state.status, shareId])
  // "Logged" is always the starting view (also for editable links); "All days" is one tap away.

  const payload = state.row?.payload
  const strategy = payload?.strategy
  const entries = payload?.entries
  const extra = payload?.rows || {}
  const theme = state.row?.theme_name

  // Open on the latest month that actually has entries.
  const seeded = useRef(false)
  useEffect(() => {
    if (!entries || seeded.current) return
    seeded.current = true
    const keys = Object.keys(entries).filter((k) => /^\d{4}-\d{2}/.test(k)).sort()
    if (keys.length) {
      const last = keys[keys.length - 1]
      setYm({ year: Number(last.slice(0, 4)), month: Number(last.slice(5, 7)) - 1 })
    }
  }, [entries])

  const cats = useMemo(() => (strategy ? categoriesOf(strategy) : []), [strategy])
  const filterActive = Object.keys(filter).length > 0
  const passes = (row) => {
    if (!filterActive) return true
    if (!row) return false
    return cats.every((c) => !filter[c.fieldId] || filter[c.fieldId].some((k) => rowHasOption(row, c, k)))
  }

  const { year, month } = ym
  const rows = useMemo(() => {
    if (!strategy) return []
    const out = []
    for (let day = 1; day <= daysInMonth(year, month); day++) {
      const base = dateKey(year, month, day)
      const wd = new Date(year, month, day).getDay()
      ;[null, ...(extra[base] || [])].forEach((id, n) => {
        const rk = id ? `${base}#${id}` : base
        const row = entries?.[rk]
        if (onlyLogged && !rowHasValue(strategy, row)) return
        if (!passes(row)) return
        out.push({ rk, day, wd, n, row })
      })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strategy, entries, extra, year, month, onlyLogged, filter])

  // Live totals use only logged rows (empty days don't count as entries).
  const statRows = useMemo(() => (strategy ? rows.filter((r) => rowHasValue(strategy, r.row)) : []), [rows, strategy])

  const shownCount = useProgressiveCount(rows.length, `${year}-${month}-${onlyLogged}-${JSON.stringify(filter)}-${tab}`)

  const stats = useMemo(() => (strategy ? computeStats(strategy, entries, year, month) : null), [strategy, entries, year, month])
  const breakdown = useMemo(() => (strategy ? computeBreakdown(strategy, entries, year, month) : null), [strategy, entries, year, month])

  const shift = (d) =>
    setYm(({ year: y, month: m }) => {
      const t = new Date(y, m + d, 1)
      return { year: t.getFullYear(), month: t.getMonth() }
    })

  const winRate = (() => {
    if (!breakdown) return null
    const slCat = breakdown.categories.find((c) => c.type === 'sltarget')
    if (slCat) {
      const sl = slCat.options.find((o) => o.key === 'sl')?.count || 0
      const tp = slCat.options.find((o) => o.key === 'target')?.count || 0
      if (sl + tp > 0) return { pct: (tp / (sl + tp)) * 100, wins: tp, losses: sl, label: 'Target' }
    }
    if (stats?.hasOutcome && stats.winRatePct != null) return { pct: stats.winRatePct, wins: stats.wins, losses: stats.losses, label: 'Result' }
    return null
  })()

  if (state.status === 'loading') {
    return <ShareLoader done={false} />
  }
  // Data is in, but the window only opens after the loader has run to 100 % and played its exit.
  if (state.status === 'ready' && !loaderDone) return <ShareLoader done onDone={() => setLoaderDone(true)} />
  if (state.status === 'error') return <ErrorScreen kind={state.error} onRetry={() => { setState({ status: 'loading' }); load(true) }} />
  const accent = 'var(--ta-accent)'

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-ta-theme={theme}
        data-ta-density="dense"
        className={`flex h-screen w-screen flex-col ${themeBackdropClass(theme)}`}
        style={hasThemedBackdrop(theme) ? { ...tradeThemeCssVars(theme), ...tradeHeaderCssVars(theme) } : { backgroundColor: '#ffffff', ...tradeThemeCssVars(theme), ...tradeHeaderCssVars(theme) }}
      >
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: EASE }}
          className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-3 py-2"
          style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-slate)', color: 'var(--ta-ink)' }}
        >
          <div className="min-w-0">
            <ShareStrategyTitle name={state.row.strategy_name || strategy?.name} strategy={strategy} />
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {editable ? (
                <HeaderChip icon={Pencil} i={0} tint="#2563eb" title="The owner lets you edit this sheet — your changes are saved to the link">Can edit</HeaderChip>
              ) : (
                <HeaderChip icon={Lock} i={0} title="Read-only view">View only</HeaderChip>
              )}
              {views != null && (
                <HeaderChip icon={Eye} i={1} tint="#2563eb" title="Unique visitors — each person is counted once">
                  <CountUp value={views} duration={0.9} /> {views === 1 ? 'view' : 'views'}
                </HeaderChip>
              )}
              {state.row.updated_at && (
                <HeaderChip i={2} tint="#16a34a" title="Updates by itself while the owner edits">
                  <span className="relative flex h-1.5 w-1.5">
                    <motion.span className="absolute inset-0 rounded-full" style={{ backgroundColor: '#16a34a' }} animate={{ scale: [1, 2.6], opacity: [0.6, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }} />
                    <span className="relative h-1.5 w-1.5 rounded-full" style={{ backgroundColor: '#16a34a' }} />
                  </span>
                  updated {LITE ? <TimeAgo iso={state.row.updated_at} /> : timeAgo(state.row.updated_at)}
                </HeaderChip>
              )}
            </div>
          </div>

          <div className="flex items-center gap-0.5 rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
            {[
              { id: 'table', label: 'Table', icon: Table2 },
              { id: 'analysis', label: 'Analysis', icon: LineChart },
            ].map((t) => {
              const on = tab === t.id
              const Icon = t.icon
              return (
                <button key={t.id} type="button" onClick={() => setTab(t.id)} className="relative flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-semibold" style={{ color: on ? '#fffcf2' : 'var(--ta-ink)', transition: 'color 0.15s ease' }}>
                  {on && <motion.span layoutId="ssv-tab" transition={{ type: 'spring', stiffness: 640, damping: 40 }} className="absolute inset-0 rounded-full" style={{ backgroundColor: accent }} />}
                  <Icon size={11} className="relative" />
                  <span className="relative">{t.label}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1 rounded-full px-1 py-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
            <button type="button" onClick={() => shift(-1)} className="rounded-full p-1 hover:bg-black/5" aria-label="Previous month">
              <ChevronLeft size={12} />
            </button>
            <span className="min-w-[88px] text-center text-[10px] font-semibold">
              {MONTH_NAMES[month]} {year}
            </span>
            <button type="button" onClick={() => shift(1)} className="rounded-full p-1 hover:bg-black/5" aria-label="Next month">
              <ChevronRight size={12} />
            </button>
          </div>

          <AnimatePresence mode="wait" initial>
            {winRate && <WinRateChip key={`${year}-${month}-${Math.round(winRate.pct)}`} {...winRate} />}
          </AnimatePresence>

          <button type="button" onClick={() => load(false)} title="Refresh" className="ml-auto rounded-full p-1.5 hover:bg-black/5" style={{ color: 'var(--ta-ink)' }}>
            <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </motion.header>

        <div className={`ssv-scroll min-h-0 flex-1 ta-scroll ${tab === 'table' ? 'flex flex-col overflow-hidden' : 'overflow-y-auto'}`} style={{ color: 'var(--ta-ink)', visibility: deepOpen || simOpen ? 'hidden' : 'visible', transition: deepOpen || simOpen ? 'visibility 0s linear .26s' : 'none' }}>
          <AnimatePresence mode="wait" initial={false}>
            {tab === 'table' ? (
              <motion.div key="table" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16, ease: EASE }} className="flex min-h-0 flex-1 flex-col px-3 pb-3 pt-2">
                {/* Controls */}
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: EASE }}
                  className="relative z-40 mb-1.5 flex shrink-0 flex-wrap items-center gap-1.5"
                >
                  <div className="ssv-seg relative flex items-center rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
                    {[
                      { v: false, label: 'All days', icon: CalendarDays },
                      { v: true, label: 'Logged', icon: CalendarCheck2 },
                    ].map((o) => {
                      const on = onlyLogged === o.v
                      const Icon = o.icon
                      return (
                        <button
                          key={o.label}
                          type="button"
                          onClick={() => setOnlyLogged(o.v)}
                          title={o.v ? 'Show only days that have entries' : 'Show every day of the month'}
                          className="relative flex items-center gap-1 rounded-full px-2.5 py-[3px] text-[9px] font-semibold"
                          style={{ color: on ? '#fffcf2' : 'var(--ta-ink)', transition: 'color 0.15s ease' }}
                        >
                          {on && <motion.span layoutId="ssv-seg" transition={{ type: 'spring', stiffness: 640, damping: 40 }} className="absolute inset-0 rounded-full" style={{ backgroundColor: accent }} />}
                          <motion.span className="relative flex" animate={{ rotate: on ? 0 : -12, scale: on ? 1.08 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
                            <Icon size={10} />
                          </motion.span>
                          <span className="relative">{o.label}</span>
                        </button>
                      )
                    })}
                  </div>

                  {cats.length > 0 && (
                    <div ref={filterRootRef} className="static sm:relative">
                    <motion.button
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.93 }}
                      onClick={() => setFilterOpen((v) => !v)}
                      className="ssv-filter-btn relative flex items-center gap-1 rounded-full px-2.5 py-[5px] text-[9px] font-semibold"
                      style={filterActive || filterOpen ? { backgroundColor: accent, color: '#fffcf2' } : { backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}
                    >
                      <motion.span className="flex" animate={{ rotate: filterOpen ? 90 : 0 }} transition={{ type: 'spring', stiffness: 420, damping: 24 }}>
                        <SlidersHorizontal size={10} />
                      </motion.span>
                      Filter
                      <AnimatePresence>
                        {filterActive && (
                          <motion.span
                            key="n"
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0 }}
                            transition={{ type: 'spring', stiffness: 700, damping: 18 }}
                            className="flex h-3 min-w-[12px] items-center justify-center rounded-full px-1 text-[8px] font-bold tabular-nums"
                            style={{ backgroundColor: '#fffcf2', color: '#161a2b' }}
                          >
                            {Object.values(filter).reduce((n, a) => n + a.length, 0)}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.button>
                      <AnimatePresence>
                        {filterOpen && (
                          <motion.div
                            key="ssv-pop"
                            role="dialog"
                            aria-label="Filter rows"
                            initial={{ opacity: 0, y: -8, scale: 0.94 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -6, scale: 0.96, transition: { duration: 0.12 } }}
                            transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }}
                            className="ssv-pop ta-glass-popover absolute left-0 top-full z-[90] mt-1.5 flex max-h-[min(66vh,460px)] w-[min(21rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border"
                            style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-slate)', color: 'var(--ta-ink)', transformOrigin: 'top left' }}
                          >
                            <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 30%, transparent)' }}>
                              <motion.span
                                initial={{ rotate: -90, scale: 0.6 }}
                                animate={{ rotate: 0, scale: 1 }}
                                transition={{ type: 'spring', stiffness: 400, damping: 18 }}
                                className="flex h-6 w-6 items-center justify-center rounded-lg"
                                style={{ backgroundColor: accent, color: '#fffcf2' }}
                              >
                                <SlidersHorizontal size={12} />
                              </motion.span>
                              <div className="min-w-0 flex-1 leading-tight">
                                <p className="text-[11px] font-extrabold">Filter rows</p>
                                <p className="text-[8.5px] font-semibold tabular-nums" style={{ color: 'var(--ta-slate)' }}>
                                  {rows.length} row{rows.length === 1 ? '' : 's'} showing
                                </p>
                              </div>
                              <motion.button type="button" whileTap={{ scale: 0.88 }} whileHover={{ rotate: 90 }} onClick={() => setFilterOpen(false)} aria-label="Close filter" className="rounded-full p-1" style={{ backgroundColor: 'var(--ta-bg)' }}>
                                <X size={11} />
                              </motion.button>
                            </div>

                            <div className="ta-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
                              {cats.map((c, ci) => (
                                <motion.div
                                  key={c.fieldId}
                                  initial={{ opacity: 0, y: 8 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{ delay: LITE ? 0 : 0.04 + Math.min(ci, 8) * 0.035, duration: 0.24, ease: EASE }}
                                  className="mb-2.5 last:mb-0"
                                >
                                  <p className="mb-1 flex items-center gap-1 text-[8.5px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--ta-slate)' }}>
                                    {c.label}
                                    {(filter[c.fieldId] || []).length > 0 && (
                                      <span className="rounded-full px-1 text-[8px] font-bold normal-case" style={{ backgroundColor: accent, color: '#fffcf2' }}>
                                        {(filter[c.fieldId] || []).length}
                                      </span>
                                    )}
                                  </p>
                                  <div className="flex flex-wrap gap-1">
                                    {c.options.map((o) => {
                                      const on = (filter[c.fieldId] || []).includes(o.key)
                                      const col = o.color || 'var(--ta-accent)'
                                      return (
                                        <motion.button
                                          key={o.key}
                                          type="button"
                                          whileHover={{ y: -1.5 }}
                                          whileTap={{ scale: 0.9 }}
                                          onClick={() =>
                                            setFilter((f) => {
                                              const cur = f[c.fieldId] || []
                                              const next = cur.includes(o.key) ? cur.filter((k) => k !== o.key) : [...cur, o.key]
                                              const out = { ...f, [c.fieldId]: next }
                                              if (!next.length) delete out[c.fieldId]
                                              return out
                                            })
                                          }
                                          aria-pressed={on}
                                          className="flex items-center gap-0.5 rounded-full px-2.5 py-[3px] text-[10px] font-semibold"
                                          style={{ backgroundColor: on ? col : 'var(--ta-bg)', color: on ? '#fffcf2' : 'var(--ta-ink)', boxShadow: on ? `0 3px 8px -3px ${col}` : `inset 0 0 0 1px ${col}66`, transition: 'background-color 0.14s ease, color 0.14s ease, box-shadow 0.14s ease' }}
                                        >
                                          <AnimatePresence initial={false}>
                                            {on && (
                                              <motion.span key="ck" initial={{ width: 0, opacity: 0, scale: 0 }} animate={{ width: 10, opacity: 1, scale: 1 }} exit={{ width: 0, opacity: 0, scale: 0 }} transition={{ duration: 0.16 }} className="flex overflow-hidden">
                                                <Check size={10} strokeWidth={3.4} />
                                              </motion.span>
                                            )}
                                          </AnimatePresence>
                                          {o.label}
                                        </motion.button>
                                      )
                                    })}
                                  </div>
                                </motion.div>
                              ))}
                            </div>

                            <div className="flex shrink-0 items-center justify-between gap-2 border-t px-3 py-2" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 30%, transparent)' }}>
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.94 }}
                                disabled={!filterActive}
                                onClick={() => setFilter({})}
                                className="rounded-full px-2.5 py-1 text-[10px] font-bold disabled:opacity-35"
                                style={{ color: 'var(--ta-ink)', backgroundColor: 'var(--ta-bg)' }}
                              >
                                Clear all
                              </motion.button>
                              <motion.button type="button" whileTap={{ scale: 0.94 }} whileHover={{ y: -1 }} onClick={() => setFilterOpen(false)} className="rounded-full px-3.5 py-1 text-[10px] font-bold" style={{ backgroundColor: accent, color: '#fffcf2' }}>
                                Show {rows.length} row{rows.length === 1 ? '' : 's'}
                              </motion.button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  <AnimatePresence>
                    {filterActive && (
                      <motion.button
                        key="clr"
                        initial={{ opacity: 0, x: -6, scale: 0.9 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: -6, scale: 0.9 }}
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={() => setFilter({})}
                        className="flex items-center gap-0.5 rounded-full px-2 py-[5px] text-[9px] font-semibold"
                        style={{ color: 'var(--ta-slate)', backgroundColor: 'var(--ta-bg)' }}
                      >
                        <X size={9} /> Clear
                      </motion.button>
                    )}
                  </AnimatePresence>

                  <span className="flex items-center gap-1 rounded-full px-2 py-[5px] text-[9px] font-semibold tabular-nums" style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-slate)' }}>
                    <Rows3 size={10} />
                    <CountUp value={rows.length} duration={0.5} /> row{rows.length === 1 ? '' : 's'}
                  </span>

                  <AnimatePresence>
                    {filterActive && statRows.length > 0 && <ShareFilterStats key="fstats" rows={statRows} cats={cats} />}
                  </AnimatePresence>
                </motion.div>

                <div
                  className="ssv-table-wrap ta-scroll min-h-0 flex-1 overflow-auto rounded-xl border"
                  data-scrolled={tblScrolled ? '1' : '0'}
                  onScroll={(e) => { const v = e.currentTarget.scrollTop > 2; setTblScrolled((p) => (p === v ? p : v)) }}
                  style={{ borderColor: 'var(--ta-slate)', backgroundColor: 'var(--ta-surface)' }}
                >
                  <table className="w-full border-collapse text-[10px]">
                    <thead>
                      <tr>
                        <th className="ssv-th ssv-th-corner sticky left-0 top-0 z-30 w-[108px] min-w-[108px] px-2 py-1.5 text-left text-[9px] font-bold uppercase tracking-wide">
                          <ShareHeadChip type="date" label="Date" />
                        </th>
                        {strategy.fields.map((f, fi) => (
                          <th key={f.id} className={`ssv-th sticky top-0 px-2 py-1.5 text-center text-[9px] font-bold uppercase tracking-wide ${fi === 0 && f.type === 'image' ? 'ssv-frozen-th z-[25]' : 'z-20'}`} style={{ minWidth: Math.max(60, Math.min(defaultFieldWidth(f.type), 220)), ...(fi === 0 && f.type === 'image' ? { left: 108 } : null) }}>
                            <ShareHeadChip type={f.type} label={f.label} i={fi + 1} />
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.length === 0 && (
                        <tr>
                          <td colSpan={strategy.fields.length + 1} className="px-3 py-8 text-center text-[10px]" style={{ color: 'var(--ta-slate)' }}>
                            {filterActive ? 'No rows match this filter.' : 'Nothing logged this month.'}
                          </td>
                        </tr>
                      )}
                      {rows.slice(0, shownCount).map(({ rk, day, wd, n, row }, i) => (
                        <ShareRow
                          key={rk}
                          i={i}
                          className="border-t"
                          style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 30%, transparent)' }}
                        >
                          <td className="ssv-stick sticky left-0 z-10 px-2 py-1">
                            <span className="flex items-center gap-1">
                              <span className="row-no" style={{ '--i': Math.min(i, 25) }}>{i + 1}</span>
                              <b className="w-4 text-right text-[11px]">{day}</b>
                              <span className="rounded-full px-1.5 py-[1px] text-[8px] font-bold" style={{ backgroundColor: `${WEEKDAY_COLORS[wd]}26`, color: '#000' }}>
                                {WEEKDAY_SHORT[wd].toUpperCase()}
                              </span>
                              {n > 0 && <span className="text-[8px] font-semibold" style={{ color: 'var(--ta-slate)' }}>#{n + 1}</span>}
                            </span>
                          </td>
                          {strategy.fields.map((f, fi) => (
                            <td key={f.id} className={`px-1.5 py-1 text-center ${fi === 0 && f.type === 'image' ? 'ssv-stick ssv-frozen-td sticky z-10' : ''} ${editable && TYPED_CELLS.has(f.type) ? 'ssv-typed' : ''}`} style={fi === 0 && f.type === 'image' ? { left: 108 } : undefined}>
                              {editable ? (
                                <ShareEditCell strategyId={strategy.id} field={f} rk={rk} value={row?.[f.id]} rowLabel={`${MONTH_NAMES[month]} ${day}`} onCell={onCell} viewerApi={viewerApi} />
                              ) : (
                                <div className="flex min-h-[18px] items-center justify-center">
                                  <ReadOnlyCell field={f} value={row?.[f.id]} />
                                </div>
                              )}
                            </td>
                          ))}
                        </ShareRow>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            ) : (
              <motion.div key="analysis" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16, ease: EASE }} className="px-3 pb-8 pt-1">
                <SectionHeader title={`${MONTH_NAMES[month]} ${year}`} subtitle={`${stats.filledDays}/${stats.numDays} days logged · ${breakdown.total} entries`} action={
                  <>
                    <button type="button" onClick={() => setDeepOpen(true)} aria-haspopup="dialog" className="ml-2 flex items-center gap-1 rounded-full px-2.5 py-1 text-[9.5px] font-semibold" style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}>
                      <Microscope size={11} /> Deep analysis
                    </button>
                    <button type="button" onClick={() => setSimOpen(true)} aria-haspopup="dialog" className="ml-1.5 flex items-center gap-1 rounded-full px-2.5 py-1 text-[9.5px] font-semibold" style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}>
                      <FlaskConical size={11} /> Simulation
                    </button>
                  </>
                } />
                <Grid cols="grid-cols-2 sm:grid-cols-4">
                  <Card><Stat label="Entries" value={breakdown.total} accent /></Card>
                  <Card><Stat label="Days logged" value={stats.filledDays} /></Card>
                  {stats.hasOutcome && <Card><Stat label="Win rate" value={stats.winRatePct} formatter={(v) => fmtPct(v)} accent /></Card>}
                  {stats.hasOutcome && <Card><Stat label="W · L · BE" value={stats.wins} sub={`${stats.wins} · ${stats.losses} · ${stats.breakevens}`} /></Card>}
                  {stats.hasPnl && <Card><Stat label="Total P&L" value={stats.pnlTotal} decimals={0} accent formatter={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(0)}`} /></Card>}
                </Grid>

                {stats.hasBuysell && (
                  <Card className="mt-2">
                    <div className="flex flex-col gap-1.5">
                      <HBar label="Buy" pct={stats.buys + stats.sells > 0 ? (stats.buys / (stats.buys + stats.sells)) * 100 : 0} value={stats.buys} color="#16a34a" />
                      <HBar label="Sell" pct={stats.buys + stats.sells > 0 ? (stats.sells / (stats.buys + stats.sells)) * 100 : 0} value={stats.sells} color="#dc2626" />
                    </div>
                  </Card>
                )}

                <StrategyCompare strategy={strategy} strategyEntries={entries} year={year} month={month} />

                <ShareMonthsCalendar key={`${year}-${month}`} strategy={strategy} entries={entries} year={year} month={month} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {deepOpen && strategy && (
            <StrategyDeepAnalysis
              key="ssv-deep"
              strategy={strategy}
              strategyEntries={entries}
              year={year}
              month={month}
              monthLabel={`${MONTH_NAMES[month]} ${year}`}
              onClose={() => setDeepOpen(false)}
              panelClass={themeBackdropClass(theme)}
              panelStyle={hasThemedBackdrop(theme) ? undefined : { backgroundColor: '#ffffff' }}
            />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {simOpen && strategy && (
            <StrategySimulation
              key="ssv-sim"
              strategy={strategy}
              strategyEntries={entries}
              year={year}
              month={month}
              onClose={() => setSimOpen(false)}
              panelClass={themeBackdropClass(theme)}
              panelStyle={hasThemedBackdrop(theme) ? undefined : { backgroundColor: '#ffffff' }}
            />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {notice && (
            <motion.div
              key="ssv-notice"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.18, ease: EASE }}
              role="status"
              className="pointer-events-none fixed inset-x-0 bottom-4 z-[300] flex justify-center px-4"
            >
              <span className="rounded-full px-3.5 py-2 text-[11px] font-semibold shadow-xl" style={{ backgroundColor: '#1f1f1e', color: '#fffcf2' }}>
                {notice}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
        <ImageLightbox blurCorner={state.row?.payload?.blurChartName !== false} unmasked={state.row?.payload?.blurChartName === false} />
      </div>
    </MotionConfig>
  )
}
