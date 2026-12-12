import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'
import { ChevronLeft, ChevronRight, FlaskConical, RotateCcw, Trophy, X } from 'lucide-react'
import { rowsForMonth } from '../../utils/strategyBreakdown'
import { MONTH_NAMES } from '../../utils/strategyTesterFields'
import {
  DEFAULT_SIM,
  cleanSim,
  combos,
  filterCats,
  leaderboard,
  passesFilters,
  prepareTrades,
  project,
  rrLadder,
  riskPerTrade,
  simulate,
} from '../../utils/strategySimulation'

const SimulationScene3D = lazy(() => import('./SimulationScene3D'))

// Springs, critically damped: nothing bounces unless a gesture threw it.
const SPRING = { type: 'spring', stiffness: 520, damping: 40 }
const EASE = [0.16, 1, 0.3, 1]
const GREEN = 'color-mix(in srgb, #15803d 72%, var(--ta-ink))'
const RED = 'color-mix(in srgb, #b91c1c 72%, var(--ta-ink))'
const LINE = 'color-mix(in srgb, var(--ta-slate) 30%, transparent)'
const GLASS = {
  backgroundColor: 'var(--ta-surface)',
  backgroundImage: 'linear-gradient(150deg, var(--lg-sheen, rgba(255,255,255,0.5)) 0%, transparent 42%, transparent 64%, var(--lg-sheen, rgba(255,255,255,0.3)) 100%)',
  borderColor: 'var(--lg-rim, rgba(255,255,255,0.9))',
  boxShadow: 'inset 0 1px 0 var(--lg-spec, #fff), 0 14px 26px -16px rgba(20,30,50,0.55), 0 2px 6px -3px rgba(20,30,50,0.2)',
}

const CSS = `
@keyframes sim-in { from { opacity: 0; transform: translate3d(0, 12px, 0) } to { opacity: 1; transform: none } }
.sim-in { animation: sim-in .38s cubic-bezier(.16,1,.3,1) backwards }
.sim-press { transition: transform .12s ease-out, background-color .15s ease }
.sim-press:active { transform: scale(.96) }
.sim-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: sim-draw .9s cubic-bezier(.16,1,.3,1) .1s forwards }
@keyframes sim-draw { to { stroke-dashoffset: 0 } }
.sim-grow { transform-origin: 50% 100%; animation: sim-grow .5s cubic-bezier(.16,1,.3,1) backwards }
@keyframes sim-grow { from { transform: scaleY(0) } }
.sim-input { background: var(--ta-bg); border: 1px solid ${LINE}; border-radius: 10px; color: var(--ta-ink); }
.sim-input:focus { outline: 2px solid var(--ta-accent); outline-offset: 1px }
@media (prefers-reduced-motion: reduce) { .sim-in, .sim-draw, .sim-grow { animation: none; stroke-dashoffset: 0 } }
@media (prefers-reduced-transparency: reduce) { .sim-head { backdrop-filter: none !important } }
`

// ---------- small helpers ----------

const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–')
const money = (n, d = 0) => (Number.isFinite(n) ? `${n < 0 ? '−' : '+'}$${fmt(Math.abs(n), d)}` : '–')
const plain = (n, d = 0) => (Number.isFinite(n) ? `${n < 0 ? '−' : ''}$${fmt(Math.abs(n), d)}` : '–')
const pct = (n, d = 0) => (n == null || !Number.isFinite(n) ? '–' : `${n.toFixed(d)}%`)
const tone = (n) => (n > 0 ? GREEN : n < 0 ? RED : 'var(--ta-ink)')
const rateTone = (n) => (n == null ? 'var(--ta-ink)' : n >= 50 ? GREEN : RED)

// A number that glides from what is on screen to the new value, so a change
// mid-glide never jumps back.
function Num({ value, format }) {
  const ref = useRef(null)
  const shown = useRef(value)
  const fmtRef = useRef(format)
  const calm = useReducedMotion()
  useEffect(() => {
    fmtRef.current = format
  })
  useEffect(() => {
    if (!Number.isFinite(value)) return undefined
    if (calm) {
      shown.current = value
      if (ref.current) ref.current.textContent = fmtRef.current(value)
      return undefined
    }
    const c = animate(shown.current, value, {
      type: 'spring',
      bounce: 0,
      duration: 0.5,
      onUpdate: (v) => {
        shown.current = v
        if (ref.current) ref.current.textContent = fmtRef.current(v)
      },
    })
    return () => c.stop()
  }, [value, calm])
  return <span ref={ref}>{format(value)}</span>
}

function Card({ children, className = '', delay = 0, style }) {
  return (
    <div className={`sim-in min-w-0 rounded-2xl border ${className}`} style={{ ...GLASS, animationDelay: `${delay}ms`, ...style }}>
      {children}
    </div>
  )
}

function Label({ children }) {
  return <div className="text-[7.5px] font-extrabold uppercase tracking-[0.06em]" style={{ color: 'var(--ta-ink)', opacity: 0.7 }}>{children}</div>
}

function Kpi({ label, children, sub, color, delay }) {
  return (
    <Card className="px-3 py-2.5" delay={delay}>
      <Label>{label}</Label>
      <div className="mt-0.5 text-[18px] font-extrabold leading-tight tabular-nums" style={{ color: color || 'var(--ta-ink)', letterSpacing: '-0.02em' }}>{children}</div>
      {sub != null && <div className="mt-0.5 text-[8.5px] font-semibold tabular-nums" style={{ color: 'var(--ta-ink)', opacity: 0.75 }}>{sub}</div>}
    </Card>
  )
}

// Number box that lets you clear it while typing.
function Field({ label, value, onChange, suffix, step = 'any', hint }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between"><Label>{label}</Label>{hint && <span className="text-[7px] opacity-60">{hint}</span>}</span>
      <span className="relative mt-0.5 block">
        <input
          className="sim-input w-full px-2.5 py-1.5 pr-8 text-[11.5px] font-bold tabular-nums"
          inputMode="decimal"
          type="number"
          min="0"
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
        />
        {suffix && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[8.5px] font-bold opacity-60">{suffix}</span>}
      </span>
    </label>
  )
}

function Segmented({ value, onChange, options, id }) {
  return (
    <div className="flex rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }} role="tablist">
      {options.map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)} className="sim-press relative flex-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[8.5px] font-bold" style={{ color: value === k ? '#fffcf2' : 'var(--ta-ink)' }}>
          {value === k && <motion.span layoutId={`seg-${id}`} transition={SPRING} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)' }} />}
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>
  )
}

