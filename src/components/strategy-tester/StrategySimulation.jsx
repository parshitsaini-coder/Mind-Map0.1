import { lazy, memo, Suspense, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, animate, motion, useReducedMotion } from 'framer-motion'
import { animate as anime, stagger } from 'animejs'
import { ChevronLeft, ChevronRight, CircleDot, FlaskConical, Pause, Play, RotateCcw, Spline, TrendingDown, Trophy, X } from 'lucide-react'
import { LITE } from '../../lib/perfMode'
import DailyBarsPro from './DailyBarsPro'
import { rowsForMonth } from '../../utils/strategyBreakdown'
import { MONTH_NAMES } from '../../utils/strategyTesterFields'
import {
  DEFAULT_SIM,
  cleanSim,
  combos,
  filterCats,
  rankCats,
  leaderboard,
  passesFilters,
  prepareTrades,
  project,
  rrLadder,
  positionsOf,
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
  boxShadow: 'inset 0 1px 0 var(--lg-spec, #fff), 0 10px 20px -14px rgba(20,30,50,0.5)',
}

const CSS = `
@property --mx { syntax: '<length>'; inherits: false; initial-value: 0px }
@property --my { syntax: '<length>'; inherits: false; initial-value: 0px }
@property --sim-a { syntax: '<angle>'; initial-value: 0deg; inherits: false }
.sim-root {
  /* primitive */
  --sim-fs-2xs: 9.5px; --sim-fs-xs: 10.5px; --sim-fs-sm: 11.5px; --sim-fs-md: 12.5px; --sim-fs-lg: 15px; --sim-fs-xl: 17px; --sim-fs-hero: 34px;
  /* semantic */
  --sim-r-card: 14px; --sim-r-ctl: 9px; --sim-pos: #16a34a; --sim-neg: #dc2626;
  /* crisp text */
  font-family: Inter, 'SF Pro Text', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility; font-kerning: normal; font-variant-numeric: tabular-nums lining-nums;
}
.sim-root svg text { font-family: inherit; text-rendering: geometricPrecision }
.sim-root .font-extrabold { font-weight: 700 }
.sim-root .sim-heavy { font-weight: 800 }
.sim-root .opacity-55, .sim-root .opacity-60, .sim-root .opacity-65 { opacity: .8 }
.sim-root .opacity-70, .sim-root .opacity-75 { opacity: .9 }
.sim-card { position: relative; transition: transform .22s cubic-bezier(.22,1,.36,1); animation: sim-in .5s cubic-bezier(.22,1.25,.36,1) var(--d, 0ms) backwards }
.sim-card:hover { transform: translate3d(0,-2px,0) }
@keyframes sim-in { from { opacity: 0; transform: translate3d(0,14px,0) scale(.97) } }
.sim-card { overflow: hidden; flex-shrink: 0 }
.sim-card::before { content: ''; position: absolute; left: 0; top: 0; width: 300px; height: 300px; margin: -150px 0 0 -150px; border-radius: 50%; pointer-events: none; opacity: 0; z-index: 0;
  transform: translate3d(var(--mx, 0px), var(--my, 0px), 0); transition: opacity .25s ease;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--ta-accent) 16%, transparent), transparent) }
.sim-card:hover::before { opacity: 1; will-change: transform, opacity }
.sim-card > * { position: relative; z-index: 1 }
.sim-card > .sim-orbs { position: absolute; inset: 0; z-index: 0; pointer-events: none }
.sim-orb { position: absolute; border-radius: 50%; opacity: .55; will-change: transform; background: radial-gradient(closest-side, var(--o, #22c55e), transparent) }
.sim-orb.o1 { animation: sim-d1 9s ease-in-out infinite alternate }
.sim-orb.o2 { animation: sim-d2 11s ease-in-out infinite alternate }
.sim-orb.o3 { animation: sim-d3 10s ease-in-out infinite alternate }
@keyframes sim-d1 { to { transform: translate3d(46px,-14px,0) scale(1.3) } }
@keyframes sim-d2 { to { transform: translate3d(-54px,18px,0) scale(1.35) } }
@keyframes sim-d3 { to { transform: translate3d(30px,-20px,0) scale(1.25) } }
.sim-beam::after { content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 1.5px; pointer-events: none; z-index: 2;
  background: conic-gradient(from var(--sim-a), transparent 0 68%, var(--ta-accent) 84%, var(--sim-tone, #22c55e) 93%, transparent 100%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude;
  animation: sim-spin 2.8s cubic-bezier(.4,0,.2,1) 1 both }
@keyframes sim-spin { from { --sim-a: 0deg; opacity: 1 } 70% { opacity: 1 } to { --sim-a: 360deg; opacity: .3 } }
.sim-head { position: relative }
.sim-head { overflow: hidden }
.sim-head::after { content: ''; position: absolute; left: 0; bottom: 0; height: 1.5px; width: 38%; opacity: .8; background: linear-gradient(90deg, transparent, var(--ta-accent), var(--sim-tone, #22c55e), transparent); will-change: transform; animation: sim-sweep 5.5s linear infinite }
@keyframes sim-sweep { from { transform: translate3d(-100%,0,0) } to { transform: translate3d(265%,0,0) } }
.sim-ambient { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: 0 }
.sim-ambient i { position: absolute; border-radius: 50%; opacity: .34; will-change: transform; background: radial-gradient(closest-side, var(--o, var(--ta-accent)), transparent) }
@keyframes sim-float { 0%, 100% { transform: translate3d(0,0,0) scale(1) } 50% { transform: translate3d(4%,5%,0) scale(1.15) } }
.sim-press { transition: transform .16s cubic-bezier(.34,1.56,.64,1), background-color .18s ease, filter .18s ease }
.sim-press:hover:not(:disabled) { filter: brightness(1.08); transform: translateY(-1px) }
.sim-press:active:not(:disabled) { transform: scale(.94) }
.sim-draw { stroke-dasharray: 1; stroke-dashoffset: 1; animation: sim-draw 1s cubic-bezier(.16,1,.3,1) .1s forwards }
@keyframes sim-draw { to { stroke-dashoffset: 0 } }
.sim-fade { animation: sim-fade .8s ease .5s backwards }
@keyframes sim-fade { from { opacity: 0 } }
.sim-pop { transform-box: fill-box; transform-origin: center; animation: sim-pop .45s cubic-bezier(.34,1.56,.64,1) backwards }
@keyframes sim-pop { from { transform: scale(0); opacity: 0 } }
.sim-row { animation: sim-row .38s cubic-bezier(.16,1,.3,1) backwards }
@keyframes sim-row { from { opacity: 0; transform: translate3d(-10px,0,0) } }
.sim-hd { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none }
.sim-hd::before { content: ''; position: absolute; left: -8px; top: -8px; width: 16px; height: 16px; border-radius: 50%; background: currentColor; opacity: 0; will-change: transform, opacity; animation: sim-ring 1.9s ease-out 1.6s infinite }
.sim-hd::after { content: ''; position: absolute; left: -5.5px; top: -5.5px; width: 11px; height: 11px; border-radius: 50%; background: currentColor; border: 2px solid var(--ta-surface); box-sizing: border-box }
@keyframes sim-ring { 0% { transform: scale(.5); opacity: .7 } 100% { transform: scale(2.4); opacity: 0 } }
.sim-cv { content-visibility: auto; contain-intrinsic-size: auto 30px }
.sim-cv-lg { content-visibility: auto; contain-intrinsic-size: auto 190px }
.sim-flask { display: inline-flex; animation: sim-wiggle 5.5s ease-in-out infinite }
@keyframes sim-wiggle { 0%, 26%, 100% { transform: rotate(0) } 6% { transform: rotate(-14deg) } 12% { transform: rotate(12deg) } 18% { transform: rotate(-6deg) } }
.sim-input { background: var(--ta-bg); border: 1px solid ${LINE}; border-radius: var(--sim-r-ctl); color: var(--ta-ink); transition: border-color .15s ease, box-shadow .2s ease }
.sim-input:focus { outline: none; border-color: var(--ta-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ta-accent) 25%, transparent) }
@media (prefers-reduced-motion: reduce) { .sim-root *, .sim-root *::before, .sim-root *::after { animation: none !important } .sim-draw { stroke-dashoffset: 0 } }
@media (prefers-reduced-transparency: reduce) { .sim-head { backdrop-filter: none !important } }
`

// ---------- small helpers ----------

const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–')
const money = (n, d = 0) => (Number.isFinite(n) ? `${n < 0 ? '−' : '+'}$${fmt(Math.abs(n), d)}` : '–')
const plain = (n, d = 0) => (Number.isFinite(n) ? `${n < 0 ? '−' : ''}$${fmt(Math.abs(n), d)}` : '–')
const pct = (n, d = 0) => (n == null || !Number.isFinite(n) ? '–' : `${n.toFixed(d)}%`)
const tone = (n) => (n > 0 ? GREEN : n < 0 ? RED : 'var(--ta-ink)')
const rateTone = (n) => (n == null ? 'var(--ta-ink)' : n >= 50 ? GREEN : RED)

const reducedPref = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// anime.js: bars grow from the zero line, centre first, then outwards.
function useGrow(ref, key) {
  useLayoutEffect(() => {
    const bars = ref.current?.querySelectorAll('.sim-bar')
    if (!bars?.length || reducedPref()) return undefined
    const a = anime(bars, { scaleY: [0, 1], opacity: [0, 1], duration: 750, ease: 'outExpo', delay: stagger(22, { from: 'center' }) })
    return () => a.revert()
  }, [key]) // eslint-disable-line
}

