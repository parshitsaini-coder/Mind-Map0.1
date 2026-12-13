import { useEffect, useMemo, useRef, useState } from 'react'
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion'
import { Activity, ListTree, PenSquare, Target } from 'lucide-react'
import './launcher.css'
import { useLaunchStore } from '../../store/launchStore'
import { useProjectsStore } from '../../store/projectsStore'
import { useTradeAnalysisStore } from '../../store/tradeAnalysisStore'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'
import { useWhiteboardStore } from '../../store/whiteboardStore'
import { useTerminalStore } from '../../store/terminalStore'

const EASE = [0.22, 1, 0.36, 1]

// Close whatever was left open from the last session (Trade Journal and the
// Strategy Tester remember "open" across a refresh), then open the chosen one.
function closeAllModes() {
  useTradeAnalysisStore.getState().close()
  useStrategyTesterStore.getState().close()
  useTerminalStore.getState().close()
  useWhiteboardStore.getState().close()
}

const MODES = [
  {
    id: 'mindmap', key: '1', title: 'Mind Map', tint: '#a8d5d1', Icon: ListTree,
    blurb: 'Lay out your limits, risk and reward as a living map.',
    action: () => {},
  },
  {
    id: 'analysis', key: '2', title: 'Trade Journal', tint: '#f5cb5c', Icon: Activity,
    blurb: 'Journal every trade and see where your edge really is.',
    action: () => useTradeAnalysisStore.getState().open(),
  },
  {
    id: 'tester', key: '3', title: 'Strategy Tester', tint: '#b9e3b5', Icon: Target,
    blurb: 'Backtest day by day, compare setups, run simulations.',
    action: () => useStrategyTesterStore.getState().open(),
  },
  {
    id: 'board', key: '4', title: 'Whiteboard', tint: '#cbc5f0', Icon: PenSquare,
    blurb: 'Sketch, write notes, then pin them to any node.',
    action: () => useWhiteboardStore.getState().open(),
  },
]

function useStats() {
  const maps = useProjectsStore((s) => s.projects?.length || 0)
  const trades = useTradeAnalysisStore((s) => s.trades?.length || 0)
  const strategies = useStrategyTesterStore((s) => s.strategies?.length || 0)
  const items = useWhiteboardStore((s) => s.elements?.length || 0)
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
  return {
    mindmap: plural(maps, 'map'),
    analysis: plural(trades, 'trade'),
    tester: plural(strategies, 'strategy').replace('strategys', 'strategies'),
    board: plural(items, 'item'),
  }
}

function seeded(seed) {
  let t = seed
  return () => {
    t = (t * 16807) % 2147483647
    return (t - 1) / 2147483646
  }
}

function makeCandles() {
  const rnd = seeded(42)
  const out = []
  let price = 52
  for (let i = 0; i < 46; i++) {
    const open = price
    const close = Math.max(14, Math.min(88, open + (rnd() - 0.46) * 15))
    price = close
    out.push({ i, open, close, hi: Math.max(open, close) + rnd() * 6, lo: Math.min(open, close) - rnd() * 6 })
  }
  return out
}

// Faint candlestick field behind everything: the "market" half of the brand.
function Candles({ reduce }) {
  const candles = useMemo(() => makeCandles(), [])
  const line = candles.map((c, i) => `${i ? 'L' : 'M'}${(i + 0.5) * (1000 / candles.length)} ${100 - c.close}`).join(' ')
  const w = 1000 / candles.length
  return (
    <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] w-full" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" style={{ opacity: 0.5 }}>
      {candles.map((c) => {
        const up = c.close >= c.open
        const col = up ? '#7fb98a' : '#d98a8a'
        return (
          <motion.g
            key={c.i}
            style={{ transformOrigin: `${(c.i + 0.5) * w}px 100px`, transformBox: 'fill-box' }}
            initial={reduce ? false : { scaleY: 0, opacity: 0 }}
            animate={{ scaleY: 1, opacity: 1 }}
            transition={{ delay: 0.35 + c.i * 0.022, duration: 0.7, ease: EASE }}
          >
            <line x1={(c.i + 0.5) * w} x2={(c.i + 0.5) * w} y1={100 - c.hi} y2={100 - c.lo} stroke={col} strokeWidth="1.1" vectorEffect="non-scaling-stroke" />
            <rect x={c.i * w + w * 0.22} width={w * 0.56} y={100 - Math.max(c.open, c.close)} height={Math.max(1.2, Math.abs(c.close - c.open))} fill={col} opacity="0.55" rx="0.4" />
          </motion.g>
        )
      })}
      <motion.path
        d={line} fill="none" stroke="#242423" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" opacity="0.5"
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
        transition={{ delay: 0.5, duration: 2.2, ease: 'easeInOut' }}
      />
    </svg>
  )
}