// ---------- charts (plain SVG) ----------

function EquityChart({ curve, capital, band, trades }) {
  const W = 800
  const H = 250
  const P = { l: 52, r: 14, t: 14, b: 24 }
  const [hover, setHover] = useState(null)
  const n = Math.max(1, curve.length - 1)
  const all = [...curve.map((c) => c.equity), capital, ...(band ? [...band.p10, ...band.p90] : [])]
  let lo = Math.min(...all)
  let hi = Math.max(...all)
  if (hi - lo < 1) { hi += 1; lo -= 1 }
  const pad = (hi - lo) * 0.08
  lo -= pad
  hi += pad
  const X = (i) => P.l + (i / n) * (W - P.l - P.r)
  const Y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b)
  const path = (arr) => arr.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ')
  const eq = curve.map((c) => c.equity)
  const line = path(eq)
  const area = `${line} L${X(eq.length - 1)} ${Y(lo)} L${X(0)} ${Y(lo)} Z`
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => lo + (hi - lo) * t)
  const up = eq[eq.length - 1] >= capital
  const col = up ? '#16a34a' : '#dc2626'
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    const i = Math.round(((x - P.l) / (W - P.l - P.r)) * n)
    setHover(Math.max(0, Math.min(n, i)))
  }
  const hv = hover != null ? curve[hover] : null
  const ht = hover > 0 ? trades[hover - 1] : null
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-none select-none" onPointerMove={move} onPointerLeave={() => setHover(null)} role="img" aria-label="Account balance after each trade">
      <defs>
        <linearGradient id="simArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={col} stopOpacity="0.32" />
          <stop offset="1" stopColor={col} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={P.l} x2={W - P.r} y1={Y(t)} y2={Y(t)} stroke="currentColor" strokeOpacity="0.1" />
          <text x={P.l - 6} y={Y(t) + 3} textAnchor="end" fontSize="8.5" fill="currentColor" opacity="0.65">{plain(t)}</text>
        </g>
      ))}
      <line x1={P.l} x2={W - P.r} y1={Y(capital)} y2={Y(capital)} stroke="currentColor" strokeOpacity="0.45" strokeDasharray="4 4" />
      <text x={W - P.r} y={Y(capital) - 4} textAnchor="end" fontSize="7.5" fill="currentColor" opacity="0.6">start {plain(capital)}</text>
      {band ? (
        <>
          <path d={`${path(band.p90)} ${band.p10.map((v, i) => `L${X(band.p10.length - 1 - i)} ${Y(band.p10[band.p10.length - 1 - i])}`).join(' ')} Z`} fill="var(--ta-accent)" opacity="0.16" />
          <path d={path(band.p50)} fill="none" stroke="var(--ta-accent)" strokeWidth="2.2" pathLength="1" className="sim-draw" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <path d={area} fill="url(#simArea)" />
          <path d={line} fill="none" stroke={col} strokeWidth="2.4" pathLength="1" className="sim-draw" strokeLinejoin="round" strokeLinecap="round" />
        </>
      )}
      {!band && trades.length <= 80 && trades.map((t, i) => <circle key={i} cx={X(i + 1)} cy={Y(t.equity)} r="2.6" fill={t.pnl > 0 ? '#16a34a' : t.pnl < 0 ? '#dc2626' : '#64748b'} />)}
      <text x={P.l} y={H - 6} fontSize="7.5" fill="currentColor" opacity="0.6">{band ? 'trade 0' : curve[1]?.date || ''}</text>
      <text x={W - P.r} y={H - 6} textAnchor="end" fontSize="7.5" fill="currentColor" opacity="0.6">{band ? `trade ${n}` : curve[curve.length - 1]?.date || ''}</text>
      {hv && !band && (
        <g>
          <line x1={X(hover)} x2={X(hover)} y1={P.t} y2={H - P.b} stroke="currentColor" strokeOpacity="0.35" />
          <circle cx={X(hover)} cy={Y(hv.equity)} r="4.5" fill="var(--ta-surface)" stroke={col} strokeWidth="2" />
          <g transform={`translate(${Math.min(W - 170, Math.max(P.l, X(hover) - 78))} ${P.t})`}>
            <rect width="156" height="38" rx="8" fill="var(--ta-ink)" opacity="0.92" />
            <text x="8" y="15" fontSize="8.5" fontWeight="700" fill="var(--ta-bg,#fff)">{hover === 0 ? 'Start' : `#${hover} · ${hv.date}`}</text>
            <text x="8" y="30" fontSize="8.5" fill="var(--ta-bg,#fff)">{plain(hv.equity)}{ht ? `  (${money(ht.pnl)})` : ''}</text>
          </g>
        </g>
      )}
    </svg>
  )
}

function DailyBars({ days }) {
  const W = 800
  const H = 150
  const P = { l: 52, r: 14, t: 10, b: 22 }
  if (!days.length) return null
  const max = Math.max(1, ...days.map((d) => Math.abs(d.pnl)))
  const mid = P.t + (H - P.t - P.b) / 2
  const half = (H - P.t - P.b) / 2
  const bw = Math.min(26, ((W - P.l - P.r) / days.length) * 0.7)
  const step = (W - P.l - P.r) / days.length
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Profit and loss per day">
      <line x1={P.l} x2={W - P.r} y1={mid} y2={mid} stroke="currentColor" strokeOpacity="0.3" />
      <text x={P.l - 6} y={P.t + 8} textAnchor="end" fontSize="8.5" fill="currentColor" opacity="0.65">{plain(max)}</text>
      <text x={P.l - 6} y={H - P.b} textAnchor="end" fontSize="8.5" fill="currentColor" opacity="0.65">{plain(-max)}</text>
      {days.map((d, i) => {
        const h = Math.max(1.5, (Math.abs(d.pnl) / max) * half)
        const x = P.l + step * i + (step - bw) / 2
        return (
          <g key={d.date}>
            <title>{`${d.date}: ${money(d.pnl)} (${d.trades} trade${d.trades > 1 ? 's' : ''})`}</title>
            <rect className="sim-grow" style={{ animationDelay: `${Math.min(i, 30) * 14}ms`, transformOrigin: `${x + bw / 2}px ${mid}px` }} x={x} y={d.pnl >= 0 ? mid - h : mid} width={bw} height={h} rx="3" fill={d.pnl >= 0 ? '#16a34a' : '#dc2626'} opacity="0.9" />
            {days.length <= 31 && <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="7.5" fill="currentColor" opacity="0.6">{Number(d.date.slice(8, 10))}</text>}
          </g>
        )
      })}
    </svg>
  )
}