// Slow drifting colour orbs behind the hero number: pure CSS transform (compositor), desktop only.
function HeroOrbs({ up }) {
  if (LITE) return null
  const c = up ? '#22c55e' : '#ef4444'
  return (
    <div aria-hidden className="sim-orbs">
      <i className="sim-orb o1" style={{ '--o': c, left: '2%', top: '-60%', width: 220, height: 220 }} />
      <i className="sim-orb o2" style={{ '--o': '#38bdf8', left: '38%', top: '-10%', width: 190, height: 190 }} />
      <i className="sim-orb o3" style={{ '--o': c, right: '0%', top: '-55%', width: 210, height: 210 }} />
    </div>
  )
}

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

// Entrance + hover lift are CSS (compositor). The spotlight is one rAF-throttled var update.
function Card({ children, className = '', delay = 0, style, beam = false }) {
  const ref = useRef(null)
  const box = useRef(null)
  const raf = useRef(0)
  const enter = LITE ? undefined : () => { box.current = ref.current?.getBoundingClientRect() }
  const move = LITE ? undefined : (e) => {
    const r = box.current
    if (!r || raf.current) return
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    raf.current = requestAnimationFrame(() => {
      raf.current = 0
      ref.current?.style.setProperty('--mx', `${x}px`)
      ref.current?.style.setProperty('--my', `${y}px`)
    })
  }
  return (
    <div ref={ref} onPointerEnter={enter} onPointerMove={move} className={`sim-card ${beam && !LITE ? 'sim-beam' : ''} min-w-0 rounded-[var(--sim-r-card)] border ${className}`} style={{ ...GLASS, '--d': `${delay}ms`, ...style }}>
      {children}
    </div>
  )
}

function Label({ children }) {
  return <div className="text-[length:var(--sim-fs-2xs)] font-extrabold uppercase tracking-[0.05em]" style={{ color: 'var(--ta-ink)', opacity: 0.8 }}>{children}</div>
}

function Kpi({ label, children, sub, color, delay }) {
  return (
    <Card className="px-2.5 py-1.5" delay={delay}>
      <Label>{label}</Label>
      <div className="mt-0.5 text-[length:var(--sim-fs-lg)] font-extrabold leading-tight tabular-nums" style={{ color: color || 'var(--ta-ink)', letterSpacing: '-0.02em' }}>{children}</div>
      {sub != null && <div className="mt-0.5 text-[length:var(--sim-fs-xs)] font-semibold tabular-nums" style={{ color: 'var(--ta-ink)', opacity: 0.75 }}>{sub}</div>}
    </Card>
  )
}

// Number box that lets you clear it while typing.
function Field({ label, value, onChange, suffix, step = 'any', hint }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between"><Label>{label}</Label>{hint && <span className="text-[length:var(--sim-fs-2xs)] opacity-60">{hint}</span>}</span>
      <span className="relative mt-0.5 block">
        <input
          className="sim-input w-full px-2 py-1 pr-7 text-[12.5px] font-bold tabular-nums"
          inputMode="decimal"
          type="number"
          min="0"
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => e.target.select()}
        />
        {suffix && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[length:var(--sim-fs-xs)] font-bold opacity-60">{suffix}</span>}
      </span>
    </label>
  )
}

function Segmented({ value, onChange, options, id }) {
  return (
    <div className="flex rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }} role="tablist">
      {options.map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)} className="sim-press relative flex-1 whitespace-nowrap rounded-full px-2 py-[3px] text-[length:var(--sim-fs-xs)] font-bold" style={{ color: value === k ? '#fffcf2' : 'var(--ta-ink)' }}>
          {value === k && <motion.span layoutId={`seg-${id}`} transition={SPRING} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)', boxShadow: '0 4px 12px -4px var(--ta-accent)' }} />}
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>
  )
}

// ---------- charts (plain SVG) ----------

// Monotone cubic through the points (smooth, never overshoots a trade).
function smoothPts(pts) {
  const n = pts.length
  if (n === 0) return ''
  const f = (v) => v.toFixed(1)
  if (n === 1) return `M${f(pts[0][0])} ${f(pts[0][1])}`
  const dx = []
  const m = []
  const t = new Array(n).fill(0)
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1) }
  t[0] = m[0]
  t[n - 1] = m[n - 2]
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue }
    const a = t[i] / m[i]
    const b = t[i + 1] / m[i]
    const h = Math.hypot(a, b)
    if (h > 3) { const k = 3 / h; t[i] = k * a * m[i]; t[i + 1] = k * b * m[i] }
  }
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d += ` C${f(pts[i][0] + h)} ${f(pts[i][1] + t[i] * h)} ${f(pts[i + 1][0] - h)} ${f(pts[i + 1][1] - t[i + 1] * h)} ${f(pts[i + 1][0])} ${f(pts[i + 1][1])}`
  }
  return d
}

const niceTicks = (lo, hi, count = 5) => {
  const raw = (hi - lo) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((v) => v >= raw) || mag * 10
  const out = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6))
  return { ticks: out, step }
}

const NO_TRADES = []
const UP = '#22c55e'
const DOWN = '#ef4444'

