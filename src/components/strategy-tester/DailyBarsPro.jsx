import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, animate as fmAnimate, motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion'
import { animate as anime, createTimeline, stagger } from 'animejs'
import { scaleBand, scaleLinear } from 'd3-scale'
import { max as d3max, min as d3min, sum as d3sum } from 'd3-array'
import { area as d3area, curveMonotoneX, line as d3line } from 'd3-shape'
import { Maximize2, Pin, ZoomIn, ZoomOut } from 'lucide-react'
import { LITE } from '../../lib/perfMode'

// Profit and loss per day — animated, interactive.
//   d3-scale / d3-shape / d3-array : geometry (band + linear scales, monotone line + area)
//   framer-motion                  : data-driven motion (bars spring to new values, crosshair, tooltip, mode pill)
//   anime.js                       : choreographed timelines (grid draw, axis labels, cumulative line, sheen, number tickers)
// Desktop keeps every effect; phones / touch ("LITE") skip glow, sheen, pulses and the line tween.

const EASE = [0.16, 1, 0.3, 1]
const SPR_IN = { type: 'spring', stiffness: 250, damping: 21, mass: 0.8 }
const SPR_UP = { type: 'spring', stiffness: 520, damping: 40 }
const SPR_TIP = { type: 'spring', stiffness: 640, damping: 42, mass: 0.6 }
const NOW = { duration: 0 }
const TIP_W = 176

// ---------- design tokens: primitive -> semantic -> component ----------
const CSS = `
.dbx {
  /* primitive */
  --dbx-g-400: #4ade80; --dbx-g-500: #22c55e; --dbx-g-700: #15803d;
  --dbx-r-400: #f87171; --dbx-r-500: #ef4444; --dbx-r-700: #b91c1c;
  --dbx-ease: cubic-bezier(.16, 1, .3, 1); --dbx-fast: .16s; --dbx-mid: .28s;
  /* semantic */
  --dbx-pos: var(--sim-pos, var(--dbx-g-700)); --dbx-neg: var(--sim-neg, var(--dbx-r-700));
  --dbx-line: color-mix(in srgb, var(--ta-slate, #2b2925) 16%, transparent);
  --dbx-zero: color-mix(in srgb, var(--ta-slate, #2b2925) 42%, transparent);
  --dbx-mute: color-mix(in srgb, var(--ta-ink, #252422) 62%, transparent);
  /* component */
  --dbx-chip-bg: color-mix(in srgb, var(--ta-bg, #ccc5b9) 62%, transparent);
  --dbx-tip-bg: color-mix(in srgb, var(--ta-surface, #fffcf2) 94%, transparent);
  --dbx-brush: color-mix(in srgb, var(--ta-accent, #eb5e28) 22%, transparent);
  position: relative; display: flex; flex-direction: column; gap: 8px; min-width: 0;
}
.dbx-chip { position: relative; overflow: hidden; color: var(--ta-ink, #252422); border-radius: 11px; padding: 6px 9px; background: var(--dbx-chip-bg); text-align: left; cursor: pointer;
  transition: box-shadow var(--dbx-fast) ease, transform var(--dbx-fast) var(--dbx-ease); }
.dbx-chip:focus-visible, .dbx-btn:focus-visible, .dbx-plot:focus-visible { outline: 2px solid var(--ta-accent, #eb5e28); outline-offset: 2px }
.dbx-btn { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 9px; background: var(--dbx-chip-bg); color: var(--ta-ink, #252422);
  transition: transform var(--dbx-fast) cubic-bezier(.34, 1.56, .64, 1), opacity var(--dbx-fast) ease, background-color var(--dbx-fast) ease }
.dbx-btn:hover:not(:disabled) { transform: translateY(-1px); background: var(--dbx-brush) }
.dbx-btn:active:not(:disabled) { transform: scale(.92) }
.dbx-btn:disabled { opacity: .35; cursor: default }
.dbx-plot { position: relative; touch-action: pan-y; user-select: none; -webkit-user-select: none; border-radius: 10px; cursor: crosshair; -webkit-tap-highlight-color: transparent }
.dbx-plot svg { display: block; overflow: visible }
.dbx-plot text { font-family: inherit; fill: currentColor }
.dbx-grid, .dbx-line { stroke-dasharray: 1; stroke-dashoffset: 0 }
.dbx-end { transform-box: fill-box; transform-origin: center }
.dbx-ping { transform-box: fill-box; transform-origin: center; animation: dbx-ping 2.2s ease-out 1.4s infinite; pointer-events: none }
@keyframes dbx-ping { 0% { transform: scale(.4); opacity: .7 } 70%, 100% { transform: scale(2.2); opacity: 0 } }
.dbx-tip { position: absolute; left: 0; top: 0; width: ${TIP_W}px; pointer-events: none; z-index: 5; border-radius: 12px; padding: 8px 10px; background: var(--dbx-tip-bg); border: 1px solid color-mix(in srgb, var(--ta-slate, #2b2925) 14%, transparent);
  box-shadow: 0 12px 28px -14px rgba(20, 30, 50, .55), inset 0 1px 0 rgba(255, 255, 255, .7); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px) }
.dbx-mini { position: relative; height: 30px; border-radius: 9px; background: var(--dbx-chip-bg); overflow: hidden; touch-action: none; cursor: pointer }
.dbx-mini svg { position: absolute; inset: 0; width: 100%; height: 100% }
.dbx-brush { position: absolute; top: 0; bottom: 0; border-radius: 8px; background: var(--dbx-brush); border: 1.5px solid var(--ta-accent, #eb5e28); cursor: grab;
  transition: left var(--dbx-mid) var(--dbx-ease), width var(--dbx-mid) var(--dbx-ease) }
.dbx-brush[data-drag='1'] { transition: none; cursor: grabbing }
.dbx-brush i { position: absolute; top: 0; bottom: 0; width: 9px; cursor: ew-resize }
.dbx-brush i::after { content: ''; position: absolute; left: 3px; right: 3px; top: 30%; bottom: 30%; border-radius: 2px; background: var(--ta-accent, #eb5e28); opacity: .9 }
.dbx-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap }
@media (hover: none), (max-width: 1024px) {
  .dbx-btn { width: 32px; height: 32px }
  .dbx-chip { padding: 6px 8px }
  .dbx-ping { display: none }
  .dbx-mini { height: 34px }
}
@media (prefers-reduced-motion: reduce) { .dbx *, .dbx *::before, .dbx *::after { animation: none !important; transition-duration: 0s !important } }
`