function Ring({ value, size = 64 }) {
  const r = size / 2 - 6
  const c = 2 * Math.PI * r
  const v = value == null ? 0 : Math.max(0, Math.min(100, value))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="6" />
      <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={rateTone(value)} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v / 100) }} transition={SPRING} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  )
}

function WinBar({ rate, color }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-slate) 20%, transparent)' }}>
      <motion.div className="h-full rounded-full" initial={false} animate={{ width: `${rate ?? 0}%` }} transition={SPRING} style={{ backgroundColor: color || rateTone(rate) }} />
    </div>
  )
}

// 1:1 to 1:10 picker. `min` greys out anything below it.
function RrChips({ value, onPick, min = 1 }) {
  return (
    <div className="mt-1 grid grid-cols-5 gap-1">
      {Array.from({ length: 10 }, (_, i) => i + 1).map((x) => {
        const on = Number(value) === x
        return (
          <button key={x} type="button" aria-pressed={on} disabled={x < min} onClick={() => onPick(x)} className="sim-press rounded-lg py-1 text-[8.5px] font-extrabold tabular-nums disabled:opacity-35" style={{ backgroundColor: on ? 'var(--ta-accent)' : 'var(--ta-bg)', color: on ? '#fffcf2' : 'var(--ta-ink)' }}>1:{x}</button>
        )
      })}
    </div>
  )
}

// ---------- the dashboard ----------

const TABS = [['overview', 'Overview'], ['rrr', 'RRR 1:1–1:10'], ['filters', 'Best filters'], ['trades', 'Trades'], ['3d', '3D view']]
const lsKey = (id) => `sim:v1:${id}`