function ModeCard({ mode, stat, index, picked, onPick, reduce }) {
  const ref = useRef(null)
  const rx = useMotionValue(0)
  const ry = useMotionValue(0)
  const srx = useSpring(rx, { stiffness: 220, damping: 22 })
  const sry = useSpring(ry, { stiffness: 220, damping: 22 })
  const rotX = useTransform(srx, (v) => `${v}deg`)
  const rotY = useTransform(sry, (v) => `${v}deg`)
  const { Icon } = mode

  const onMove = (e) => {
    if (e.pointerType !== 'mouse' || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width
    const py = (e.clientY - r.top) / r.height
    ref.current.style.setProperty('--mx', `${px * 100}%`)
    ref.current.style.setProperty('--my', `${py * 100}%`)
    if (!reduce) {
      ry.set((px - 0.5) * 10)
      rx.set(-(py - 0.5) * 10)
    }
  }
  const onLeave = () => { rx.set(0); ry.set(0) }

  return (
    <motion.div
      className="h-full"
      style={{ perspective: 900 }}
      initial={reduce ? false : { opacity: 0, y: 46, scale: 0.94 }}
      animate={
        picked === null
          ? { opacity: 1, y: 0, scale: 1 }
          : picked === mode.id
            ? { opacity: 1, y: -6, scale: 1.04 }
            : { opacity: 0.25, y: 10, scale: 0.96 }
      }
      transition={{ delay: picked === null ? 0.75 + index * 0.09 : 0, duration: 0.6, ease: EASE }}
    >
      <motion.button
        ref={ref}
        type="button"
        className="lx-card"
        style={{ '--tint': mode.tint, rotateX: rotX, rotateY: rotY }}
        whileHover={reduce ? undefined : { y: -8 }}
        whileTap={{ scale: 0.97 }}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        onClick={(e) => onPick(mode, e.currentTarget)}
        data-lx-card
        aria-label={`${mode.title} — ${mode.blurb}`}
      >
        <span className="lx-key" aria-hidden="true">{mode.key}</span>
        <motion.span
          className="flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ background: mode.tint, border: '1.5px solid #242423' }}
          whileHover={reduce ? undefined : { rotate: [0, -8, 8, 0], transition: { duration: 0.5 } }}
        >
          <Icon size={26} strokeWidth={1.8} />
        </motion.span>
        <span className="lx-serif" style={{ fontSize: 24, lineHeight: 1.1, fontWeight: 700 }}>{mode.title}</span>
        <span style={{ fontSize: 13.5, lineHeight: 1.45, color: 'rgba(36,36,35,.78)' }}>{mode.blurb}</span>
        <span className="lx-chip">{stat}</span>
        <span className="lx-open">Open <i>→</i></span>
      </motion.button>
    </motion.div>
  )
}

function greeting() {
  const h = new Date().getHours()
  if (h < 5) return 'Still up'
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

const raf2 = (cb) => requestAnimationFrame(() => requestAnimationFrame(cb))

export default function LaunchScreen() {
  const visible = useLaunchStore((s) => s.visible)
  const hide = useLaunchStore((s) => s.hide)
  const reduce = useReducedMotion()
  const stats = useStats()
  const [picked, setPicked] = useState(null)
  const [leaving, setLeaving] = useState(false)
  const [burst, setBurst] = useState(null)
  const [vp, setVp] = useState({ w: 1280, h: 800 })
  const rootRef = useRef(null)
  const timers = useRef([])

  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  // Fresh start: nothing from the last session should sit open under us.
  useEffect(() => { closeAllModes() }, [])

  useEffect(() => {
    const measure = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  useEffect(() => {
    if (visible) {
      setPicked(null); setLeaving(false); setBurst(null)
      rootRef.current?.focus()
    }
  }, [visible])

  const pick = (mode, el) => {
    if (picked) return
    setPicked(mode.id)

    if (reduce) {
      closeAllModes(); mode.action(); hide()
      return
    }

    // 1) a circle in the card's colour grows from the card (GPU only)
    const r = el?.getBoundingClientRect?.()
    const x = r ? r.left + r.width / 2 : vp.w / 2
    const y = r ? r.top + r.height / 2 : vp.h / 2
    const reach = Math.hypot(Math.max(x, vp.w - x), Math.max(y, vp.h - y))
    setBurst({ x: x - 60, y: y - 60, s: (reach * 2) / 120 + 0.3, tint: mode.tint, title: mode.title, Icon: mode.Icon })

    // 2) once it nearly covers the screen, mount the chosen workspace behind it.
    //    The heavy render happens here, hidden, while the CSS animation keeps going.
    const t0 = performance.now()
    later(() => {
      closeAllModes()
      mode.action()
      // 3) wait until it has actually painted, then dissolve the launcher away
      raf2(() => {
        const wait = Math.max(0, 860 - (performance.now() - t0))
        later(() => setLeaving(true), wait)
        later(() => hide(), wait + 480)
      })
    }, 300)
  }

  useEffect(() => {
    if (!visible) return undefined
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const mode = MODES.find((m) => m.key === e.key)
      if (mode) {
        e.preventDefault()
        pick(mode, document.querySelectorAll('[data-lx-card]')[MODES.indexOf(mode)])
      } else if (e.key === 'Escape') {
        pick(MODES[0], null)
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const cards = [...document.querySelectorAll('[data-lx-card]')]
        const i = cards.indexOf(document.activeElement)
        const next = e.key === 'ArrowRight' ? (i + 1) % cards.length : (i - 1 + cards.length) % cards.length
        cards[i === -1 ? 0 : next]?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, picked, vp])

  if (!visible) return null

  const targets = [12.5, 37.5, 62.5, 87.5]
  const BurstIcon = burst?.Icon

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-label="Choose a workspace"
      className={`lx-root${picked ? ' lx-picked' : ''}${leaving ? ' lx-leave' : ''}`}
    >
      <div className="lx-grid-bg" />
      <div className="lx-blob" style={{ width: 380, height: 380, left: '-6%', top: '8%', background: '#f5cb5c', animation: 'lx-drift-a 14s ease-in-out infinite' }} />
      <div className="lx-blob" style={{ width: 420, height: 420, right: '-8%', top: '30%', background: '#a8d5d1', animation: 'lx-drift-b 17s ease-in-out infinite' }} />
      <Candles reduce={reduce} />

      <div className="relative mx-auto flex min-h-full w-full max-w-[1280px] flex-col items-center px-5 pb-10 pt-12 sm:px-8 sm:pt-16">
        <motion.h1
          className="lx-serif text-center"
          style={{ fontSize: 'clamp(30px, 5vw, 52px)', lineHeight: 1.05, fontWeight: 700, letterSpacing: '-0.02em' }}
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.7, ease: EASE }}
        >
          {greeting()}. Where to today?
        </motion.h1>
        <motion.p
          className="mt-3 text-center"
          style={{ fontSize: 15, color: 'rgba(36,36,35,.72)', maxWidth: 520 }}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.45, duration: 0.6 }}
        >
          Pick a workspace to start. Press 1–4, use ← →, or just click.
        </motion.p>

        {/* the root "node" of the workspace */}
        <motion.div
          initial={reduce ? false : { scale: 0.2, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.55 }}
          className="lx-node mt-7 flex items-center gap-3 rounded-full px-5 py-2.5"
          style={{ background: '#f5cb5c', border: '1.5px solid #242423' }}
        >
          <span aria-hidden="true" style={{ fontSize: 20 }}>🧠</span>
          <span style={{ fontSize: 15, fontWeight: 700 }}>MindMap Workspace</span>
        </motion.div>

        {/* branches from the root node to each workspace (desktop) */}
        <svg className="hidden h-14 w-full lg:block" viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">
          {targets.map((x, i) => {
            const d = `M50 0 C50 34, ${x} 26, ${x} 64`
            return (
              <g key={x}>
                <motion.path
                  d={d} fill="none" stroke="#242423" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinecap="round"
                  initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                  transition={{ delay: 0.5 + i * 0.07, duration: 0.7, ease: EASE }}
                />
                <path d={d} fill="none" stroke="#f5cb5c" strokeWidth="2.4" vectorEffect="non-scaling-stroke" strokeLinecap="round" className="lx-flow" opacity="0.9" />
              </g>
            )
          })}
        </svg>

        <div className="mt-8 grid w-full grid-cols-1 gap-y-4 sm:grid-cols-2 lg:mt-0 lg:grid-cols-4 lg:gap-y-0">
          {MODES.map((m, i) => (
            <div key={m.id} className="px-2 lg:px-2.5">
              <ModeCard mode={m} stat={stats[m.id]} index={i} picked={picked} onPick={pick} reduce={reduce} />
            </div>
          ))}
        </div>

        <motion.button
          type="button"
          onClick={() => pick(MODES[0], null)}
          className="mt-8 rounded-full px-4 py-2 text-sm font-semibold"
          style={{ border: '1.2px solid rgba(36,36,35,.45)', background: 'rgba(255,255,255,.55)' }}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.4 }}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
        >
          Skip to Mind Map · Esc
        </motion.button>
      </div>

      {burst && (
        <>
          <div className="lx-burst" style={{ '--x': `${burst.x}px`, '--y': `${burst.y}px`, '--s': burst.s, '--tint': burst.tint }} />
          <div className="lx-label" aria-live="polite">
            <span className="flex h-16 w-16 items-center justify-center rounded-3xl" style={{ background: '#fbfaf4', border: '1.5px solid #242423' }}>
              <BurstIcon size={32} strokeWidth={1.8} />
            </span>
            <span className="lx-serif" style={{ fontSize: 'clamp(26px, 4vw, 40px)', fontWeight: 700, letterSpacing: '-0.01em' }}>{burst.title}</span>
            <span className="lx-dots" aria-hidden="true"><b /><b /><b /></span>
          </div>
        </>
      )}
    </div>
  )
}