// ---------- helpers ----------
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const group = (n, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const usd = (n, signed = true) => (Number.isFinite(n) ? `${n < 0 ? '−' : signed && n > 0 ? '+' : ''}$${group(Math.abs(n))}` : '–')
const compact = (n) => {
  const a = Math.abs(n)
  const s = a >= 1e6 ? `${+(a / 1e6).toFixed(1)}M` : a >= 1e4 ? `${Math.round(a / 1e3)}k` : a >= 1e3 ? `${+(a / 1e3).toFixed(1)}k` : `${Math.round(a)}`
  return `${n < 0 ? '−' : ''}$${s}`
}
const asDate = (s) => new Date(`${s}T00:00:00`)
const longDay = (s) => asDate(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const shortDay = (s) => asDate(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// A number that counts up on mount and glides to every new value (anime.js).
function Tick({ value, fmt, calm }) {
  const ref = useRef(null)
  const box = useRef({ v: 0 })
  const f = useRef(fmt)
  useEffect(() => { f.current = fmt })
  useEffect(() => {
    if (!Number.isFinite(value)) return undefined
    if (calm) {
      box.current.v = value
      if (ref.current) ref.current.textContent = f.current(value)
      return undefined
    }
    const a = anime(box.current, { v: value, duration: 750, ease: 'outExpo', onUpdate: () => { if (ref.current) ref.current.textContent = f.current(box.current.v) } })
    return () => a.pause()
  }, [value, calm])
  const [first] = useState(() => fmt(calm ? value : 0))
  return <span ref={ref}>{first}</span>
}

// Cumulative values glide between two datasets of the same length (so dragging a slider morphs the line).
function useTweened(values, on) {
  const [shown, setShown] = useState(values)
  const cur = useRef(values)
  useEffect(() => {
    if (!on || cur.current.length !== values.length) {
      cur.current = values
      setShown(values)
      return undefined
    }
    const from = cur.current
    const c = fmAnimate(0, 1, {
      duration: 0.38,
      ease: EASE,
      onUpdate: (t) => {
        const next = values.map((v, i) => from[i] + (v - from[i]) * t)
        cur.current = next
        setShown(next)
      },
    })
    return () => c.stop()
  }, [values, on])
  return shown
}

// ---------- overview strip (JKQtPlotter-style zoom navigator) ----------
const Mini = memo(function Mini({ days, a, b, onWin }) {
  const ref = useRef(null)
  const drag = useRef(null)
  const [dragging, setDragging] = useState(false)
  const n = days.length
  const m = Math.max(1, d3max(days, (d) => Math.abs(d.pnl)))
  const down = (e, kind) => {
    e.stopPropagation()
    const r = ref.current.getBoundingClientRect()
    drag.current = { kind, x: e.clientX, a, b, w: r.width }
    setDragging(true)
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const move = (e) => {
    const d = drag.current
    if (!d) return
    const dx = Math.round(((e.clientX - d.x) / d.w) * n)
    if (d.kind === 'move') { const s = d.b - d.a; const na = clamp(d.a + dx, 0, n - s); onWin(na, na + s) }
    else if (d.kind === 'l') onWin(clamp(d.a + dx, 0, d.b - 5), d.b)
    else onWin(d.a, clamp(d.b + dx, d.a + 5, n))
  }
  const up = () => { drag.current = null; setDragging(false) }
  const track = (e) => {
    const r = ref.current.getBoundingClientRect()
    const c = ((e.clientX - r.left) / r.width) * n
    const s = b - a
    const na = clamp(Math.round(c - s / 2), 0, n - s)
    onWin(na, na + s)
  }
  return (
    <div ref={ref} className="dbx-mini" onPointerDown={track} aria-hidden>
      <svg viewBox={`0 0 ${n} 24`} preserveAspectRatio="none">
        {days.map((d, i) => {
          const h = Math.max(0.5, (Math.abs(d.pnl) / m) * 10.5)
          return <rect key={d.date} x={i + 0.16} width={0.68} y={d.pnl >= 0 ? 12 - h : 12} height={h} fill={d.pnl >= 0 ? 'var(--dbx-g-500)' : 'var(--dbx-r-500)'} opacity="0.8" />
        })}
      </svg>
      <div className="dbx-brush" data-drag={dragging ? 1 : 0} style={{ left: `${(a / n) * 100}%`, width: `${((b - a) / n) * 100}%` }}
        onPointerDown={(e) => down(e, 'move')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <i style={{ left: 0 }} onPointerDown={(e) => down(e, 'l')} />
        <i style={{ right: 0 }} onPointerDown={(e) => down(e, 'r')} />
      </div>
    </div>
  )
})

// ---------- the chart ----------
function DailyBarsPro({ days }) {
  const calm = useReducedMotion()
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const n = days.length
  const wrap = useRef(null)
  const plot = useRef(null)
  const [known, setKnown] = useState(() => new Set())
  const [W, setW] = useState(720)
  const [mode, setMode] = useState('bars') // bars | cum | both
  const [win, setWin] = useState(null)
  const [hover, setHover] = useState(null)
  const [pinned, setPinned] = useState(null)

  // width follows the container, so labels are never stretched like a scaled viewBox
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return undefined
    let raf = 0
    const read = () => { raf = 0; const w = Math.round(el.getBoundingClientRect().width); if (w > 0) setW((p) => (p === w ? p : w)) }
    read()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(read) })
    ro.observe(el)
    return () => { ro.disconnect(); if (raf) cancelAnimationFrame(raf) }
  }, [])

  const H = W < 520 ? 178 : 214
  const w0 = win && win.len === n ? win : null
  const a0 = w0 ? w0.a : 0
  const b0 = w0 ? w0.b : n
  const vis = useMemo(() => days.slice(a0, b0), [days, a0, b0])
  const both = mode === 'both'
  const showBars = mode !== 'cum'
  const showCum = mode !== 'bars'

  // ----- geometry (d3) -----
  const g = useMemo(() => {
    const L = 52
    const R = both ? 54 : 12
    const T = 14
    const Bm = 26
    const x = scaleBand().domain(vis.map((d) => d.date)).range([L, Math.max(L + 10, W - R)]).paddingInner(0.3).paddingOuter(0.14)
    const m = (d3max(vis, (d) => Math.abs(d.pnl)) || 1) * 1.12
    const yBar = scaleLinear().domain([-m, m]).range([H - Bm, T])
    const cum = vis.map((d) => d.cum ?? 0)
    const lo = Math.min(0, d3min(cum) ?? 0)
    const hi = Math.max(0, d3max(cum) ?? 0)
    const yCum = scaleLinear().domain(lo === hi ? [lo - 1, hi + 1] : [lo, hi]).nice().range([H - Bm, T])
    const yL = mode === 'cum' ? yCum : yBar
    return { L, R, T, Bm, x, yBar, yCum, yL, zero: yL(0), cum }
  }, [vis, W, H, mode, both])

  const cumShown = useTweened(g.cum, !LITE && !calm)
  const pathLine = useMemo(() => {
    const pts = vis.map((d, i) => [g.x(d.date) + g.x.bandwidth() / 2, g.yCum(cumShown[i] ?? d.cum ?? 0)])
    const lg = d3line().curve(curveMonotoneX)
    const ar = d3area().curve(curveMonotoneX).y0(g.yCum(0))
    return { line: lg(pts) || '', area: ar(pts.map(([px, py]) => [px, py])) || '', last: pts[pts.length - 1] }
  }, [vis, g, cumShown])

  // ----- stats (whole range, not just the window) -----
  const stats = useMemo(() => {
    let best = days[0]
    let worst = days[0]
    let streak = 0
    let bestStreak = 0
    for (const d of days) {
      if (d.pnl > best.pnl) best = d
      if (d.pnl < worst.pnl) worst = d
      streak = d.pnl > 0 ? streak + 1 : 0
      bestStreak = Math.max(bestStreak, streak)
    }
    const green = days.filter((d) => d.pnl > 0).length
    return { best, worst, green, bestStreak, avg: d3sum(days, (d) => d.pnl) / Math.max(1, days.length) }
  }, [days])

  // ----- selection -----
  const sel = pinned ?? hover
  const selIdx = sel == null ? -1 : vis.findIndex((d) => d.date === sel)
  const selDay = selIdx >= 0 ? vis[selIdx] : null
  const cxRaw = useMotionValue(0)
  const cx = useSpring(cxRaw, { stiffness: 720, damping: 48, mass: 0.6 })
  const hadSel = useRef(false)
  const selX = selDay ? g.x(selDay.date) + g.x.bandwidth() / 2 : 0
  useEffect(() => {
    if (!selDay) { hadSel.current = false; return }
    if (!hadSel.current || calm) { if (cx.jump) cx.jump(selX); else cx.set(selX); cxRaw.set(selX) } else cxRaw.set(selX)
    hadSel.current = true
  }, [selDay, selX]) // eslint-disable-line

  const idxAt = useCallback((clientX) => {
    const el = plot.current
    if (!el || !vis.length) return -1
    const r = el.getBoundingClientRect()
    const px = clientX - r.left
    const step = g.x.step()
    return clamp(Math.floor((px - g.x(vis[0].date) + (step - g.x.bandwidth()) / 2) / step), 0, vis.length - 1)
  }, [g, vis])

  const reveal = useCallback((abs) => {
    if (abs >= a0 && abs < b0) return
    const s = b0 - a0
    const na = clamp(abs < a0 ? abs : abs - s + 1, 0, n - s)
    setWin({ a: na, b: na + s, len: n })
  }, [a0, b0, n])
  const jump = useCallback((date) => {
    const abs = days.findIndex((d) => d.date === date)
    if (abs < 0) return
    reveal(abs)
    setPinned(date)
  }, [days, reveal])

  const onMove = (e) => {
    const i = idxAt(e.clientX)
    if (i >= 0) { const d = vis[i].date; setHover((p) => (p === d ? p : d)) }
  }
  const onLeave = (e) => { if (e.pointerType === 'mouse') setHover(null) }
  const onClick = (e) => {
    const i = idxAt(e.clientX)
    if (i < 0) return
    const d = vis[i].date
    if (pinned === d) { setPinned(null); setHover(null) } else setPinned(d)
  }
  const onKey = (e) => {
    const cur = sel == null ? -1 : days.findIndex((d) => d.date === sel)
    let to = null
    if (e.key === 'ArrowRight') to = cur < 0 ? a0 : Math.min(n - 1, cur + 1)
    else if (e.key === 'ArrowLeft') to = cur < 0 ? b0 - 1 : Math.max(0, cur - 1)
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = n - 1
    else if (e.key === 'Escape') { setPinned(null); setHover(null); return }
    else if (e.key === '+' || e.key === '=') { zoomRef.current('in'); return }
    else if (e.key === '-') { zoomRef.current('out'); return }
    else return
    e.preventDefault()
    jump(days[to].date)
  }

  // ----- zoom / pan -----
  const canZoom = n > 10
  const zoom = (dir, focus) => {
    const size = b0 - a0
    const next = dir === 'in' ? Math.max(Math.min(7, n), Math.round(size / 1.5)) : Math.min(n, Math.round(size * 1.5))
    if (next === size) return
    const rel = focus != null ? focus : selIdx >= 0 ? selIdx : size / 2
    const c = a0 + rel
    const na = clamp(Math.round(c - next * (rel / size)), 0, n - next)
    setWin(next >= n ? null : { a: na, b: na + next, len: n })
  }
  const zoomRef = useRef(zoom)
  useEffect(() => { zoomRef.current = zoom })
  useEffect(() => {
    const el = plot.current
    if (!el) return undefined
    const h = (e) => {
      if (!(e.ctrlKey || e.metaKey) || n <= 10) return
      e.preventDefault()
      zoomRef.current(e.deltaY < 0 ? 'in' : 'out', Math.max(0, idxAt(e.clientX)))
    }
    el.addEventListener('wheel', h, { passive: false })
    return () => el.removeEventListener('wheel', h)
  }, [n, idxAt])
  const setRange = useCallback((a, b) => setWin(a <= 0 && b >= n ? null : { a, b, len: n }), [n])

  // ----- anime.js choreography -----
  useLayoutEffect(() => {
    const root = wrap.current
    if (!root || calm) return undefined
    const tl = createTimeline({ defaults: { ease: 'outExpo' } })
    tl.add(root.querySelectorAll('.dbx-grid'), { strokeDashoffset: [1, 0], duration: 850, delay: stagger(70) }, 0)
      .add(root.querySelectorAll('.dbx-tick'), { opacity: [0, 1], translateX: [-7, 0], duration: 650, delay: stagger(36) }, 140)
    if (!LITE) tl.add(root.querySelector('.dbx-sheen'), { translateX: [-120, W], opacity: [0, 0.9, 0], duration: 1100, ease: 'inOutQuad' }, 350)
    return () => tl.revert()
  }, []) // eslint-disable-line

  useLayoutEffect(() => {
    const root = wrap.current
    if (!root || calm || mode === 'bars') return undefined
    const tl = createTimeline({ defaults: { ease: 'outExpo' } })
    tl.add(root.querySelector('.dbx-line'), { strokeDashoffset: [1, 0], duration: 1150 }, 0)
      .add(root.querySelector('.dbx-area'), { opacity: [0, 1], duration: 750 }, 260)
      .add(root.querySelector('.dbx-end'), { scale: [0, 1], opacity: [0, 1], duration: 520, ease: 'outBack' }, 820)
    if (!LITE) tl.add(root.querySelector('.dbx-sheen'), { translateX: [-120, W], opacity: [0, 0.9, 0], duration: 950, ease: 'inOutQuad' }, 120)
    return () => tl.revert()
  }, [mode]) // eslint-disable-line

  useEffect(() => { setKnown(new Set(vis.map((d) => d.date))) }, [vis])

  if (!n) return null

  const { L, R, T, Bm, x, yBar, yCum, yL, zero } = g
  const bw = x.bandwidth()
  const mid = (vis.length - 1) / 2
  const yTicks = yL.ticks(4)
  const rTicks = both ? yCum.ticks(4) : []
  const labelEvery = Math.max(1, Math.ceil(vis.length / Math.max(1, Math.floor((W - L - R) / (vis.length > 31 ? 46 : 22)))))
  const lastCum = cumShown[cumShown.length - 1] ?? 0
  const upTone = lastCum >= 0
  const tipRight = selDay && selX + TIP_W + 16 > W
  const tipX = selDay ? clamp(tipRight ? selX - TIP_W - 12 : selX + 12, 4, Math.max(4, W - TIP_W - 4)) : 0
  const tr = (d) => (calm ? NOW : d)
  const sr = selDay ? `${longDay(selDay.date)}: ${usd(selDay.pnl)}, ${selDay.trades} trade${selDay.trades === 1 ? '' : 's'}, running total ${usd(selDay.cum ?? 0)}` : ''

  const chips = [
    { k: 'best', label: 'Best day', value: stats.best.pnl, fmt: (v) => usd(v), sub: shortDay(stats.best.date), tone: 'var(--dbx-pos)', on: () => jump(stats.best.date) },
    { k: 'worst', label: 'Worst day', value: stats.worst.pnl, fmt: (v) => usd(v), sub: shortDay(stats.worst.date), tone: 'var(--dbx-neg)', on: () => jump(stats.worst.date) },
    { k: 'green', label: 'Green days', value: stats.green, fmt: (v) => `${Math.round(v)}/${n}`, sub: `${Math.round((stats.green / n) * 100)}% · streak ${stats.bestStreak}`, tone: stats.green * 2 >= n ? 'var(--dbx-pos)' : 'var(--dbx-neg)' },
    { k: 'avg', label: 'Average / day', value: stats.avg, fmt: (v) => usd(v), sub: `${n} day${n === 1 ? '' : 's'}`, tone: stats.avg >= 0 ? 'var(--dbx-pos)' : 'var(--dbx-neg)' },
  ]

  return (
    <div ref={wrap} className="dbx">
      <style>{CSS}</style>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {chips.map((c, i) => {
          const Tag = c.on ? motion.button : motion.div
          return (
            <Tag key={c.k} className="dbx-chip" {...(c.on ? { type: 'button', onClick: c.on, 'aria-label': `${c.label}: ${c.sub}. Show this day` } : {})}
              initial={calm ? false : { opacity: 0, y: 8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={tr({ ...SPR_UP, delay: 0.05 + i * 0.06 })}
              whileHover={calm || LITE ? undefined : { y: -2 }} whileTap={calm || !c.on ? undefined : { scale: 0.97 }} style={c.on ? undefined : { cursor: 'default' }}>
              <span className="block text-[length:var(--sim-fs-2xs,9.5px)] font-extrabold uppercase tracking-[0.05em]" style={{ opacity: 0.7 }}>{c.label}</span>
              <span className="block text-[length:var(--sim-fs-md,12.5px)] font-extrabold tabular-nums leading-tight" style={{ color: c.tone, letterSpacing: '-0.01em' }}><Tick value={c.value} fmt={c.fmt} calm={calm} /></span>
              <span className="block truncate text-[length:var(--sim-fs-2xs,9.5px)] font-semibold" style={{ opacity: 0.65 }}>{c.sub}</span>
              <span aria-hidden className="absolute bottom-0 left-0 h-[2px] w-full" style={{ background: `linear-gradient(90deg, ${c.tone}, transparent)`, opacity: 0.55 }} />
            </Tag>
          )
        })}
      </div>

      <div className="flex items-center justify-between gap-2">
        <LayoutGroup id={`dbxseg${uid}`}>
          <div className="flex rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }} role="tablist" aria-label="Chart view">
            {[['bars', 'Daily'], ['cum', 'Running total'], ['both', 'Both']].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className="sim-press relative whitespace-nowrap rounded-full px-2.5 py-[3px] text-[length:var(--sim-fs-xs,10.5px)] font-bold" style={{ color: mode === k ? '#fffcf2' : 'var(--ta-ink)' }}>
                {mode === k && <motion.span layoutId="dbx-pill" transition={tr(SPR_UP)} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)', boxShadow: '0 4px 12px -4px var(--ta-accent)' }} />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </LayoutGroup>
        {canZoom && (
          <div className="flex items-center gap-1" role="group" aria-label="Zoom">
            <button type="button" className="dbx-btn" aria-label="Zoom in" onClick={() => zoom('in')} disabled={b0 - a0 <= Math.min(7, n)}><ZoomIn size={14} /></button>
            <button type="button" className="dbx-btn" aria-label="Zoom out" onClick={() => zoom('out')} disabled={!w0}><ZoomOut size={14} /></button>
            <button type="button" className="dbx-btn" aria-label="Show all days" onClick={() => setWin(null)} disabled={!w0}><Maximize2 size={13} /></button>
          </div>
        )}
      </div>

      <div ref={plot} className="dbx-plot" tabIndex={0} role="group" aria-label="Profit and loss per day. Arrow keys move between days, Escape clears." onKeyDown={onKey}
        onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={onLeave} onClick={onClick}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Profit and loss per day">
          <defs>
            <linearGradient id={`${uid}p`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--dbx-g-400)' }} /><stop offset="1" style={{ stopColor: 'var(--dbx-g-700)' }} /></linearGradient>
            <linearGradient id={`${uid}n`} x1="0" y1="1" x2="0" y2="0"><stop offset="0" style={{ stopColor: 'var(--dbx-r-400)' }} /><stop offset="1" style={{ stopColor: 'var(--dbx-r-700)' }} /></linearGradient>
            <linearGradient id={`${uid}a`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: upTone ? 'var(--dbx-g-500)' : 'var(--dbx-r-500)', stopOpacity: 0.34 }} /><stop offset="1" style={{ stopColor: upTone ? 'var(--dbx-g-500)' : 'var(--dbx-r-500)', stopOpacity: 0 }} /></linearGradient>
            <linearGradient id={`${uid}s`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.5" stopColor="#fff" stopOpacity="0.75" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
            <clipPath id={`${uid}c`}><rect x={L - 2} y={T - 4} width={Math.max(0, W - L - R + 4)} height={H - T - Bm + 8} /></clipPath>
          </defs>

          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line className={t === 0 ? '' : 'dbx-grid'} pathLength={t === 0 ? undefined : 1} x1={L} x2={W - R} y1={yL(t)} y2={yL(t)} stroke={t === 0 ? 'var(--dbx-zero)' : 'var(--dbx-line)'} strokeWidth={t === 0 ? 1.2 : 1} />
              <text className="dbx-tick" x={L - 7} y={yL(t) + 3} textAnchor="end" fontSize="9" opacity="0.66">{compact(t)}</text>
            </g>
          ))}
          {rTicks.map((t) => <text key={`r${t}`} className="dbx-tick" x={W - R + 7} y={yCum(t) + 3} fontSize="9" opacity="0.66" fill="var(--dbx-mute)">{compact(t)}</text>)}

          <g clipPath={`url(#${uid}c)`}>
            <motion.g initial={false} animate={{ opacity: showCum ? 1 : 0 }} transition={tr({ duration: 0.3 })}>
              <path className="dbx-area" d={pathLine.area} fill={`url(#${uid}a)`} />
              <path className="dbx-line" pathLength={1} d={pathLine.line} fill="none" stroke={upTone ? 'var(--dbx-g-500)' : 'var(--dbx-r-500)'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={LITE ? undefined : { filter: `drop-shadow(0 2px 5px ${upTone ? 'rgba(34,197,94,.45)' : 'rgba(239,68,68,.45)'})` }} />
            </motion.g>
          </g>
          {pathLine.last && (
            <motion.g initial={false} animate={{ opacity: showCum ? 1 : 0 }} transition={tr({ duration: 0.3 })}>
              <circle className="dbx-end" cx={pathLine.last[0]} cy={pathLine.last[1]} r="3.6" fill={upTone ? 'var(--dbx-g-500)' : 'var(--dbx-r-500)'} stroke="var(--ta-surface, #fffcf2)" strokeWidth="1.6" />
            </motion.g>
          )}

          <AnimatePresence initial>
            {vis.map((d, i) => {
              const isNew = !known.has(d.date)
              const bx = x(d.date)
              const h = showBars ? Math.max(2, Math.abs(yBar(d.pnl) - yBar(0))) : 0
              const top = showBars ? (d.pnl >= 0 ? yBar(0) - h : yBar(0)) : zero
              const op = !showBars ? 0 : selIdx < 0 || selIdx === i ? 1 : 0.38
              const t = calm ? NOW : isNew ? { ...SPR_IN, delay: Math.abs(i - mid) * 0.022 } : SPR_UP
              const hot = selIdx === i && !LITE && !calm
              return (
                <motion.g key={d.date} initial={calm ? false : { x: bx, y: zero, opacity: 0 }} animate={{ x: bx, y: top, opacity: op }} exit={{ opacity: 0, transition: { duration: 0.14 } }} transition={t}>
                  <motion.rect initial={calm ? false : { height: 0, width: bw }} animate={{ height: h, width: bw }} transition={t} rx={Math.min(4, bw / 2)} fill={`url(#${uid}${d.pnl >= 0 ? 'p' : 'n'})`}
                    style={hot ? { filter: `drop-shadow(0 0 7px ${d.pnl >= 0 ? 'rgba(34,197,94,.6)' : 'rgba(239,68,68,.6)'})` } : undefined} />
                </motion.g>
              )
            })}
          </AnimatePresence>

          {showBars && !LITE && vis.length > 1 && [stats.best, stats.worst].map((d, k) => {
            if (!vis.includes(d) || !d.pnl) return null
            const cxp = x(d.date) + bw / 2
            const cyp = d.pnl >= 0 ? yBar(d.pnl) - 1 : yBar(d.pnl) + 1
            return <circle key={`p${k}`} className="dbx-ping" cx={cxp} cy={cyp} r="5" fill="none" stroke={d.pnl >= 0 ? 'var(--dbx-g-500)' : 'var(--dbx-r-500)'} strokeWidth="1.5" />
          })}

          {vis.map((d, i) => {
            if (i % labelEvery) return null
            return (
              <motion.text key={`x${d.date}`} initial={calm ? false : { opacity: 0 }} animate={{ opacity: selIdx === i ? 1 : 0.62 }} transition={tr({ duration: 0.3 })} x={x(d.date) + bw / 2} y={H - 8} textAnchor="middle" fontSize="8.6" fontWeight={selIdx === i ? 800 : 500}>
                {vis.length > 31 ? shortDay(d.date) : Number(d.date.slice(8, 10))}
              </motion.text>
            )
          })}

          <motion.line style={{ x: cx }} initial={false} animate={{ opacity: selDay ? 0.9 : 0 }} transition={tr({ duration: 0.16 })} x1={0} x2={0} y1={T} y2={H - Bm} stroke="var(--ta-accent, #eb5e28)" strokeWidth="1.2" strokeDasharray={pinned ? undefined : '3 3'} />
          {showCum && selDay && (
            <motion.circle initial={false} cx={0} cy={0} r="4.6" fill={(selDay.cum ?? 0) >= 0 ? 'var(--dbx-g-500)' : 'var(--dbx-r-500)'} stroke="var(--ta-surface, #fffcf2)" strokeWidth="1.8"
              animate={{ x: selX, y: yCum(selDay.cum ?? 0) }} transition={tr(SPR_TIP)} />
          )}
          {!LITE && <rect className="dbx-sheen" x={0} y={T} width={120} height={H - T - Bm} fill={`url(#${uid}s)`} opacity="0" style={{ pointerEvents: 'none' }} />}
        </svg>

        <AnimatePresence>
          {selDay && (
            <motion.div key="tip" className="dbx-tip" initial={calm ? false : { opacity: 0, scale: 0.94, x: tipX, y: 6 }} animate={{ opacity: 1, scale: 1, x: tipX, y: 6 }} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }} transition={tr(SPR_TIP)} style={{ transformOrigin: tipRight ? '100% 0%' : '0% 0%' }}>
              <div className="flex items-center justify-between gap-2 text-[length:var(--sim-fs-xs,10.5px)] font-bold" style={{ opacity: 0.78 }}>
                <span>{longDay(selDay.date)}</span>
                {pinned && <Pin size={11} style={{ color: 'var(--ta-accent, #eb5e28)' }} aria-label="Pinned" />}
              </div>
              <div className="text-[length:var(--sim-fs-lg,15px)] font-extrabold tabular-nums leading-tight" style={{ color: selDay.pnl >= 0 ? 'var(--dbx-pos)' : 'var(--dbx-neg)', letterSpacing: '-0.02em' }}>{usd(selDay.pnl)}</div>
              <div className="mt-0.5 flex justify-between text-[length:var(--sim-fs-2xs,9.5px)] font-semibold tabular-nums" style={{ opacity: 0.78 }}>
                <span>{selDay.trades} trade{selDay.trades === 1 ? '' : 's'}</span>
                <span>{selDay.wins}W · {selDay.losses}L</span>
              </div>
              <div className="mt-1 flex h-[4px] overflow-hidden rounded-full" style={{ background: 'var(--dbx-line)' }} aria-hidden>
                <motion.i className="block h-full" style={{ background: 'var(--dbx-g-500)' }} initial={false} animate={{ width: `${(selDay.wins / Math.max(1, selDay.wins + selDay.losses)) * 100}%` }} transition={tr(SPR_UP)} />
                <motion.i className="block h-full" style={{ background: 'var(--dbx-r-500)' }} initial={false} animate={{ width: `${(selDay.losses / Math.max(1, selDay.wins + selDay.losses)) * 100}%` }} transition={tr(SPR_UP)} />
              </div>
              <div className="mt-1 text-[length:var(--sim-fs-2xs,9.5px)] font-semibold tabular-nums" style={{ opacity: 0.7 }}>Running total {usd(selDay.cum ?? 0)}</div>
            </motion.div>
          )}
        </AnimatePresence>
        <span className="dbx-sr" aria-live="polite">{sr}</span>
      </div>

      {canZoom && n > 16 && <Mini days={days} a={a0} b={b0} onWin={setRange} />}

      <p className="text-[length:var(--sim-fs-2xs,9.5px)] font-semibold" style={{ opacity: 0.6 }}>
        {LITE ? 'Tap a day to pin it' : 'Hover a day · click to pin · arrow keys to step'}{canZoom ? (LITE ? ' · drag the strip to zoom' : ' · Ctrl + scroll to zoom') : ''}
      </p>
    </div>
  )
}

export default memo(DailyBarsPro)