// Hover lives in its own component: moving the mouse re-renders only this tooltip, never the chart.
// The card is light and solid in every theme, so its text is always readable.
const TIP_BG = {
  backgroundColor: 'var(--lg-base, #ffffff)',
  backgroundImage: 'linear-gradient(rgba(255,255,255,0.82), rgba(255,255,255,0.72))',
  border: '1px solid rgba(255,255,255,0.95)',
  color: '#111827',
  boxShadow: '0 14px 30px -12px rgba(15,23,42,0.45), 0 2px 8px -4px rgba(15,23,42,0.25)',
}
const ChartHover = memo(function ChartHover({ curve, trades, capital, uid, W, H, P, lo, hi, n }) {
  const [hover, setHover] = useState(null)
  const raf = useRef(0)
  const want = useRef(null)
  const X = (i) => P.l + (i / n) * (W - P.l - P.r)
  const Y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b)
  const bottom = H - P.b
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    want.current = Math.max(0, Math.min(n, Math.round(((x - P.l) / (W - P.l - P.r)) * n)))
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; setHover(want.current) })
  }
  const leave = (e) => {
    if (e.pointerType === 'touch') return // on touch the card stays after the finger lifts
    want.current = null; cancelAnimationFrame(raf.current); raf.current = 0; setHover(null)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const hv = hover != null ? curve[hover] : null
  const ht = hover > 0 ? trades[hover - 1] : null
  const color = hv && hv.equity >= capital ? UP : DOWN
  const left = hv ? (X(hover) / W) * 100 : 0
  const flip = hv && X(hover) > W * 0.55
  const vs = hv && capital > 0 ? ((hv.equity - capital) / capital) * 100 : null
  let peak = capital
  for (let i = 0; i <= (hover ?? -1) && i < curve.length; i++) peak = Math.max(peak, curve[i].equity)
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full touch-pan-y select-none" aria-hidden>
        <defs>
          <linearGradient id={`${uid}x`} gradientUnits="userSpaceOnUse" x1="0" y1={P.t} x2="0" y2={bottom}>
            <stop offset="0" stopColor="currentColor" stopOpacity="0" /><stop offset="0.5" stopColor="currentColor" stopOpacity="0.5" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width={W} height={H} fill="transparent" onPointerDown={move} onPointerMove={move} onPointerLeave={leave} />
        {hv && (
          <g pointerEvents="none">
            <line x1={X(hover)} x2={X(hover)} y1={P.t} y2={bottom} stroke={`url(#${uid}x)`} strokeWidth="1.2" />
            <motion.circle initial={false} animate={{ cx: X(hover), cy: Y(hv.equity) }} transition={SPRING} r="10" fill={color} opacity="0.18" />
            <motion.circle initial={false} animate={{ cx: X(hover), cy: Y(hv.equity) }} transition={SPRING} r="5.5" fill="#fff" stroke={color} strokeWidth="2.6" />
          </g>
        )}
      </svg>
      <AnimatePresence>
        {hv && (
          <motion.div key="tip" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }} className="pointer-events-none absolute top-1 z-10" style={{ left: `${left}%`, transition: 'left .18s cubic-bezier(.23,1,.32,1)' }}>
            <div style={{ transform: flip ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)' }}>
              <motion.div initial={{ scale: 0.92, y: 6 }} animate={{ scale: 1, y: 0 }} transition={SPRING} className="w-[196px] rounded-xl px-2.5 py-2 tabular-nums" style={{ ...TIP_BG, borderTop: `3px solid ${color}` }}>
                <div className="flex items-center justify-between gap-1 text-[9.5px] font-bold">
                  <span className="truncate">{hover === 0 ? 'Start' : `Trade #${hover} · ${hv.date}`}</span>
                  {ht && <span className="rounded-full px-1.5 text-[8.5px] font-extrabold text-white" style={{ backgroundColor: ht.pnl > 0 ? '#15803d' : ht.pnl < 0 ? '#b91c1c' : '#64748b' }}>{ht.pnl > 0 ? 'WIN' : ht.pnl < 0 ? 'LOSS' : 'EVEN'}</span>}
                </div>
                <div className="mt-0.5 flex items-baseline justify-between">
                  <motion.span key={hover} initial={{ opacity: 0.3, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-[16px] font-extrabold leading-tight">{plain(hv.equity, 2)}</motion.span>
                  {ht && <span className="text-[11px] font-extrabold" style={{ color: ht.pnl >= 0 ? '#15803d' : '#b91c1c' }}>{money(ht.pnl, 2)}</span>}
                </div>
                <div className="flex justify-between gap-1 text-[9px] font-semibold" style={{ color: '#374151' }}>
                  <span>{vs == null ? '' : `${vs >= 0 ? '+' : '−'}${Math.abs(vs).toFixed(1)}% vs start`}</span>
                  {peak - hv.equity > 0.005 && <span style={{ color: '#b91c1c' }}>{plain(peak - hv.equity, 2)} below peak</span>}
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
})

// Straight "staircase" version of the line: flat until the next trade lands.
const stepPts = (pts) => pts.map(([x, y], i) => (i === 0 ? `M${x.toFixed(1)} ${y.toFixed(1)}` : `H${x.toFixed(1)} V${y.toFixed(1)}`)).join(' ')

// An on/off pill above the chart.
function Toggle({ on, onClick, Icon, children }) {
  return (
    <motion.button type="button" aria-pressed={on} whileTap={{ scale: 0.92 }} onClick={onClick} className="flex items-center gap-1 rounded-full px-2 py-[3px] text-[length:var(--sim-fs-xs)] font-bold" style={{ backgroundColor: on ? 'var(--ta-accent)' : 'var(--ta-bg)', color: on ? '#fffcf2' : 'var(--ta-ink)', transition: 'background-color .18s ease, color .18s ease' }}>
      <motion.span key={String(on)} initial={{ rotate: -60, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={SPRING} className="flex"><Icon size={11} /></motion.span>
      {children}
    </motion.button>
  )
}

const EquityChart = memo(function EquityChart({ curve, capital, band, trades }) {
  const uid = useId().replace(/:/g, '')
  const W = 800
  const H = 240
  const P = { l: 50, r: 16, t: 18, b: 26 }
  const lineRef = useRef(null)
  const glowRef = useRef(null)
  const glow2Ref = useRef(null)
  const clipRef = useRef(null)
  const headRef = useRef(null)
  const liveRef = useRef(null)
  const playRef = useRef(null)
  const [shape, setShape] = useState('smooth')
  const [dots, setDots] = useState(true)
  const [dd, setDd] = useState(false)
  const [run, setRun] = useState(0) // 0 = first draw, each Replay adds one
  const [playing, setPlaying] = useState(false)
  const [paused, setPaused] = useState(false)
  const n = Math.max(1, curve.length - 1)
  const eq = curve.map((c) => c.equity)
  const all = [...eq, capital, ...(band ? [...band.p10, ...band.p90] : [])]
  let lo = Math.min(...all)
  let hi = Math.max(...all)
  if (hi - lo < 1) { hi += 1; lo -= 1 }
  const pad = (hi - lo) * 0.12
  lo -= pad
  hi += pad
  const X = (i) => P.l + (i / n) * (W - P.l - P.r)
  const Y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b)
  const yb = Y(capital)
  const bottom = H - P.b
  const pts = eq.map((v, i) => [X(i), Y(v)])
  const draw = shape === 'step' ? stepPts : smoothPts
  const line = draw(pts)
  let top = capital
  const peaks = eq.map((v, i) => [X(i), Y((top = Math.max(top, v)))])
  const ddArea = dd && !band ? `${draw(peaks)} ${draw([...pts].reverse()).replace('M', 'L')} Z` : ''
  const area = `${line} L${X(eq.length - 1).toFixed(1)} ${yb.toFixed(1)} L${X(0).toFixed(1)} ${yb.toFixed(1)} Z`
  const last = eq[eq.length - 1]
  const up = last >= capital
  const off = Math.min(1, Math.max(0, (yb - P.t) / (bottom - P.t)))
  const { ticks, step } = niceTicks(lo, hi)
  const td = step < 1 ? 2 : step % 1 ? 1 : 0
  const xi = [...new Set(Array.from({ length: Math.min(5, n + 1) }, (_, k) => Math.round((k * n) / (Math.min(5, n + 1) - 1 || 1))))]
  const multiYear = curve[1]?.date && curve[n]?.date && curve[1].date.slice(0, 4) !== curve[n].date.slice(0, 4)
  const xLabel = (i) => (band ? `trade ${i}` : i === 0 ? 'Start' : multiYear ? (curve[i]?.date || '').slice(2) : (curve[i]?.date || '').slice(5))
  const ip = eq.reduce((m, v, i) => (v > eq[m] ? i : m), 0)
  const il = eq.reduce((m, v, i) => (v < eq[m] ? i : m), 0)
  const sig = `${eq.length}:${last.toFixed(2)}:${capital}:${band ? 1 : 0}`
  // A replay is slower, so each trade can be followed.
  const secs = run ? Math.min(12, Math.max(4, n * 0.18)) : 1.7
  const replay = () => {
    const c = playRef.current
    if (playing && c) {
      if (paused) c.play()
      else c.pause()
      setPaused(!paused)
      return
    }
    setRun((r) => r + 1)
  }

  // Draw the line, wipe the fill, and carry the glowing head along with it.
  useLayoutEffect(() => {
    const path = lineRef.current
    if (!path) return undefined
    const L = path.getTotalLength()
    const set = (t) => {
      for (const el of [path, glowRef.current, glow2Ref.current]) if (el) { el.style.strokeDasharray = `${L}`; el.style.strokeDashoffset = `${L * (1 - t)}` }
      const pt = path.getPointAtLength(L * t)
      clipRef.current?.setAttribute('width', String(Math.max(0, pt.x - P.l + 3)))
      if (liveRef.current) {
        const k = Math.max(0, Math.min(eq.length - 1, Math.floor(((pt.x - P.l) / (W - P.l - P.r)) * n + 0.02)))
        liveRef.current.textContent = `Trade ${k}/${eq.length - 1} · ${plain(eq[k], 2)}`
      }
      if (headRef.current) { headRef.current.style.left = `${((pt.x / W) * 100).toFixed(2)}%`; headRef.current.style.top = `${((pt.y / H) * 100).toFixed(2)}%` }
    }
    const done = () => {
      for (const el of [path, glowRef.current, glow2Ref.current]) if (el) el.style.strokeDasharray = 'none'
      clipRef.current?.setAttribute('width', String(W))
      setPlaying(false)
      setPaused(false)
    }
    if (reducedPref()) { set(1); done(); return undefined }
    set(0)
    setPlaying(run > 0)
    setPaused(false)
    const c = animate(0, 1, { duration: secs, ease: run ? 'linear' : [0.22, 1, 0.36, 1], onUpdate: set, onComplete: done })
    playRef.current = c
    return () => c.stop()
  }, [sig, run, shape]) // eslint-disable-line

  const strokeUrl = band ? 'var(--ta-accent)' : `url(#${uid}s)`
  const pctNow = capital > 0 ? ((last - capital) / capital) * 100 : 0
  const chips = band
    ? [['Typical end', plain(band.p50[band.p50.length - 1]), 'var(--ta-accent)'], ['Good case', plain(band.p90[band.p90.length - 1]), UP], ['Bad case', plain(band.p10[band.p10.length - 1]), DOWN]]
    : [['Now', `${plain(last)} (${pctNow >= 0 ? '+' : '−'}${Math.abs(pctNow).toFixed(1)}%)`, up ? UP : DOWN], ['Peak', plain(eq[ip]), UP], ['Low', plain(eq[il]), DOWN], ['Trades', String(trades.length), 'var(--ta-slate)']]
  const marks = band ? [] : [['Peak', ip, UP, -11], ['Low', il, DOWN, 17]].filter(([, i]) => i > 0 && i < eq.length - 1 && eq[ip] !== eq[il])

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-1.5">
        {chips.map(([k, v, c], i) => (
          <motion.span key={k} initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ ...SPRING, delay: 0.25 + i * 0.07 }} className="inline-flex items-center gap-1.5 rounded-full px-2 py-[2px] text-[length:var(--sim-fs-xs)] font-bold tabular-nums" style={{ backgroundColor: 'var(--ta-bg)' }}>
            <i className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c }} />
            <span className="opacity-80">{k}</span>
            <span>{v}</span>
          </motion.span>
        ))}
      </div>
      <div className="mb-1 flex flex-wrap items-center gap-1.5">
        {!reducedPref() && <Toggle on={playing} onClick={replay} Icon={playing && !paused ? Pause : Play}>{playing ? (paused ? 'Resume' : 'Pause') : 'Replay'}</Toggle>}
        <Toggle on={shape === 'step'} onClick={() => setShape((v) => (v === 'step' ? 'smooth' : 'step'))} Icon={Spline}>{shape === 'step' ? 'Step' : 'Smooth'}</Toggle>
        {!band && trades.length <= 80 && <Toggle on={dots} onClick={() => setDots((v) => !v)} Icon={CircleDot}>Dots</Toggle>}
        {!band && <Toggle on={dd} onClick={() => setDd((v) => !v)} Icon={TrendingDown}>Drawdown</Toggle>}
        <span ref={liveRef} aria-live="off" className="ml-auto rounded-full px-2 py-[2px] text-[length:var(--sim-fs-xs)] font-extrabold tabular-nums" style={{ backgroundColor: 'var(--ta-bg)', display: playing ? undefined : 'none' }} />
      </div>
      <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y select-none" role="img" aria-label="Account balance after each trade">
        <defs>
          <linearGradient id={`${uid}s`} gradientUnits="userSpaceOnUse" x1="0" y1={P.t} x2="0" y2={bottom}>
            <stop offset="0" stopColor={UP} /><stop offset={Math.max(0, off - 0.012)} stopColor={UP} />
            <stop offset={Math.min(1, off + 0.012)} stopColor={DOWN} /><stop offset="1" stopColor={DOWN} />
          </linearGradient>
          <linearGradient id={`${uid}u`} gradientUnits="userSpaceOnUse" x1="0" y1={P.t} x2="0" y2={yb}>
            <stop offset="0" stopColor={UP} stopOpacity="0.42" /><stop offset="1" stopColor={UP} stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={`${uid}d`} gradientUnits="userSpaceOnUse" x1="0" y1={yb} x2="0" y2={bottom}>
            <stop offset="0" stopColor={DOWN} stopOpacity="0.02" /><stop offset="1" stopColor={DOWN} stopOpacity="0.4" />
          </linearGradient>
          <linearGradient id={`${uid}x`} gradientUnits="userSpaceOnUse" x1="0" y1={P.t} x2="0" y2={bottom}>
            <stop offset="0" stopColor="currentColor" stopOpacity="0" /><stop offset="0.5" stopColor="currentColor" stopOpacity="0.5" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`${uid}w`}><rect ref={clipRef} x={P.l - 3} y="0" width={W} height={H} /></clipPath>
          <clipPath id={`${uid}a`}><rect x="0" y="0" width={W} height={yb} /></clipPath>
          <clipPath id={`${uid}b`}><rect x="0" y={yb} width={W} height={H - yb} /></clipPath>
        </defs>

        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={Y(t)} y2={Y(t)} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="2 5" />
            <text x={P.l - 8} y={Y(t) + 3} textAnchor="end" fontSize="9" fontWeight="600" fill="currentColor" opacity="0.7">{plain(t, td)}</text>
          </g>
        ))}
        {xi.map((i) => <text key={i} x={X(i)} y={H - 7} textAnchor={i === 0 ? 'start' : i === n ? 'end' : 'middle'} fontSize="9" fontWeight="600" fill="currentColor" opacity="0.65">{xLabel(i)}</text>)}

        <g clipPath={`url(#${uid}w)`}>
          {band ? (
            <path d={`${smoothPts(band.p90.map((v, i) => [X(i), Y(v)]))} ${smoothPts(band.p10.map((v, i) => [X(i), Y(v)]).reverse()).replace('M', 'L')} Z`} fill="var(--ta-accent)" opacity="0.16" />
          ) : (
            <>
              <path d={area} fill={`url(#${uid}u)`} clipPath={`url(#${uid}a)`} />
              <path d={area} fill={`url(#${uid}d)`} clipPath={`url(#${uid}b)`} />
            </>
          )}
          {ddArea && (
            <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
              <path d={ddArea} fill={DOWN} opacity="0.2" />
              <path d={draw(peaks)} fill="none" stroke={DOWN} strokeWidth="1.2" strokeDasharray="3 3" />
            </motion.g>
          )}
        </g>

        <line x1={P.l} x2={W - P.r} y1={yb} y2={yb} stroke="currentColor" strokeOpacity="0.5" strokeWidth="1" strokeDasharray="4 4" />
        <g transform={`translate(${W - P.r} ${yb})`}>
          <rect x="-62" y="-17" width="62" height="14" rx="7" fill="var(--ta-bg)" stroke="currentColor" strokeOpacity="0.2" />
          <text x="-31" y="-7" textAnchor="middle" fontSize="8.6" fontWeight="700" fill="currentColor" opacity="0.85">start {plain(capital)}</text>
        </g>

        {!LITE && (
          <>
            <path ref={glowRef} d={line} fill="none" stroke={strokeUrl} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" opacity="0.1" />
            <path ref={glow2Ref} d={line} fill="none" stroke={strokeUrl} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" opacity="0.18" />
          </>
        )}
        <path ref={lineRef} d={line} fill="none" stroke={strokeUrl} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />

        {!band && dots && trades.length <= 80 && (
          <g clipPath={`url(#${uid}w)`}>
            {trades.map((t, i) => <circle key={i} cx={X(i + 1)} cy={Y(t.equity)} r="2.7" fill={t.pnl > 0 ? UP : t.pnl < 0 ? DOWN : '#64748b'} stroke="var(--ta-surface)" strokeWidth="1.2" />)}
          </g>
        )}

        {marks.map(([label, i, c, dy]) => {
          const mx = Math.min(W - P.r - 34, Math.max(P.l + 34, X(i)))
          return (
            <g key={`${label}${run}`} className="sim-pop" style={{ animationDelay: `${secs}s` }}>
              <circle cx={X(i)} cy={Y(eq[i])} r="5.5" fill="none" stroke={c} strokeWidth="1.4" opacity="0.8" />
              <text x={mx} y={Y(eq[i]) + dy} textAnchor="middle" fontSize="9" fontWeight="700" fill={c}>{label} {plain(eq[i])}</text>
            </g>
          )
        })}

      </svg>
      {!band && <ChartHover curve={curve} trades={trades} capital={capital} uid={uid} W={W} H={H} P={P} lo={lo} hi={hi} n={n} />}
      <div ref={headRef} aria-hidden className="sim-hd" style={{ color: band ? 'var(--ta-accent)' : up ? UP : DOWN }} />
    </div>
    </div>
  )
})