export default function StrategySimulation({ strategy, strategyEntries, year, month, onClose, panelClass = '', panelStyle }) {
  const calm = useReducedMotion()
  const [ym, setYm] = useState({ year, month })
  const [scope, setScope] = useState('month')
  const [tab, setTab] = useState('overview')
  const [raw, setRaw] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(lsKey(strategy.id)) || 'null')
      if (saved && typeof saved === 'object') return { ...DEFAULT_SIM, ...saved }
    } catch { /* storage can be blocked */ }
    return { ...DEFAULT_SIM }
  })
  const [filters, setFilters] = useState({})
  // Phones: results first, the account box and filters open with one tap.
  const [panelOpen, setPanelOpen] = useState(() => !window.matchMedia?.('(max-width: 1023px)').matches)
  const [sortBy, setSortBy] = useState('winRate')
  const [minTrades, setMinTrades] = useState(3)
  const closeRef = useRef(null)
  const closeFn = useRef(onClose)
  useEffect(() => {
    closeFn.current = onClose
  })
  useEffect(() => {
    const before = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && closeFn.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      before?.focus?.()
    }
  }, [])
  useEffect(() => {
    try { localStorage.setItem(lsKey(strategy.id), JSON.stringify(raw)) } catch { /* ignore */ }
  }, [raw, strategy.id])

  const set = (k) => (v) => setRaw((r) => ({ ...r, [k]: v }))
  const sim = useMemo(() => cleanSim(raw), [raw])

  // Entries of the chosen month (or every month), in date order.
  const prepared = useMemo(() => {
    const items = scope === 'month'
      ? rowsForMonth(strategyEntries, ym.year, ym.month).map(({ rk, row }) => ({ rk, row }))
      : Object.entries(strategyEntries || {}).map(([rk, row]) => ({ rk, row }))
    return prepareTrades(strategy, items)
  }, [strategy, strategyEntries, ym, scope])

  const cats = useMemo(() => filterCats(strategy), [strategy])
  const filtered = useMemo(() => prepared.trades.filter((t) => passesFilters(t.row, cats, filters)), [prepared, cats, filters])
  const res = useMemo(() => simulate(filtered, sim), [filtered, sim])
  const activeFilterCount = Object.values(filters).reduce((n, a) => n + (a?.length || 0), 0)

  // Share of the logged wins that went as far as 2nd TP; feeds the what-if.
  const tp2Share = useMemo(() => (res.wins > 0 ? res.tp2Hits / res.wins : 0.5), [res])
  const manual = sim.winMode === 'manual'
  const proj = useMemo(() => (manual ? project(sim, tp2Share, sim.manualTrades || Math.max(1, filtered.length)) : null), [manual, sim, tp2Share, filtered.length])

  const ladder = useMemo(() => (tab === 'rrr' ? rrLadder(filtered, sim) : []), [tab, filtered, sim])
  const board = useMemo(() => leaderboard(prepared.trades, cats, sim), [prepared, cats, sim])
  const comboList = useMemo(() => (tab === 'filters' ? combos(prepared.trades, cats, sim, minTrades) : []), [tab, prepared, cats, sim, minTrades])
  const sortFn = (a, b) => (sortBy === 'net' ? b.net - a.net : sortBy === 'count' ? b.count - a.count : (b.winRate ?? -1) - (a.winRate ?? -1) || b.count - a.count || b.net - a.net)
  const ranked = useMemo(() => board.filter((r) => r.count >= minTrades).sort(sortFn), [board, minTrades, sortBy]) // eslint-disable-line
  const rankedCombos = useMemo(() => [...comboList].sort(sortFn).slice(0, 10), [comboList, sortBy]) // eslint-disable-line
  const bestRate = ranked.reduce((m, r) => (m == null || (r.winRate ?? -1) > (m.winRate ?? -1) ? r : m), null)
  const bestNet = ranked.reduce((m, r) => (m == null || r.net > m.net ? r : m), null)
  const worstNet = ranked.reduce((m, r) => (m == null || r.net < m.net ? r : m), null)

  const toggle = (fieldId, key) =>
    setFilters((f) => {
      const cur = f[fieldId] || []
      const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]
      return { ...f, [fieldId]: next }
    })
  const only = (parts) => {
    const next = {}
    for (const p of parts) next[p.fieldId] = [p.key]
    setFilters(next)
    setTab('overview')
  }
  const stepMonth = (d) =>
    setYm((v) => {
      const m = v.month + d
      return { year: v.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 }
    })

  const risk = riskPerTrade(sim)
  const hasTrades = filtered.length > 0
  const label = scope === 'month' ? `${MONTH_NAMES[ym.month]} ${ym.year}` : 'All months'

  return (
    <motion.div
      initial={calm ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: calm ? 1 : 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.28, ease: EASE }}
      role="dialog"
      aria-modal="true"
      aria-label="Simulation"
      className={`fixed inset-0 z-[250] flex flex-col overflow-hidden ${panelClass}`}
      style={{ ...panelStyle, color: 'var(--ta-ink)' }}
    >
      <style>{CSS}</style>

      {/* header: translucent, content scrolls under it */}
      <div className="sim-head flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-3 py-2" style={{ borderColor: LINE, backgroundColor: 'color-mix(in srgb, var(--ta-surface) 78%, transparent)', backdropFilter: 'blur(18px) saturate(160%)' }}>
        <div className="flex items-center gap-1.5">
          <FlaskConical size={15} style={{ color: 'var(--ta-accent)' }} />
          <h2 className="text-[15px] font-extrabold" style={{ letterSpacing: '-0.02em' }}>Simulation</h2>
          <span className="hidden text-[8.5px] font-semibold opacity-60 sm:inline">{strategy.name}</span>
        </div>
        <div className="flex items-center gap-1 rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
          <button type="button" aria-label="Previous month" disabled={scope === 'all'} onClick={() => stepMonth(-1)} className="sim-press rounded-full p-1.5 disabled:opacity-30"><ChevronLeft size={13} /></button>
          <span className="min-w-[96px] text-center text-[9.5px] font-extrabold tabular-nums">{label}</span>
          <button type="button" aria-label="Next month" disabled={scope === 'all'} onClick={() => stepMonth(1)} className="sim-press rounded-full p-1.5 disabled:opacity-30"><ChevronRight size={13} /></button>
        </div>
        <Segmented id="scope" value={scope} onChange={setScope} options={[['month', 'This month'], ['all', 'All months']]} />
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={() => { setRaw({ ...DEFAULT_SIM }); setFilters({}) }} className="sim-press flex items-center gap-1 rounded-full px-2 py-1 text-[8.5px] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>
            <RotateCcw size={11} /> Reset
          </button>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close simulation" className="sim-press rounded-full p-1.5 hover:bg-black/10"><X size={15} /></button>
        </div>
      </div>

      <div className="ta-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-10 pt-3" style={{ scrollbarGutter: 'stable' }}>
        <div className="mx-auto grid w-full max-w-[1500px] gap-3 lg:grid-cols-[320px_minmax(0,1fr)]">
          {/* ---------- inputs ---------- */}
          <button type="button" onClick={() => setPanelOpen((v) => !v)} aria-expanded={panelOpen} className="sim-press flex items-center justify-between rounded-2xl border px-3 py-2.5 text-[10.5px] font-extrabold lg:hidden" style={GLASS}>
            <span>Account &amp; filters</span>
            <span className="text-[8.5px] font-bold opacity-70">{plain(sim.capital)} · {sim.lot} lot · {activeFilterCount ? `${activeFilterCount} filters` : 'no filters'} · {panelOpen ? 'Hide' : 'Edit'}</span>
          </button>
          <aside className={`${panelOpen ? 'flex' : 'hidden'} min-w-0 flex-col gap-3 lg:!flex lg:sticky lg:top-0 lg:max-h-[calc(100vh-76px)] lg:self-start lg:overflow-y-auto lg:pr-1`}>
            <Card className="p-3">
              <Label>Your account</Label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <Field label="Total amount" value={raw.capital} onChange={set('capital')} suffix="$" />
                <Field label="Lot size" value={raw.lot} onChange={set('lot')} step="0.01" suffix="lot" />
                <Field label="Stop loss" value={raw.slPips} onChange={set('slPips')} suffix="pips" />
                <Field label="Pip value" value={raw.pipValue} onChange={set('pipValue')} suffix="$/lot" hint="gold ≈ 10" />
                <Field label="Commission" value={raw.commission} onChange={set('commission')} suffix="$/lot" />
                <div className="rounded-xl px-2 py-1.5 text-center" style={{ backgroundColor: 'var(--ta-bg)' }}>
                  <div className="text-[7px] font-bold opacity-65">Risk / trade</div>
                  <div className="text-[12px] font-extrabold tabular-nums">{plain(risk, 2)}</div>
                  <div className="text-[7px] opacity-60">{sim.capital > 0 ? `${((risk / sim.capital) * 100).toFixed(1)}% of account` : ''}</div>
                </div>
              </div>
            </Card>

            <Card className="p-3" delay={25}>
              <div className="flex items-center justify-between">
                <Label>1st TP</Label>
                <span className="text-[8px] font-bold tabular-nums opacity-75">pays {plain(risk * sim.tp1 * (sim.tp1Share / 100), 2)} · closes {fmt(sim.lot * (sim.tp1Share / 100), 2)} lot</span>
              </div>
              <div className="mt-1 text-[7.5px] font-bold opacity-70">Risk : reward</div>
              <RrChips value={sim.tp1} onPick={(x) => setRaw((r) => ({ ...r, tp1: x }))} />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[7.5px] font-bold opacity-70">Reduce quantity by</span>
                <span className="text-[11px] font-extrabold tabular-nums">{sim.tp1Share}%</span>
              </div>
              <div className="mt-1 grid grid-cols-5 gap-1">
                {[10, 25, 50, 75, 100].map((x) => {
                  const on = Math.round(sim.tp1Share) === x
                  return (
                    <button key={x} type="button" aria-pressed={on} disabled={!sim.tp2On && x !== 100} onClick={() => setRaw((r) => ({ ...r, tp1Share: x }))} className="sim-press rounded-lg py-1 text-[8.5px] font-extrabold tabular-nums disabled:opacity-40" style={{ backgroundColor: on ? 'var(--ta-accent)' : 'var(--ta-bg)', color: on ? '#fffcf2' : 'var(--ta-ink)' }}>{x}%</button>
                  )
                })}
              </div>
              <input type="range" min="1" max="100" step="1" disabled={!sim.tp2On} value={sim.tp1Share} onChange={(e) => set('tp1Share')(e.target.value)} className="mt-1.5 w-full disabled:opacity-40" style={{ accentColor: 'var(--ta-accent)' }} aria-label="Percent of the quantity closed at the 1st TP" />
              <button type="button" onClick={() => setTab('rrr')} className="sim-press mt-1.5 w-full rounded-full py-1 text-[8.5px] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>Compare all RRR 1:1 – 1:10 ▸</button>
            </Card>

            <Card className="p-3" delay={50}>
              <div className="flex items-center justify-between">
                <Label>2nd TP</Label>
                <button type="button" role="switch" aria-checked={sim.tp2On} aria-label="2nd TP on or off" onClick={() => setRaw((r) => ({ ...r, tp2On: !sim.tp2On }))} className="sim-press relative h-[18px] w-[32px] rounded-full" style={{ backgroundColor: sim.tp2On ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 40%, transparent)', transition: 'background-color .2s ease' }}>
                  <motion.span className="absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow" initial={false} animate={{ left: sim.tp2On ? 16 : 2 }} transition={SPRING} />
                </button>
              </div>
              {sim.tp2On ? (
                <>
                  <div className="mt-1 flex items-center justify-between text-[8px] font-bold tabular-nums opacity-75">
                    <span>Risk : reward</span>
                    <span>pays {plain(risk * sim.tp2 * (1 - sim.tp1Share / 100), 2)} · runs {fmt(sim.lot * (1 - sim.tp1Share / 100), 2)} lot</span>
                  </div>
                  <RrChips value={sim.tp2} min={sim.tp1} onPick={(x) => setRaw((r) => ({ ...r, tp2: x }))} />
                  <div className="mt-1.5 rounded-xl px-2 py-1 text-center text-[8px] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>Full win = {plain(risk * (sim.tp1 * (sim.tp1Share / 100) + sim.tp2 * (1 - sim.tp1Share / 100)), 2)} (1:{sim.tp1} then 1:{sim.tp2})</div>
                </>
              ) : (
                <p className="mt-1 text-[8px] leading-snug opacity-70">Off: the whole position closes at the 1st TP (1:{sim.tp1}), so nothing is left to run.</p>
              )}
            </Card>

            <Card className="p-3" delay={75}>
              <Label>Win rate</Label>
              <div className="mt-1.5"><Segmented id="mode" value={sim.winMode} onChange={set('winMode')} options={[['entries', 'From my entries'], ['manual', 'What-if']]} /></div>
              {manual ? (
                <div className="mt-2.5">
                  <div className="flex items-baseline justify-between"><span className="text-[8.5px] font-bold opacity-70">Assumed win rate</span><span className="text-[20px] font-extrabold tabular-nums">{sim.manualWin.toFixed(0)}%</span></div>
                  <input type="range" min="0" max="100" step="1" value={raw.manualWin} onChange={(e) => set('manualWin')(e.target.value)} className="w-full" style={{ accentColor: 'var(--ta-accent)' }} aria-label="Assumed win rate" />
                  <div className="mt-1.5"><Field label="Number of trades" value={raw.manualTrades || ''} onChange={set('manualTrades')} hint={`blank = ${filtered.length} logged`} /></div>
                </div>
              ) : (
                <p className="mt-2 text-[8.5px] leading-snug opacity-75">Every logged entry is replayed with your account above: Target pays 1st TP / 2nd TP, SL loses 1R.</p>
              )}
            </Card>

            <Card className="p-3" delay={100}>
              <div className="flex items-center justify-between">
                <Label>Filters</Label>
                <button type="button" disabled={!activeFilterCount} onClick={() => setFilters({})} className="sim-press rounded-full px-2 py-0.5 text-[7.5px] font-bold disabled:opacity-30" style={{ backgroundColor: 'var(--ta-bg)' }}>Clear{activeFilterCount ? ` (${activeFilterCount})` : ''}</button>
              </div>
              <div className="mt-1 text-[8.5px] font-semibold opacity-75">{filtered.length} of {prepared.trades.length} entries used</div>
              <div className="mt-2 flex flex-col gap-2.5">
                {cats.map((cat) => (
                  <div key={cat.fieldId}>
                    <div className="mb-1 text-[8px] font-extrabold opacity-80">{cat.label}</div>
                    <div className="flex flex-wrap gap-1">
                      {cat.options.map((o) => {
                        const on = (filters[cat.fieldId] || []).includes(o.key)
                        const n = board.find((b) => b.fieldId === cat.fieldId && b.key === o.key)?.count || 0
                        return (
                          <button key={o.key} type="button" aria-pressed={on} onClick={() => toggle(cat.fieldId, o.key)} className="sim-press rounded-full border px-2 py-0.5 text-[8.5px] font-bold tabular-nums" style={{ borderColor: o.color || LINE, backgroundColor: on ? o.color || 'var(--ta-accent)' : 'transparent', color: on ? '#fff' : 'var(--ta-ink)', opacity: n ? 1 : 0.45 }}>
                            {o.label} <span className="opacity-70">{n}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
                {cats.length === 0 && <p className="text-[8.5px] opacity-70">Add a Buy/Sell, Select or RRR column to filter by it.</p>}
              </div>
            </Card>
          </aside>

          {/* ---------- results ---------- */}
          <main className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Segmented id="tab" value={tab} onChange={setTab} options={TABS} />
              {activeFilterCount > 0 && <span className="text-[8.5px] font-bold opacity-75">{activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''} on</span>}
            </div>

            {!prepared.hasResult ? (
              <Card className="p-6 text-center text-[10.5px] font-semibold">This strategy has no SL / Target or Result column, so there is nothing to replay. Add one and log a few entries.</Card>
            ) : !hasTrades && !manual ? (
              <Card className="p-6 text-center text-[10.5px] font-semibold">No entries with a result in {label}{activeFilterCount ? ' for these filters' : ''}. Try “All months”, another month, or clear the filters.</Card>
            ) : (
              <>
                {tab === 'overview' && (
                  <div className="flex flex-col gap-3">
                    {/* hero */}
                    <Card className="flex flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3.5">
                      <div>
                        <Label>{manual ? `Expected result over ${proj.n} trades` : `${label} · net result`}</Label>
                        <div className="text-[40px] font-extrabold leading-none tabular-nums sm:text-[52px]" style={{ color: tone(manual ? proj.expected : res.net), letterSpacing: '-0.035em' }}>
                          <Num value={manual ? proj.expected : res.net} format={(v) => money(v)} />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-x-7 gap-y-1">
                        <div><Label>Return</Label><div className="text-[20px] font-extrabold tabular-nums" style={{ color: tone(manual ? proj.expected : res.net) }}><Num value={sim.capital > 0 ? ((manual ? proj.expected : res.net) / sim.capital) * 100 : NaN} format={(v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`} /></div></div>
                        <div><Label>Balance</Label><div className="text-[20px] font-extrabold tabular-nums"><Num value={manual ? proj.expectedEnd : res.endBalance} format={(v) => plain(v)} /></div></div>
                        <div><Label>Started with</Label><div className="text-[20px] font-extrabold tabular-nums opacity-70">{plain(sim.capital)}</div></div>
                      </div>
                      {res.blown && !manual && <div className="rounded-full px-3 py-1 text-[8.5px] font-extrabold text-white" style={{ backgroundColor: '#b91c1c' }}>Account wiped out</div>}
                    </Card>

                    {/* KPIs */}
                    {manual ? (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <Kpi label="Win rate assumed" delay={40}>{sim.manualWin.toFixed(0)}%</Kpi>
                        <Kpi label="Break-even win rate" sub="below this you lose money" delay={70}>{pct(proj.breakEvenWin, 1)}</Kpi>
                        <Kpi label="Chance of profit" sub="300 random runs" color={rateTone(proj.profitablePct)} delay={100}>{pct(proj.profitablePct)}</Kpi>
                        <Kpi label="Chance of wipe-out" sub="account reaches $0" color={proj.ruinPct > 5 ? RED : GREEN} delay={130}>{pct(proj.ruinPct, 1)}</Kpi>
                        <Kpi label="Avg win" delay={160} color={GREEN}>{plain(proj.winPnl, 2)}</Kpi>
                        <Kpi label="Avg loss" delay={190} color={RED}>{plain(proj.lossPnl, 2)}</Kpi>
                        <Kpi label="Per trade (expected)" delay={220} color={tone(proj.expected)}>{money(proj.expected / proj.n, 2)}</Kpi>
                        <Kpi label="Wins reaching 2nd TP" sub="from your logged wins" delay={250}>{pct(tp2Share * 100)}</Kpi>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                        <Card className="flex items-center gap-2.5 px-3 py-2.5" delay={40}>
                          <div className="relative"><Ring value={res.winRate} /><div className="absolute inset-0 flex items-center justify-center text-[10.5px] font-extrabold tabular-nums">{pct(res.winRate)}</div></div>
                          <div><Label>Win rate</Label><div className="text-[9.5px] font-bold tabular-nums"><span style={{ color: GREEN }}>{res.wins}W</span> <span style={{ color: RED }}>{res.losses}L</span>{res.be ? ` ${res.be}BE` : ''}</div></div>
                        </Card>
                        <Kpi label="Trades" delay={70} sub={`${res.days.length} days traded`}>{res.count}</Kpi>
                        <Kpi label="1st TP · 2nd TP hits" delay={100} sub="wins that got there">{res.tp1Hits} · {res.tp2Hits}</Kpi>
                        <Kpi label="Profit factor" delay={130} color={res.profitFactor == null ? undefined : res.profitFactor >= 1 ? GREEN : RED} sub="gross win ÷ gross loss">{res.profitFactor == null ? '–' : res.profitFactor === Infinity ? '∞' : res.profitFactor.toFixed(2)}</Kpi>
                        <Kpi label="Max drawdown" delay={160} color={res.maxDD > 0 ? RED : undefined} sub={res.maxDD > 0 ? `${res.maxDDPct.toFixed(1)}% from peak` : 'none'}>{plain(res.maxDD)}</Kpi>
                        <Kpi label="Per trade" delay={190} color={tone(res.expectancy)} sub="expectancy">{money(res.expectancy, 2)}</Kpi>
                        <Kpi label="Avg win" delay={220} color={GREEN}>{plain(res.avgWin, 2)}</Kpi>
                        <Kpi label="Avg loss" delay={250} color={RED}>{plain(res.avgLoss, 2)}</Kpi>
                        <Kpi label="Best day" delay={280} color={GREEN} sub={res.best?.date}>{res.best ? money(res.best.pnl) : '–'}</Kpi>
                        <Kpi label="Worst day" delay={310} color={RED} sub={res.worst?.date}>{res.worst ? money(res.worst.pnl) : '–'}</Kpi>
                        <Kpi label="Longest win streak" delay={340}>{res.streakW}</Kpi>
                        <Kpi label="Longest loss streak" delay={370}>{res.streakL}</Kpi>
                      </div>
                    )}

                    <Card className="p-3" delay={120}>
                      <div className="mb-1 flex items-baseline justify-between">
                        <Label>{manual ? 'Where the account could end up' : 'Account balance, trade by trade'}</Label>
                        {manual && <span className="text-[7.5px] font-semibold opacity-70">line = typical · shaded = 10th to 90th percentile</span>}
                      </div>
                      <EquityChart curve={manual ? [{ equity: sim.capital }, ...proj.p50.slice(1).map((v) => ({ equity: v }))] : res.curve} capital={sim.capital} band={manual ? proj : null} trades={manual ? [] : res.trades} />
                    </Card>

                    {!manual && res.days.length > 0 && (
                      <Card className="p-3" delay={160}>
                        <Label>Profit and loss per day</Label>
                        <DailyBars days={res.days} />
                      </Card>
                    )}

                    <p className="px-1 text-[8px] leading-snug opacity-70">
                      How it is worked out: risk per trade = lot × stop-loss pips × pip value. A Target entry pays its tagged RRR: reached 2nd TP → {sim.tp1Share}% at 1:{sim.tp1} and the rest at 1:{sim.tp2}; reached only 1st TP → {sim.tp1Share}% at 1:{sim.tp1}, the rest at break-even; untagged → 1st TP only. SL entries lose 1R. This is a replay of your log, not a promise of future results.
                    </p>
                  </div>
                )}

                {tab === 'rrr' && (
                  <div className="flex flex-col gap-3">
                    {(() => {
                      const best = ladder.reduce((m, r) => (m == null || r.net > m.net ? r : m), null)
                      const maxAbs = Math.max(1, ...ladder.map((r) => Math.abs(r.net)))
                      return (
                        <>
                          <div className="grid gap-2 sm:grid-cols-3">
                            <Kpi label="Most profitable RRR" color={GREEN}>{best ? `1:${best.rr}` : '–'}</Kpi>
                            <Kpi label="Profit at that RRR" color={best ? tone(best.net) : undefined} sub={best ? `win rate ${pct(best.winRate)}` : ''}>{best ? money(best.net) : '–'}</Kpi>
                            <Kpi label="Entries used" sub="same filters as the Overview">{filtered.length}</Kpi>
                          </div>
                          <Card className="p-3">
                            <Label>Profit if the whole position closed at 1:X</Label>
                            <svg viewBox="0 0 800 190" className="mt-1 w-full" role="img" aria-label="Profit for each risk reward from 1 to 10">
                              <line x1="40" x2="790" y1="95" y2="95" stroke="currentColor" strokeOpacity="0.3" />
                              {ladder.map((r, i) => {
                                const h = Math.max(1.5, (Math.abs(r.net) / maxAbs) * 78)
                                const x = 56 + i * 74
                                return (
                                  <g key={r.rr} onClick={() => setRaw((v) => ({ ...v, tp1: r.rr }))} style={{ cursor: 'pointer' }}>
                                    <title>{`1:${r.rr}  ${money(r.net)}  win rate ${pct(r.winRate)}`}</title>
                                    <rect className="sim-grow" style={{ animationDelay: `${i * 30}ms`, transformOrigin: `${x + 25}px 95px` }} x={x} y={r.net >= 0 ? 95 - h : 95} width="50" height={h} rx="5" fill={r.net >= 0 ? '#16a34a' : '#dc2626'} opacity={best && r.rr === best.rr ? 1 : 0.75} />
                                    <text x={x + 25} y={r.net >= 0 ? 95 - h - 5 : 95 + h + 12} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="currentColor">{money(r.net)}</text>
                                    <text x={x + 25} y="186" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="currentColor">1:{r.rr}</text>
                                  </g>
                                )
                              })}
                            </svg>
                          </Card>
                          <Card className="overflow-hidden p-1.5" delay={60}>
                            <div className="grid grid-cols-[52px_minmax(0,1fr)_74px_70px_52px_60px] items-center gap-x-2 px-2 py-1 text-[7px] font-extrabold uppercase opacity-65">
                              <span>RRR</span><span>Win rate</span><span className="text-right">Profit</span><span className="text-right">Return</span><span className="text-right">PF</span><span />
                            </div>
                            {ladder.map((r) => (
                              <div key={r.rr} className="grid grid-cols-[52px_minmax(0,1fr)_74px_70px_52px_60px] items-center gap-x-2 rounded-xl px-2 py-1.5 text-[9.5px] hover:bg-black/5" style={best && r.rr === best.rr ? { backgroundColor: 'color-mix(in srgb, #16a34a 12%, transparent)' } : undefined}>
                                <span className="font-extrabold tabular-nums">1:{r.rr}</span>
                                <span className="flex flex-col gap-0.5"><span className="font-extrabold tabular-nums" style={{ color: rateTone(r.winRate) }}>{pct(r.winRate)} <span className="text-[7.5px] font-semibold opacity-60">{r.wins}W {r.losses}L</span></span><WinBar rate={r.winRate} /></span>
                                <span className="text-right font-extrabold tabular-nums" style={{ color: tone(r.net) }}>{money(r.net)}</span>
                                <span className="text-right font-semibold tabular-nums" style={{ color: tone(r.net) }}>{r.returnPct == null ? '–' : `${r.returnPct >= 0 ? '+' : '−'}${Math.abs(r.returnPct).toFixed(1)}%`}</span>
                                <span className="text-right tabular-nums">{r.pf == null ? '–' : r.pf === Infinity ? '∞' : r.pf.toFixed(1)}</span>
                                <button type="button" onClick={() => { setRaw((v) => ({ ...v, tp1: r.rr })); setTab('overview') }} className="sim-press rounded-full px-1.5 py-0.5 text-[7.5px] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>Use</button>
                              </div>
                            ))}
                          </Card>
                          <p className="px-1 text-[8px] leading-snug opacity-70">Each row re-runs your {filtered.length} entries as if the target had been 1:X and the whole lot closed there. A win that only went as far as a lower tagged RRR closes at that lower RRR; a win with no RRR tag is assumed to have reached it. Losses stay −1R. “Use” sets the 1st TP.</p>
                        </>
                      )
                    })()}
                  </div>
                )}

                {tab === 'filters' && (
                  <div className="flex flex-col gap-3">
                    <div className="grid gap-2 sm:grid-cols-3">
                      {[
                        ['Highest win rate', bestRate, (r) => pct(r.winRate), GREEN],
                        ['Most profit', bestNet, (r) => money(r.net), GREEN],
                        ['Biggest loss', worstNet && worstNet.net < 0 ? worstNet : null, (r) => money(r.net), RED],
                      ].map(([title, r, val, c], i) => (
                        <Card key={title} className="px-3 py-2.5" delay={i * 50}>
                          <Label>{title}</Label>
                          {r ? (
                            <>
                              <div className="mt-0.5 flex items-baseline gap-2"><span className="text-[20px] font-extrabold tabular-nums" style={{ color: c }}>{val(r)}</span><span className="truncate text-[10.5px] font-bold">{r.label}</span></div>
                              <div className="text-[8.5px] font-semibold opacity-70">{r.field} · {r.count} trades</div>
                            </>
                          ) : <div className="mt-1 text-[9.5px] opacity-60">–</div>}
                        </Card>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Segmented id="sort" value={sortBy} onChange={setSortBy} options={[['winRate', 'Win rate'], ['net', 'Profit'], ['count', 'Trades']]} />
                      <label className="flex items-center gap-1.5 text-[8.5px] font-bold">
                        At least
                        <input type="number" min="1" max="50" value={minTrades} onChange={(e) => setMinTrades(Math.max(1, Number(e.target.value) || 1))} className="sim-input w-12 px-1.5 py-0.5 text-center text-[9.5px] font-bold" aria-label="Minimum trades" />
                        trades
                      </label>
                      <span className="text-[8px] opacity-65">Each row is “if I had only taken this”, with your account settings.</span>
                    </div>

                    <Card className="overflow-hidden p-1.5" delay={60}>
                      <div className="grid grid-cols-[22px_minmax(0,1.4fr)_44px_minmax(60px,1fr)_64px_46px_48px] items-center gap-x-2 px-2 py-1 text-[7px] font-extrabold uppercase opacity-65 max-sm:grid-cols-[22px_minmax(0,1fr)_44px_56px_62px_0px_0px]">
                        <span>#</span><span>Option</span><span className="text-right">Trades</span><span>Win rate</span><span className="text-right">Profit</span><span className="text-right max-sm:hidden">PF</span><span />
                      </div>
                      {ranked.length === 0 && <div className="px-3 py-4 text-center text-[9.5px] opacity-70">Nothing has {minTrades}+ trades. Lower the minimum.</div>}
                      {ranked.map((r, i) => (
                        <motion.div layout="position" transition={SPRING} key={`${r.fieldId}:${r.key}`} className="grid grid-cols-[22px_minmax(0,1.4fr)_44px_minmax(60px,1fr)_64px_46px_48px] items-center gap-x-2 rounded-xl px-2 py-1.5 text-[9.5px] hover:bg-black/5 max-sm:grid-cols-[22px_minmax(0,1fr)_44px_56px_62px_0px_0px]">
                          <span className="text-[8.5px] font-extrabold opacity-60">{i === 0 && sortBy === 'winRate' ? <Trophy size={12} style={{ color: '#ca8a04' }} /> : i + 1}</span>
                          <span className="flex min-w-0 items-center gap-1.5"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: r.color || 'var(--ta-accent)' }} /><span className="truncate font-bold">{r.label}</span><span className="hidden truncate text-[7.5px] opacity-55 md:inline">{r.field}</span></span>
                          <span className="text-right font-semibold tabular-nums">{r.count}</span>
                          <span className="flex flex-col gap-0.5"><span className="font-extrabold tabular-nums" style={{ color: rateTone(r.winRate) }}>{pct(r.winRate)} <span className="text-[7.5px] font-semibold opacity-60">{r.wins}/{r.wins + r.losses}</span></span><WinBar rate={r.winRate} /></span>
                          <span className="text-right font-extrabold tabular-nums" style={{ color: tone(r.net) }}>{money(r.net)}</span>
                          <span className="text-right tabular-nums max-sm:hidden">{r.pf == null ? '–' : r.pf === Infinity ? '∞' : r.pf.toFixed(1)}</span>
                          <button type="button" onClick={() => only([r])} className="sim-press rounded-full px-1.5 py-0.5 text-[7.5px] font-bold max-sm:hidden" style={{ backgroundColor: 'var(--ta-bg)' }}>Use</button>
                        </motion.div>
                      ))}
                    </Card>

                    <Card className="p-1.5" delay={100}>
                      <div className="px-2 pb-1 pt-1.5"><Label>Best combinations (two filters together)</Label></div>
                      {rankedCombos.length === 0 && <div className="px-3 py-4 text-center text-[9.5px] opacity-70">No two-filter combination has {minTrades}+ trades.</div>}
                      {rankedCombos.map((c, i) => (
                        <div key={c.key} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-[9.5px] hover:bg-black/5">
                          <span className="w-5 text-[8.5px] font-extrabold opacity-60">{i + 1}</span>
                          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                            {c.parts.map((p, k) => (
                              <span key={p.fieldId} className="flex items-center gap-1">{k > 0 && <span className="opacity-50">+</span>}<span className="rounded-full border px-1.5 py-[1px] text-[8.5px] font-bold" style={{ borderColor: p.color || LINE }}>{p.label}</span></span>
                            ))}
                          </span>
                          <span className="font-extrabold tabular-nums" style={{ color: rateTone(c.winRate) }}>{pct(c.winRate)}</span>
                          <span className="w-9 text-right tabular-nums opacity-70">{c.wins}/{c.wins + c.losses}</span>
                          <span className="w-16 text-right font-extrabold tabular-nums" style={{ color: tone(c.net) }}>{money(c.net)}</span>
                          <button type="button" onClick={() => only(c.parts)} className="sim-press rounded-full px-1.5 py-0.5 text-[7.5px] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>Use</button>
                        </div>
                      ))}
                    </Card>
                  </div>
                )}

                {tab === 'trades' && (
                  <Card className="overflow-hidden p-1.5">
                    <div className="grid grid-cols-[84px_46px_48px_52px_1fr_72px_82px] items-center gap-x-2 px-2 py-1 text-[7px] font-extrabold uppercase opacity-65">
                      <span>Date</span><span>Side</span><span>Result</span><span>Paid</span><span /><span className="text-right">P/L</span><span className="text-right">Balance</span>
                    </div>
                    {res.trades.map((t, i) => (
                      <div key={t.rk} className="grid grid-cols-[84px_46px_48px_52px_1fr_72px_82px] items-center gap-x-2 rounded-lg px-2 py-1 text-[9.5px] tabular-nums hover:bg-black/5">
                        <span className="font-semibold">{t.date}</span>
                        <span className="font-bold">{sideOf(t, prepared.f)}</span>
                        <span className="font-extrabold" style={{ color: t.result === 'win' ? GREEN : t.result === 'loss' ? RED : 'inherit' }}>{t.result === 'win' ? 'Win' : t.result === 'loss' ? 'Loss' : 'BE'}</span>
                        <span className="font-semibold opacity-75">{t.r > 0 ? `${t.r.toFixed(1)}R` : t.r < 0 ? '−1R' : '0R'}</span>
                        <span className="text-[7.5px] opacity-60">{t.tp === 2 ? '1st TP + 2nd TP' : t.tp === 1 ? '1st TP' : ''}{i === 0 ? '' : ''}</span>
                        <span className="text-right font-extrabold" style={{ color: tone(t.pnl) }}>{money(t.pnl, 2)}</span>
                        <span className="text-right font-semibold">{plain(t.equity, 2)}</span>
                      </div>
                    ))}
                  </Card>
                )}

                {tab === '3d' && (
                  <Suspense fallback={<Card className="p-8 text-center text-[9.5px] font-semibold">Loading 3D view…</Card>}>
                    <SimulationScene3D trades={res.trades} money={(n) => money(n, 2)} />
                  </Suspense>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </motion.div>
  )
}

const sideOf = (t, f) => {
  if (!f.bs) return ''
  const v = t.row[f.bs.fieldId]
  return v === 'buy' ? 'Buy' : v === 'sell' ? 'Sell' : ''
}