function Ring({ value, size = 46 }) {
  const r = size / 2 - 5
  const c = 2 * Math.PI * r
  const v = value == null ? 0 : Math.max(0, Math.min(100, value))
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="5" />
      <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={rateTone(value)} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v / 100) }} transition={SPRING} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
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
          <button key={x} type="button" aria-pressed={on} disabled={x < min} onClick={() => onPick(x)} className="sim-press rounded-[var(--sim-r-ctl)] py-[3px] text-[length:var(--sim-fs-xs)] font-extrabold tabular-nums disabled:opacity-35" style={{ backgroundColor: on ? 'var(--ta-accent)' : 'var(--ta-bg)', color: on ? '#fffcf2' : 'var(--ta-ink)' }}>1:{x}</button>
        )
      })}
    </div>
  )
}

function LadderBars({ ladder, best, maxAbs, onPick }) {
  const ref = useRef(null)
  useGrow(ref, ladder.length)
  return (
    <svg ref={ref} viewBox="0 0 800 190" className="mt-1 w-full" role="img" aria-label="Profit for each risk reward from 1 to 10">
                              <line x1="40" x2="790" y1="95" y2="95" stroke="currentColor" strokeOpacity="0.3" />
                              {ladder.map((r, i) => {
                                const h = Math.max(1.5, (Math.abs(r.net) / maxAbs) * 78)
                                const x = 56 + i * 74
                                return (
                                  <g key={r.rr} onClick={() => onPick(r.rr)} style={{ cursor: 'pointer' }}>
                                    <title>{`1:${r.rr}  ${money(r.net)}  win rate ${pct(r.winRate)}`}</title>
                                    <rect className="sim-bar" style={{ transformOrigin: `${x + 25}px 95px` }} x={x} y={r.net >= 0 ? 95 - h : 95} width="50" height={h} rx="5" fill={r.net >= 0 ? '#16a34a' : '#dc2626'} opacity={best && r.rr === best.rr ? 1 : 0.75} />
                                    <text x={x + 25} y={r.net >= 0 ? 95 - h - 5 : 95 + h + 12} textAnchor="middle" fontSize="9" fontWeight="700" fill="currentColor">{money(r.net)}</text>
                                    <text x={x + 25} y="186" textAnchor="middle" fontSize="9.6" fontWeight="800" fill="currentColor">1:{r.rr}</text>
                                  </g>
                                )
                              })}
                            </svg>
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
    const t = setTimeout(() => { try { localStorage.setItem(lsKey(strategy.id), JSON.stringify(raw)) } catch { /* ignore */ } }, 400)
    return () => clearTimeout(t)
  }, [raw, strategy.id])

  const set = (k) => (v) => setRaw((r) => ({ ...r, [k]: v }))
  const sim = useMemo(() => cleanSim(raw), [raw])
  const viewTab = useDeferredValue(tab) // pill moves instantly, content renders right behind it
  const dsim = useDeferredValue(sim) // typing stays instant; the heavy replay catches up right after

  // Entries of the chosen month (or every month), in date order.
  const prepared = useMemo(() => {
    const items = scope === 'month'
      ? rowsForMonth(strategyEntries, ym.year, ym.month).map(({ rk, row }) => ({ rk, row }))
      : Object.entries(strategyEntries || {}).map(([rk, row]) => ({ rk, row }))
    return prepareTrades(strategy, items)
  }, [strategy, strategyEntries, ym, scope])

  const cats = useMemo(() => filterCats(strategy), [strategy])
  const rankCategories = useMemo(() => rankCats(strategy), [strategy]) // Best filters never ranks by RRR (it is an outcome)
  const filtered = useMemo(() => prepared.trades.filter((t) => passesFilters(t.row, cats, filters)), [prepared, cats, filters])
  const res = useMemo(() => simulate(filtered, dsim), [filtered, dsim])
  const activeFilterCount = Object.values(filters).reduce((n, a) => n + (a?.length || 0), 0)

  // Share of the logged wins that went as far as 2nd TP; feeds the what-if.
  const tp2Share = useMemo(() => (dsim.tp1OnlyOn ? 1 - dsim.tp1OnlyPct / 100 : res.wins > 0 ? res.tp2Hits / res.wins : 0.5), [res, dsim.tp1OnlyOn, dsim.tp1OnlyPct])
  const manual = sim.winMode === 'manual'
  const reduceOn = sim.tp2On && sim.reduceOn
  const shareShown = reduceOn || !sim.tp2On
  const proj = useMemo(() => (manual ? project(dsim, tp2Share, dsim.manualTrades || Math.max(1, filtered.length)) : null), [manual, dsim, tp2Share, filtered.length])
  const eqCurve = useMemo(() => (manual && proj ? [{ equity: dsim.capital }, ...proj.p50.slice(1).map((v) => ({ equity: v }))] : res.curve), [manual, proj, dsim.capital, res.curve])

  const ladder = useMemo(() => (viewTab === 'rrr' ? rrLadder(filtered, dsim) : []), [viewTab, filtered, dsim])
  const board = useMemo(() => leaderboard(prepared.trades, rankCategories, dsim), [prepared, rankCategories, dsim])
  const comboList = useMemo(() => (viewTab === 'filters' ? combos(prepared.trades, rankCategories, dsim, minTrades) : []), [viewTab, prepared, rankCategories, dsim, minTrades])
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
  const positions = positionsOf(sim)
  const toneUp = (manual ? proj.expected : res.net) >= 0
  const hasTrades = filtered.length > 0
  const label = scope === 'month' ? `${MONTH_NAMES[ym.month]} ${ym.year}` : 'All months'

  return (
    <MotionConfig reducedMotion="user">
    <motion.div
      initial={calm ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: calm ? 1 : 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.28, ease: EASE }}
      role="dialog"
      aria-modal="true"
      aria-label="Simulation"
      className={`sim-root fixed inset-0 z-[250] flex flex-col overflow-hidden ${panelClass}`}
      style={{ ...panelStyle, color: 'var(--ta-ink)', '--sim-tone': toneUp ? '#22c55e' : '#ef4444' }}
    >
      <style>{CSS}</style>
      {!LITE && (
        <div aria-hidden className="sim-ambient">
          <i style={{ left: '-6%', top: '-10%', width: 560, height: 560, '--o': 'var(--ta-accent)' }} />
          <i style={{ right: '-8%', bottom: '-12%', width: 600, height: 600, '--o': 'var(--ta-slate)', opacity: 0.22, animationDelay: '-9s' }} />
        </div>
      )}

      {/* header: translucent, content scrolls under it */}
      <div className="sim-head relative z-[2] flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-3 py-2" style={{ borderColor: LINE, backgroundColor: 'color-mix(in srgb, var(--ta-bg) 90%, transparent)' }}>
        <div className="flex items-center gap-1.5">
          <span className="sim-flask"><FlaskConical size={15} style={{ color: 'var(--ta-accent)' }} /></span>
          <h2 className="text-[15px] font-extrabold" style={{ letterSpacing: '-0.02em' }}>Simulation</h2>
          <span className="hidden text-[length:var(--sim-fs-xs)] font-semibold opacity-60 sm:inline">{strategy.name}</span>
        </div>
        <div className="flex items-center gap-1 rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
          <button type="button" aria-label="Previous month" disabled={scope === 'all'} onClick={() => stepMonth(-1)} className="sim-press rounded-full p-1.5 disabled:opacity-30"><ChevronLeft size={13} /></button>
          <span className="min-w-[96px] text-center text-[length:var(--sim-fs-sm)] font-extrabold tabular-nums">{label}</span>
          <button type="button" aria-label="Next month" disabled={scope === 'all'} onClick={() => stepMonth(1)} className="sim-press rounded-full p-1.5 disabled:opacity-30"><ChevronRight size={13} /></button>
        </div>
        <Segmented id="scope" value={scope} onChange={setScope} options={[['month', 'This month'], ['all', 'All months']]} />
        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={() => { setRaw({ ...DEFAULT_SIM }); setFilters({}) }} className="sim-press flex items-center gap-1 rounded-full px-2 py-1 text-[length:var(--sim-fs-xs)] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>
            <RotateCcw size={11} /> Reset
          </button>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close simulation" className="sim-press rounded-full p-1.5 hover:bg-black/10"><X size={15} /></button>
        </div>
      </div>

      <div className="ta-scroll relative z-[1] min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-8 pt-2" style={{ scrollbarGutter: 'stable' }}>
        <div className="mx-auto grid w-full max-w-[1500px] gap-2 lg:grid-cols-[272px_minmax(0,1fr)]">
          {/* ---------- inputs ---------- */}
          <button type="button" onClick={() => setPanelOpen((v) => !v)} aria-expanded={panelOpen} className="sim-press flex items-center justify-between rounded-2xl border px-2.5 py-1.5 text-[length:var(--sim-fs-sm)] font-extrabold lg:hidden" style={GLASS}>
            <span>Account &amp; filters</span>
            <span className="text-[length:var(--sim-fs-xs)] font-bold opacity-70">{plain(sim.capital)} · {sim.lot} lot · {activeFilterCount ? `${activeFilterCount} filters` : 'no filters'} · {panelOpen ? 'Hide' : 'Edit'}</span>
          </button>
          <aside className={`${panelOpen ? 'flex' : 'hidden'} min-w-0 flex-col gap-2 lg:!flex lg:sticky lg:top-0 lg:max-h-[calc(100vh-76px)] lg:self-start lg:overflow-y-auto lg:pr-1`}>
            <Card className="p-2.5">
              <Label>Your account</Label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <Field label="Total amount" value={raw.capital} onChange={set('capital')} suffix="$" />
                <Field label="Lot size" value={raw.lot} onChange={set('lot')} step="0.01" suffix="lot" />
                <Field label="Stop loss" value={raw.slPips} onChange={set('slPips')} suffix="pips" />
                <Field label="Pip value" value={raw.pipValue} onChange={set('pipValue')} suffix="$/lot" hint="gold ≈ 10" />
                <Field label="Commission" value={raw.commission} onChange={set('commission')} suffix="$/lot" />
                <div className="rounded-lg px-2 py-1 text-center" style={{ backgroundColor: 'var(--ta-bg)' }}>
                  <div className="text-[length:var(--sim-fs-2xs)] font-bold opacity-65">{positions > 1 ? 'Risk / entry' : 'Risk / trade'}</div>
                  <div className="text-[length:var(--sim-fs-md)] font-extrabold tabular-nums">{plain(risk * positions, 2)}</div>
                  <div className="text-[length:var(--sim-fs-2xs)] opacity-60">{positions > 1 ? `${positions} trades × ${plain(risk, 2)}` : sim.capital > 0 ? `${((risk / sim.capital) * 100).toFixed(1)}% of account` : ''}</div>
                  {positions > 1 && sim.capital > 0 && <div className="text-[length:var(--sim-fs-2xs)] opacity-60">{((risk * positions / sim.capital) * 100).toFixed(1)}% of account</div>}
                </div>
              </div>
            </Card>

            <Card className="p-2.5" delay={25}>
              <div className="flex items-center justify-between">
                <Label>1st TP</Label>
                <span className="text-[length:var(--sim-fs-xs)] font-bold tabular-nums opacity-75">{sim.tp2On && !sim.reduceOn ? 'full lot at each TP' : `pays ${plain(risk * sim.tp1 * (sim.tp1Share / 100), 2)} · closes ${fmt(sim.lot * (sim.tp1Share / 100), 2)} lot`}</span>
              </div>
              <div className="mt-1 text-[length:var(--sim-fs-2xs)] font-bold opacity-70">Risk : reward</div>
              <RrChips value={sim.tp1} onPick={(x) => setRaw((r) => ({ ...r, tp1: x }))} />
              <div className="mt-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <button type="button" role="switch" aria-checked={reduceOn} aria-label="Reduce quantity at the 1st TP on or off" disabled={!sim.tp2On} onClick={() => setRaw((r) => ({ ...r, reduceOn: !(r.reduceOn !== false) }))} className="sim-press relative h-[16px] w-[28px] shrink-0 rounded-full disabled:opacity-40" style={{ backgroundColor: reduceOn ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 40%, transparent)', transition: 'background-color .2s ease' }}>
                    <motion.span className="absolute top-[2px] h-[12px] w-[12px] rounded-full bg-white shadow" initial={false} animate={{ left: reduceOn ? 14 : 2 }} transition={SPRING} />
                  </button>
                  <span className="text-[length:var(--sim-fs-2xs)] font-bold opacity-70">Reduce quantity by</span>
                </span>
                <span className="text-[length:var(--sim-fs-sm)] font-extrabold tabular-nums">{reduceOn || !sim.tp2On ? `${sim.tp1Share}%` : 'Off'}</span>
              </div>
              <div className="mt-1 grid grid-cols-5 gap-1">
                {[10, 25, 50, 75, 100].map((x) => {
                  const on = shareShown && Math.round(sim.tp1Share) === x
                  return (
                    <button key={x} type="button" aria-pressed={on} disabled={(!sim.tp2On && x !== 100) || (sim.tp2On && !sim.reduceOn)} onClick={() => setRaw((r) => ({ ...r, tp1Share: x }))} className="sim-press rounded-[var(--sim-r-ctl)] py-[3px] text-[length:var(--sim-fs-xs)] font-extrabold tabular-nums disabled:opacity-40" style={{ backgroundColor: on ? 'var(--ta-accent)' : 'var(--ta-bg)', color: on ? '#fffcf2' : 'var(--ta-ink)' }}>{x}%</button>
                  )
                })}
              </div>
              <input type="range" min="1" max="100" step="1" disabled={!sim.tp2On || !sim.reduceOn} value={shareShown ? sim.tp1Share : Math.min(100, Math.max(1, Number(raw.tp1Share) || 50))} onChange={(e) => set('tp1Share')(e.target.value)} className="mt-1.5 w-full disabled:opacity-40" style={{ accentColor: 'var(--ta-accent)' }} aria-label="Percent of the quantity closed at the 1st TP" />
              {sim.tp2On && !sim.reduceOn && <div className="mt-1 text-[length:var(--sim-fs-2xs)] font-bold opacity-75">Off: the lot is never reduced. Each TP hit pays on the full lot and adds up: 1st TP 1:{sim.tp1} + 2nd TP 1:{sim.tp2} = {sim.tp1 + sim.tp2}R.</div>}
              <button type="button" onClick={() => setTab('rrr')} className="sim-press mt-1.5 w-full rounded-full py-1 text-[length:var(--sim-fs-xs)] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>Compare all RRR 1:1 – 1:10 ▸</button>
            </Card>

            <Card className="p-2.5" delay={50}>
              <div className="flex items-center justify-between">
                <Label>2nd TP</Label>
                <button type="button" role="switch" aria-checked={sim.tp2On} aria-label="2nd TP on or off" onClick={() => setRaw((r) => ({ ...r, tp2On: !sim.tp2On }))} className="sim-press relative h-[18px] w-[32px] rounded-full" style={{ backgroundColor: sim.tp2On ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 40%, transparent)', transition: 'background-color .2s ease' }}>
                  <motion.span className="absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow" initial={false} animate={{ left: sim.tp2On ? 16 : 2 }} transition={SPRING} />
                </button>
              </div>
              {sim.tp2On ? (
                <>
                  <div className="mt-1 flex items-center justify-between text-[length:var(--sim-fs-xs)] font-bold tabular-nums opacity-75">
                    <span>Risk : reward</span>
                    <span>pays {plain(risk * sim.tp2 * (1 - sim.tp1Share / 100), 2)} · runs {fmt(sim.lot * (1 - sim.tp1Share / 100), 2)} lot</span>
                  </div>
                  <RrChips value={sim.tp2} min={sim.tp1} onPick={(x) => setRaw((r) => ({ ...r, tp2: x }))} />
                  <div className="mt-2 border-t pt-2" style={{ borderColor: LINE }}>
                    <div className="flex items-center justify-between">
                      <span className="text-[length:var(--sim-fs-2xs)] font-bold opacity-70">Wins that stop at 1st TP</span>
                      <span className="text-[length:var(--sim-fs-sm)] font-extrabold tabular-nums">{sim.tp1OnlyOn ? `${sim.tp1OnlyPct.toFixed(0)}%` : 'Auto'}</span>
                    </div>
                    <div className="mt-1.5"><Segmented id="tp1only" value={sim.tp1OnlyOn ? 'manual' : 'auto'} onChange={(v) => setRaw((r) => ({ ...r, tp1OnlyOn: v === 'manual' }))} options={[['auto', 'From my entries'], ['manual', 'Set %']]} /></div>
                    {sim.tp1OnlyOn ? (
                      <>
                        <div className="mt-1.5 grid grid-cols-5 gap-1">
                          {[0, 25, 50, 75, 100].map((x) => {
                            const on = Math.round(sim.tp1OnlyPct) === x
                            return <button key={x} type="button" aria-pressed={on} onClick={() => set('tp1OnlyPct')(x)} className="sim-press rounded-[var(--sim-r-ctl)] py-[3px] text-[length:var(--sim-fs-xs)] font-extrabold tabular-nums" style={{ backgroundColor: on ? 'var(--ta-accent)' : 'var(--ta-bg)', color: on ? '#fffcf2' : 'var(--ta-ink)' }}>{x}%</button>
                          })}
                        </div>
                        <input type="range" min="0" max="100" step="1" value={sim.tp1OnlyPct} onChange={(e) => set('tp1OnlyPct')(e.target.value)} className="mt-1.5 w-full" style={{ accentColor: 'var(--ta-accent)' }} aria-label="Percent of winning trades that took only the 1st TP" />
                        <div className="mt-1 text-[length:var(--sim-fs-2xs)] font-bold opacity-75">{res.wins ? `${res.wins - res.tp2Hits} of ${res.wins} wins stop at 1st TP, ${res.tp2Hits} run on to 2nd TP (1:${sim.tp2}).` : 'No wins in this view yet.'}</div>
                      </>
                    ) : (
                      <div className="mt-1 text-[length:var(--sim-fs-2xs)] font-bold opacity-75">Read from each entry's own RRR tag{res.wins ? `: ${res.wins - res.tp2Hits} of ${res.wins} wins stopped at 1st TP (${pct((1 - tp2Share) * 100)}).` : '.'}</div>
                    )}
                  </div>
                  <div className="mt-1.5 rounded-xl px-2 py-1 text-center text-[length:var(--sim-fs-xs)] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>Full win = {plain(sim.reduceOn ? risk * (sim.tp1 * (sim.tp1Share / 100) + sim.tp2 * (1 - sim.tp1Share / 100)) : risk * (sim.tp1 + sim.tp2), 2)} ({sim.reduceOn ? `1:${sim.tp1} then 1:${sim.tp2}` : `1:${sim.tp1} + 1:${sim.tp2}, full lot each`})</div>
                </>
              ) : (
                <p className="mt-1 text-[length:var(--sim-fs-xs)] leading-snug opacity-70">Off: the whole position closes at the 1st TP (1:{sim.tp1}), so nothing is left to run. 100% of wins take only the 1st TP.</p>
              )}
            </Card>

            <Card className="p-2.5" delay={75}>
              <Label>Win rate</Label>
              <div className="mt-1.5"><Segmented id="mode" value={sim.winMode} onChange={set('winMode')} options={[['entries', 'From my entries'], ['manual', 'What-if']]} /></div>
              {manual ? (
                <div className="mt-2.5">
                  <div className="flex items-baseline justify-between"><span className="text-[length:var(--sim-fs-xs)] font-bold opacity-70">Assumed win rate</span><span className="text-[length:var(--sim-fs-xl)] font-extrabold tabular-nums">{sim.manualWin.toFixed(0)}%</span></div>
                  <input type="range" min="0" max="100" step="1" value={raw.manualWin} onChange={(e) => set('manualWin')(e.target.value)} className="w-full" style={{ accentColor: 'var(--ta-accent)' }} aria-label="Assumed win rate" />
                  <div className="mt-1.5"><Field label="Number of trades" value={raw.manualTrades || ''} onChange={set('manualTrades')} hint={`blank = ${filtered.length} logged`} /></div>
                </div>
              ) : (
                <p className="mt-2 text-[length:var(--sim-fs-xs)] leading-snug opacity-75">Every logged entry is replayed with your account above: Target pays 1st TP / 2nd TP, SL loses {positions > 1 ? `both trades (${positions}R)` : '1R'}.</p>
              )}
            </Card>

            <Card className="p-2.5" delay={100}>
              <div className="flex items-center justify-between">
                <Label>Filters</Label>
                <button type="button" disabled={!activeFilterCount} onClick={() => setFilters({})} className="sim-press rounded-full px-2 py-0.5 text-[length:var(--sim-fs-2xs)] font-bold disabled:opacity-30" style={{ backgroundColor: 'var(--ta-bg)' }}>Clear{activeFilterCount ? ` (${activeFilterCount})` : ''}</button>
              </div>
              <div className="mt-1 text-[length:var(--sim-fs-xs)] font-semibold opacity-75">{filtered.length} of {prepared.trades.length} entries used</div>
              <div className="mt-2 flex flex-col gap-2.5">
                {cats.map((cat) => (
                  <div key={cat.fieldId}>
                    <div className="mb-1 text-[length:var(--sim-fs-xs)] font-extrabold opacity-80">{cat.label}</div>
                    <div className="flex flex-wrap gap-1">
                      {cat.options.map((o) => {
                        const on = (filters[cat.fieldId] || []).includes(o.key)
                        const n = board.find((b) => b.fieldId === cat.fieldId && b.key === o.key)?.count || 0
                        return (
                          <button key={o.key} type="button" aria-pressed={on} onClick={() => toggle(cat.fieldId, o.key)} className="sim-press rounded-full border px-2 py-0.5 text-[length:var(--sim-fs-xs)] font-bold tabular-nums" style={{ borderColor: o.color || LINE, backgroundColor: on ? o.color || 'var(--ta-accent)' : 'transparent', color: on ? '#fff' : 'var(--ta-ink)', opacity: n ? 1 : 0.45 }}>
                            {o.label} <span className="opacity-70">{n}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
                {cats.length === 0 && <p className="text-[length:var(--sim-fs-xs)] opacity-70">Add a Buy/Sell, Select or RRR column to filter by it.</p>}
              </div>
            </Card>
          </aside>

          {/* ---------- results ---------- */}
          <main className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Segmented id="tab" value={tab} onChange={setTab} options={TABS} />
              {activeFilterCount > 0 && <span className="text-[length:var(--sim-fs-xs)] font-bold opacity-75">{activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''} on</span>}
            </div>

            {!prepared.hasResult ? (
              <Card className="p-6 text-center text-[length:var(--sim-fs-sm)] font-semibold">This strategy has no SL / Target or Result column, so there is nothing to replay. Add one and log a few entries.</Card>
            ) : !hasTrades && !manual ? (
              <Card className="p-6 text-center text-[length:var(--sim-fs-sm)] font-semibold">No entries with a result in {label}{activeFilterCount ? ' for these filters' : ''}. Try “All months”, another month, or clear the filters.</Card>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
              <motion.div key={viewTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.26, ease: EASE } }} exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}>
                {viewTab === 'overview' && (
                  <div className="flex flex-col gap-2">
                    {/* hero */}
                    <Card beam className="flex flex-wrap items-center gap-x-6 gap-y-1.5 overflow-hidden px-3.5 py-2.5">
                      <HeroOrbs up={(manual ? proj.expected : res.net) >= 0} />
                      <div>
                        <Label>{manual ? `Expected result over ${proj.n} trades` : `${label} · net result`}</Label>
                        <div className="text-[length:var(--sim-fs-hero)] sim-heavy leading-none tabular-nums sm:text-[length:calc(var(--sim-fs-hero)*1.12)]" style={{ color: tone(manual ? proj.expected : res.net), letterSpacing: '-0.035em', textShadow: '0 0 30px color-mix(in srgb, currentColor 30%, transparent)' }}>
                          <Num value={manual ? proj.expected : res.net} format={(v) => money(v)} />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-x-7 gap-y-1">
                        <div><Label>Return</Label><div className="text-[length:var(--sim-fs-xl)] font-extrabold tabular-nums" style={{ color: tone(manual ? proj.expected : res.net) }}><Num value={sim.capital > 0 ? ((manual ? proj.expected : res.net) / sim.capital) * 100 : NaN} format={(v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`} /></div></div>
                        <div><Label>Balance</Label><div className="text-[length:var(--sim-fs-xl)] font-extrabold tabular-nums"><Num value={manual ? proj.expectedEnd : res.endBalance} format={(v) => plain(v)} /></div></div>
                        <div><Label>Started with</Label><div className="text-[length:var(--sim-fs-xl)] font-extrabold tabular-nums opacity-70">{plain(sim.capital)}</div></div>
                      </div>
                      {res.blown && !manual && <div className="rounded-full px-3 py-1 text-[length:var(--sim-fs-xs)] font-extrabold text-white" style={{ backgroundColor: '#b91c1c' }}>Account wiped out</div>}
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
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                        <Card className="flex items-center gap-2.5 px-2.5 py-1.5" delay={40}>
                          <div className="relative"><Ring value={res.winRate} /><div className="absolute inset-0 flex items-center justify-center text-[length:var(--sim-fs-sm)] font-extrabold tabular-nums">{pct(res.winRate)}</div></div>
                          <div><Label>Win rate</Label><div className="text-[length:var(--sim-fs-sm)] font-bold tabular-nums"><span style={{ color: GREEN }}>{res.wins}W</span> <span style={{ color: RED }}>{res.losses}L</span>{res.be ? ` ${res.be}BE` : ''}</div></div>
                        </Card>
                        <Kpi label="Trades" delay={70} sub={`${res.days.length} days traded`}><Num value={res.count} format={(v) => String(Math.round(v))} /></Kpi>
                        <Kpi label="1st TP · 2nd TP hits" delay={100} sub="wins that got there">{res.tp1Hits} · {res.tp2Hits}</Kpi>
                        <Kpi label="Profit factor" delay={130} color={res.profitFactor == null ? undefined : res.profitFactor >= 1 ? GREEN : RED} sub="gross win ÷ gross loss">{res.profitFactor == null ? '–' : res.profitFactor === Infinity ? '∞' : res.profitFactor.toFixed(2)}</Kpi>
                        <Kpi label="Max drawdown" delay={160} color={res.maxDD > 0 ? RED : undefined} sub={res.maxDD > 0 ? `${res.maxDDPct.toFixed(1)}% from peak` : 'none'}><Num value={res.maxDD} format={(v) => plain(v)} /></Kpi>
                        <Kpi label="Per trade" delay={190} color={tone(res.expectancy)} sub="expectancy"><Num value={res.expectancy} format={(v) => money(v, 2)} /></Kpi>
                        <Kpi label="Avg win" delay={220} color={GREEN}><Num value={res.avgWin} format={(v) => plain(v, 2)} /></Kpi>
                        <Kpi label="Avg loss" delay={250} color={RED}><Num value={res.avgLoss} format={(v) => plain(v, 2)} /></Kpi>
                        <Kpi label="Best day" delay={280} color={GREEN} sub={res.best?.date}>{res.best ? money(res.best.pnl) : '–'}</Kpi>
                        <Kpi label="Worst day" delay={310} color={RED} sub={res.worst?.date}>{res.worst ? money(res.worst.pnl) : '–'}</Kpi>
                        <Kpi label="Longest win streak" delay={340}>{res.streakW}</Kpi>
                        <Kpi label="Longest loss streak" delay={370}>{res.streakL}</Kpi>
                      </div>
                    )}

                    <Card className="p-2.5" delay={120}>
                      <div className="mb-1 flex items-baseline justify-between">
                        <Label>{manual ? 'Where the account could end up' : 'Account balance, trade by trade'}</Label>
                        {manual && <span className="text-[length:var(--sim-fs-2xs)] font-semibold opacity-70">line = typical · shaded = 10th to 90th percentile</span>}
                      </div>
                      <EquityChart curve={eqCurve} capital={dsim.capital} band={manual ? proj : null} trades={manual ? NO_TRADES : res.trades} />
                    </Card>

                    {!manual && res.days.length > 0 && (
                      <Card className="p-2.5 sim-cv-lg" delay={160} style={{ containIntrinsicSize: 'auto 430px' }}>
                        <Label>Profit and loss per day</Label>
                        <DailyBarsPro days={res.days} />
                      </Card>
                    )}

                    <p className="px-1 text-[length:var(--sim-fs-xs)] leading-snug opacity-70">
                      How it is worked out: risk per trade = lot × stop-loss pips × pip value. A Target entry pays its tagged RRR: {sim.tp2On && !sim.reduceOn ? <>Reduce quantity is off, so the lot is never reduced and every TP pays on the full lot: reached 2nd TP → 1:{sim.tp1} + 1:{sim.tp2} added together; reached only 1st TP → 1:{sim.tp1}; untagged → 1st TP.</> : <>reached 2nd TP → {sim.tp1Share}% at 1:{sim.tp1} and the rest at 1:{sim.tp2}; reached only 1st TP → {sim.tp1Share}% at 1:{sim.tp1}, the rest at break-even; untagged → 1st TP only.</>} {positions > 1 ? 'A stop loss hits both full-lot trades, so an SL entry loses 2R (both trades).' : 'SL entries lose 1R.'} This is a replay of your log, not a promise of future results.
                    </p>
                  </div>
                )}

                {viewTab === 'rrr' && (
                  <div className="flex flex-col gap-2">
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
                          <Card className="p-2.5">
                            <Label>Profit if the whole position closed at 1:X</Label>
                            <LadderBars ladder={ladder} best={best} maxAbs={maxAbs} onPick={(x) => setRaw((v) => ({ ...v, tp1: x }))} />
                          </Card>
                          <Card className="overflow-hidden p-1.5" delay={60}>
                            <div className="grid grid-cols-[52px_minmax(0,1fr)_74px_70px_52px_60px] items-center gap-x-2 px-2 py-1 text-[length:var(--sim-fs-2xs)] font-extrabold uppercase opacity-65">
                              <span>RRR</span><span>Win rate</span><span className="text-right">Profit</span><span className="text-right">Return</span><span className="text-right">PF</span><span />
                            </div>
                            {ladder.map((r) => (
                              <div key={r.rr} className="grid grid-cols-[52px_minmax(0,1fr)_74px_70px_52px_60px] items-center gap-x-2 rounded-lg px-2 py-1 text-[length:var(--sim-fs-sm)] hover:bg-black/5" style={best && r.rr === best.rr ? { backgroundColor: 'color-mix(in srgb, #16a34a 12%, transparent)' } : undefined}>
                                <span className="font-extrabold tabular-nums">1:{r.rr}</span>
                                <span className="flex flex-col gap-0.5"><span className="font-extrabold tabular-nums" style={{ color: rateTone(r.winRate) }}>{pct(r.winRate)} <span className="text-[length:var(--sim-fs-2xs)] font-semibold opacity-60">{r.wins}W {r.losses}L</span></span><WinBar rate={r.winRate} /></span>
                                <span className="text-right font-extrabold tabular-nums" style={{ color: tone(r.net) }}>{money(r.net)}</span>
                                <span className="text-right font-semibold tabular-nums" style={{ color: tone(r.net) }}>{r.returnPct == null ? '–' : `${r.returnPct >= 0 ? '+' : '−'}${Math.abs(r.returnPct).toFixed(1)}%`}</span>
                                <span className="text-right tabular-nums">{r.pf == null ? '–' : r.pf === Infinity ? '∞' : r.pf.toFixed(1)}</span>
                                <button type="button" onClick={() => { setRaw((v) => ({ ...v, tp1: r.rr })); setTab('overview') }} className="sim-press rounded-full px-1.5 py-0.5 text-[length:var(--sim-fs-2xs)] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>Use</button>
                              </div>
                            ))}
                          </Card>
                          <p className="px-1 text-[length:var(--sim-fs-xs)] leading-snug opacity-70">Each row re-runs your {filtered.length} entries as if the target had been 1:X and the whole lot closed there. A win that only went as far as a lower tagged RRR closes at that lower RRR; a win with no RRR tag is assumed to have reached it. Losses stay −1R. “Use” sets the 1st TP.</p>
                        </>
                      )
                    })()}
                  </div>
                )}

                {viewTab === 'filters' && (
                  <div className="flex flex-col gap-2">
                    <div className="grid gap-2 sm:grid-cols-3">
                      {[
                        ['Highest win rate', bestRate, (r) => pct(r.winRate), GREEN],
                        ['Most profit', bestNet, (r) => money(r.net), GREEN],
                        ['Biggest loss', worstNet && worstNet.net < 0 ? worstNet : null, (r) => money(r.net), RED],
                      ].map(([title, r, val, c], i) => (
                        <Card key={title} className="px-2.5 py-1.5" delay={i * 50}>
                          <Label>{title}</Label>
                          {r ? (
                            <>
                              <div className="mt-0.5 flex items-baseline gap-2"><span className="text-[length:var(--sim-fs-xl)] font-extrabold tabular-nums" style={{ color: c }}>{val(r)}</span><span className="truncate text-[length:var(--sim-fs-sm)] font-bold">{r.label}</span></div>
                              <div className="text-[length:var(--sim-fs-xs)] font-semibold opacity-70">{r.field} · {r.count} trades</div>
                            </>
                          ) : <div className="mt-1 text-[length:var(--sim-fs-sm)] opacity-60">–</div>}
                        </Card>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Segmented id="sort" value={sortBy} onChange={setSortBy} options={[['winRate', 'Win rate'], ['net', 'Profit'], ['count', 'Trades']]} />
                      <label className="flex items-center gap-1.5 text-[length:var(--sim-fs-xs)] font-bold">
                        At least
                        <input type="number" min="1" max="50" value={minTrades} onChange={(e) => setMinTrades(Math.max(1, Number(e.target.value) || 1))} className="sim-input w-12 px-1.5 py-0.5 text-center text-[length:var(--sim-fs-sm)] font-bold" aria-label="Minimum trades" />
                        trades
                      </label>
                      <span className="text-[length:var(--sim-fs-xs)] opacity-65">Each row is “if I had only taken this”, with your account settings.</span>
                    </div>

                    <Card className="overflow-hidden p-1.5" delay={60}>
                      <div className="grid grid-cols-[22px_minmax(0,1.4fr)_44px_minmax(60px,1fr)_64px_46px_48px] items-center gap-x-2 px-2 py-1 text-[length:var(--sim-fs-2xs)] font-extrabold uppercase opacity-65 max-sm:grid-cols-[22px_minmax(0,1fr)_44px_56px_62px_0px_0px]">
                        <span>#</span><span>Option</span><span className="text-right">Trades</span><span>Win rate</span><span className="text-right">Profit</span><span className="text-right max-sm:hidden">PF</span><span />
                      </div>
                      {ranked.length === 0 && <div className="px-3 py-4 text-center text-[length:var(--sim-fs-sm)] opacity-70">Nothing has {minTrades}+ trades. Lower the minimum.</div>}
                      {ranked.map((r, i) => (
                        <div key={`${r.fieldId}:${r.key}`} style={{ animationDelay: `${Math.min(i, 12) * 22}ms` }} className="sim-row grid grid-cols-[22px_minmax(0,1.4fr)_44px_minmax(60px,1fr)_64px_46px_48px] items-center gap-x-2 rounded-lg px-2 py-1 text-[length:var(--sim-fs-sm)] hover:bg-black/5 max-sm:grid-cols-[22px_minmax(0,1fr)_44px_56px_62px_0px_0px]">
                          <span className="text-[length:var(--sim-fs-xs)] font-extrabold opacity-60">{i === 0 && sortBy === 'winRate' ? <Trophy size={12} style={{ color: '#ca8a04' }} /> : i + 1}</span>
                          <span className="flex min-w-0 items-center gap-1.5"><span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: r.color || 'var(--ta-accent)' }} /><span className="truncate font-bold">{r.label}</span><span className="hidden truncate text-[length:var(--sim-fs-2xs)] opacity-55 md:inline">{r.field}</span></span>
                          <span className="text-right font-semibold tabular-nums">{r.count}</span>
                          <span className="flex flex-col gap-0.5"><span className="font-extrabold tabular-nums" style={{ color: rateTone(r.winRate) }}>{pct(r.winRate)} <span className="text-[length:var(--sim-fs-2xs)] font-semibold opacity-60">{r.wins}/{r.wins + r.losses}</span></span><WinBar rate={r.winRate} /></span>
                          <span className="text-right font-extrabold tabular-nums" style={{ color: tone(r.net) }}>{money(r.net)}</span>
                          <span className="text-right tabular-nums max-sm:hidden">{r.pf == null ? '–' : r.pf === Infinity ? '∞' : r.pf.toFixed(1)}</span>
                          <button type="button" onClick={() => only([r])} className="sim-press rounded-full px-1.5 py-0.5 text-[length:var(--sim-fs-2xs)] font-bold max-sm:hidden" style={{ backgroundColor: 'var(--ta-bg)' }}>Use</button>
                        </div>
                      ))}
                    </Card>

                    <Card className="p-1.5" delay={100}>
                      <div className="px-2 pb-1 pt-1.5"><Label>Best combinations (two filters together)</Label></div>
                      {rankedCombos.length === 0 && <div className="px-3 py-4 text-center text-[length:var(--sim-fs-sm)] opacity-70">No two-filter combination has {minTrades}+ trades.</div>}
                      {rankedCombos.map((c, i) => (
                        <div key={c.key} style={{ animationDelay: `${i * 35}ms` }} className="sim-row flex items-center gap-2 rounded-lg px-2 py-1 text-[length:var(--sim-fs-sm)] hover:bg-black/5">
                          <span className="w-5 text-[length:var(--sim-fs-xs)] font-extrabold opacity-60">{i + 1}</span>
                          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                            {c.parts.map((p, k) => (
                              <span key={p.fieldId} className="flex items-center gap-1">{k > 0 && <span className="opacity-50">+</span>}<span className="rounded-full border px-1.5 py-[1px] text-[length:var(--sim-fs-xs)] font-bold" style={{ borderColor: p.color || LINE }}>{p.label}</span></span>
                            ))}
                          </span>
                          <span className="font-extrabold tabular-nums" style={{ color: rateTone(c.winRate) }}>{pct(c.winRate)}</span>
                          <span className="w-9 text-right tabular-nums opacity-70">{c.wins}/{c.wins + c.losses}</span>
                          <span className="w-16 text-right font-extrabold tabular-nums" style={{ color: tone(c.net) }}>{money(c.net)}</span>
                          <button type="button" onClick={() => only(c.parts)} className="sim-press rounded-full px-1.5 py-0.5 text-[length:var(--sim-fs-2xs)] font-bold" style={{ backgroundColor: 'var(--ta-bg)' }}>Use</button>
                        </div>
                      ))}
                    </Card>
                  </div>
                )}

                {viewTab === 'trades' && (
                  <Card className="overflow-hidden p-1.5">
                    <div className="grid grid-cols-[84px_46px_48px_52px_1fr_72px_82px] items-center gap-x-2 px-2 py-1 text-[length:var(--sim-fs-2xs)] font-extrabold uppercase opacity-65">
                      <span>Date</span><span>Side</span><span>Result</span><span>Paid</span><span /><span className="text-right">P/L</span><span className="text-right">Balance</span>
                    </div>
                    {res.trades.map((t, i) => (
                      <div key={t.rk} style={{ animationDelay: `${Math.min(i, 24) * 18}ms` }} className={`${i < 24 ? 'sim-row' : 'sim-cv'} grid grid-cols-[84px_46px_48px_52px_1fr_72px_82px] items-center gap-x-2 rounded-lg px-2 py-1 text-[length:var(--sim-fs-sm)] tabular-nums hover:bg-black/5`}>
                        <span className="font-semibold">{t.date}</span>
                        <span className="font-bold">{sideOf(t, prepared.f)}</span>
                        <span className="font-extrabold" style={{ color: t.result === 'win' ? GREEN : t.result === 'loss' ? RED : 'inherit' }}>{t.result === 'win' ? 'Win' : t.result === 'loss' ? 'Loss' : 'BE'}</span>
                        <span className="font-semibold opacity-75">{t.r > 0 ? `${t.r.toFixed(1)}R` : t.r < 0 ? `−${Math.abs(t.r)}R` : '0R'}</span>
                        <span className="text-[length:var(--sim-fs-2xs)] opacity-60">{t.tp === 2 ? '1st TP + 2nd TP' : t.tp === 1 ? '1st TP' : ''}{i === 0 ? '' : ''}</span>
                        <span className="text-right font-extrabold" style={{ color: tone(t.pnl) }}>{money(t.pnl, 2)}</span>
                        <span className="text-right font-semibold">{plain(t.equity, 2)}</span>
                      </div>
                    ))}
                  </Card>
                )}

                {viewTab === '3d' && (
                  <Suspense fallback={<Card className="p-8 text-center text-[length:var(--sim-fs-sm)] font-semibold">Loading 3D view…</Card>}>
                    <SimulationScene3D trades={res.trades} money={(n) => money(n, 2)} />
                  </Suspense>
                )}
              </motion.div>
              </AnimatePresence>
            )}
          </main>
        </div>
      </div>
    </motion.div>
    </MotionConfig>
  )
}

const sideOf = (t, f) => {
  if (!f.bs) return ''
  const v = t.row[f.bs.fieldId]
  return v === 'buy' ? 'Buy' : v === 'sell' ? 'Sell' : ''
}
