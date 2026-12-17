import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, Crosshair, Layers, ShieldAlert, TrendingDown, TrendingUp, Minus } from 'lucide-react'
import { CountUp } from '../trade-analysis/analysis/primitives'
import { rowHasOption } from '../../utils/strategyBreakdown'

const GREEN = '#16a34a'
const RED = '#e5484d'
const AMBER = '#f59e0b'
const NEUTRAL = '#94a3b8'
const R = 13 // win-rate ring radius (viewBox 32)
const SPRING = { type: 'spring', stiffness: 460, damping: 32 }
const POP = { type: 'spring', stiffness: 620, damping: 26 }
const EASE = [0.16, 1, 0.3, 1]

// compact = inside the Strategy Tester table header; full = share view bar.
const SIZE = {
  compact: { h: 30, px: 6, gap: 5, label: 9.5, num: 13, ring: 24, icon: 11, chipH: 22, chipPx: 6 },
  full: { h: 42, px: 8, gap: 7, label: 11, num: 17, ring: 32, icon: 14, chipH: 30, chipPx: 9 },
}

const MUTED = 'color-mix(in srgb, var(--ta-ink) 60%, transparent)'
const HAIR = 'color-mix(in srgb, var(--ta-ink) 14%, transparent)'
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, transparent)`

// Briefly glows when its number changes (not on first paint).
function useFlash(value) {
  const prev = useRef(value)
  const [n, setN] = useState(0)
  useEffect(() => {
    if (prev.current !== value) { prev.current = value; setN((k) => k + 1) }
  }, [value])
  return n
}

function Capsule({ children, glow, label, sz, delay = 0 }) {
  const reduce = useReducedMotion()
  const [hover, setHover] = useState(false)
  return (
    <motion.div
      role="group"
      aria-label={label}
      onHoverStart={() => setHover(true)}
      onHoverEnd={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      initial={reduce ? false : { opacity: 0, y: -10, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.14 } }}
      transition={{ ...SPRING, delay }}
      whileHover={reduce ? undefined : { y: -1.5 }}
      data-hover={hover ? '1' : '0'}
      className="group/cap relative flex flex-1 items-center justify-center overflow-hidden rounded-full sm:flex-none"
      style={{
        height: sz.h,
        paddingInline: sz.px,
        gap: sz.gap,
        color: 'var(--ta-ink)',
        background: 'linear-gradient(180deg, color-mix(in srgb, var(--ta-surface) 96%, #fff) 0%, color-mix(in srgb, var(--ta-surface) 88%, var(--ta-bg)) 100%)',
        border: `1px solid ${tint(glow, 26)}`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.7), inset 0 -1px 0 ${tint(glow, 10)}, 0 8px 18px -10px ${tint(glow, 75)}`,
        transition: 'border-color 240ms ease-out, box-shadow 240ms ease-out',
      }}
    >
      {/* aurora wash in the capsule's own colour */}
      <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(120% 140% at 0% 0%, ${tint(glow, 14)}, transparent 55%)` }} />
      {/* shine sweep on hover */}
      {!reduce && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-[20deg]"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)' }}
          initial={false}
          animate={hover ? { x: ['-120%', '420%'] } : { x: '-120%' }}
          transition={hover ? { duration: 0.85, ease: EASE } : { duration: 0 }}
        />
      )}
      <div className="relative flex items-center" style={{ gap: sz.gap }}>{children}</div>
    </motion.div>
  )
}

// Thin proportion bar along the bottom edge; the fill grows and carries a soft glow.
function Split({ left, right, colors }) {
  const sum = left + right
  const l = sum ? left / sum : 0
  const cl = colors?.l || GREEN
  const cr = colors?.r || RED
  return (
    <div aria-hidden className="absolute inset-x-4 bottom-0 flex h-[3px] overflow-hidden rounded-full" style={{ background: HAIR, opacity: sum ? 1 : 0.45 }}>
      <motion.div className="h-full" style={{ background: `linear-gradient(90deg, ${cl}, ${tint(cl, 80)})`, boxShadow: `0 0 6px ${tint(cl, 70)}` }} initial={{ width: 0 }} animate={{ width: `${l * 100}%` }} transition={{ duration: 0.9, ease: EASE }} />
      <motion.div className="h-full flex-1" style={{ background: `linear-gradient(90deg, ${tint(cr, 80)}, ${cr})`, opacity: sum ? 1 : 0 }} />
    </div>
  )
}

function Divider({ sz }) {
  return <span aria-hidden className="shrink-0 self-center" style={{ width: 1, height: sz.h * 0.46, background: HAIR }} />
}

// Icon with its own gentle loop (stops for reduced motion). kind: up | down | target | shield | layers
function MotionGlyph({ kind, color, size }) {
  const reduce = useReducedMotion()
  const loops = {
    up: { animate: { x: [0, 1.6, 0], y: [0, -1.6, 0] }, transition: { duration: 0.9, repeat: Infinity, repeatDelay: 2.4, ease: 'easeInOut' }, Icon: ArrowUpRight },
    down: { animate: { x: [0, 1.6, 0], y: [0, 1.6, 0] }, transition: { duration: 0.9, repeat: Infinity, repeatDelay: 2.4, ease: 'easeInOut' }, Icon: ArrowDownRight },
    target: { animate: { rotate: [0, 90, 90, 0], scale: [1, 1.18, 1, 1] }, transition: { duration: 1.4, repeat: Infinity, repeatDelay: 3.2, ease: 'easeInOut' }, Icon: Crosshair },
    shield: { animate: { rotate: [0, -10, 9, -5, 0] }, transition: { duration: 0.6, repeat: Infinity, repeatDelay: 3.8, ease: 'easeInOut' }, Icon: ShieldAlert },
    layers: { animate: { y: [0, -1.4, 0] }, transition: { duration: 0.8, repeat: Infinity, repeatDelay: 3, ease: 'easeInOut' }, Icon: Layers },
  }[kind]
  const { Icon } = loops
  return (
    <motion.span className="flex shrink-0" animate={reduce ? undefined : loops.animate} transition={loops.transition} style={{ color }}>
      <Icon size={size} strokeWidth={2.5} />
    </motion.span>
  )
}

// One stat pill: tinted chip with animated icon, label, count (rolls up) and — while the
// capsule is hovered — the share in % unfolding next to it.
function Chip({ kind, label, value, color, pct, sz, title, hover }) {
  const reduce = useReducedMotion()
  const flash = useFlash(value)
  return (
    <motion.div
      layout={!reduce}
      title={title}
      className="relative flex items-center whitespace-nowrap rounded-full"
      style={{ height: sz.chipH, paddingInline: sz.chipPx, gap: sz.gap * 0.7, background: tint(color, 11), boxShadow: `inset 0 0 0 1px ${tint(color, 24)}` }}
      transition={SPRING}
    >
      {/* flash when the number changes */}
      {flash > 0 && (
        <motion.span key={flash} aria-hidden className="pointer-events-none absolute inset-0 rounded-full" initial={{ opacity: 0.75, scale: 1 }} animate={{ opacity: 0, scale: 1.25 }} transition={{ duration: 0.7, ease: 'easeOut' }} style={{ background: tint(color, 40) }} />
      )}
      <MotionGlyph kind={kind} color={color} size={sz.icon} />
      <span className="relative font-semibold leading-none" style={{ fontSize: sz.label, color: MUTED }}>{label}</span>
      <motion.span key={value} initial={reduce ? false : { y: 6, opacity: 0, scale: 1.2 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={POP} className="relative inline-block font-extrabold tabular-nums leading-none" style={{ fontSize: sz.num, color }}>
        <CountUp value={value} duration={0.6} />
      </motion.span>
      <AnimatePresence initial={false}>
        {hover && pct != null && (
          <motion.span
            key="pct"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 'auto', opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="relative overflow-hidden font-bold tabular-nums leading-none"
            style={{ fontSize: sz.label - 0.5, color: tint(color, 85) }}
          >
            {Math.round(pct)}%
          </motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

function Total({ value, sz }) {
  const flash = useFlash(value)
  const reduce = useReducedMotion()
  return (
    <div className="relative flex items-center rounded-full" title="Rows shown after filters" style={{ height: sz.chipH, paddingInline: sz.chipPx, gap: sz.gap * 0.7, background: tint('#3b82f6', 11), boxShadow: `inset 0 0 0 1px ${tint('#3b82f6', 24)}` }}>
      {flash > 0 && <motion.span key={flash} aria-hidden className="pointer-events-none absolute inset-0 rounded-full" initial={{ opacity: 0.7, scale: 1 }} animate={{ opacity: 0, scale: 1.25 }} transition={{ duration: 0.7 }} style={{ background: tint('#3b82f6', 40) }} />}
      <MotionGlyph kind="layers" color="#3b82f6" size={sz.icon} />
      <span className="relative font-semibold leading-none" style={{ fontSize: sz.label, color: MUTED }}>All</span>
      <motion.span key={value} initial={reduce ? false : { y: 6, opacity: 0, scale: 1.2 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={POP} className="relative inline-block font-extrabold tabular-nums leading-none" style={{ fontSize: sz.num, color: 'var(--ta-ink)' }}>
        <CountUp value={value} duration={0.6} />
      </motion.span>
    </div>
  )
}

// Win-rate gauge: gradient ring that fills, glows, and a trend glyph inside.
function Gauge({ rate, decided, color, sz }) {
  const gid = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const Glyph = !decided ? Minus : rate >= 50 ? TrendingUp : TrendingDown
  return (
    <div className="relative shrink-0" style={{ width: sz.ring, height: sz.ring }}>
      <svg viewBox="0 0 32 32" className="h-full w-full -rotate-90" style={{ filter: decided ? `drop-shadow(0 0 3px ${tint(color, 70)})` : 'none' }}>
        <defs>
          <linearGradient id={`g${gid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.55" />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r={R} fill="none" stroke={HAIR} strokeWidth="4" />
        {/* 50% marker */}
        <line x1="16" y1="1.5" x2="16" y2="6.5" stroke={tint('var(--ta-ink)', 35)} strokeWidth="1.4" transform="rotate(180 16 16)" />
        <motion.circle cx="16" cy="16" r={R} fill="none" stroke={`url(#g${gid})`} strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: rate / 100, opacity: rate ? 1 : 0 }} transition={{ duration: 1.1, ease: EASE }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center" style={{ color }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={!decided ? 'n' : rate >= 50 ? 'u' : 'd'} initial={reduce ? false : { scale: 0.3, rotate: -50, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.3, opacity: 0 }} transition={{ duration: 0.18 }} className="flex">
            <Glyph size={Math.round(sz.ring * 0.4)} strokeWidth={3} />
          </motion.span>
        </AnimatePresence>
      </span>
    </div>
  )
}

// Live totals of the filtered rows: All / Buy / Sell, and win rate / Target / SL.
export default function ShareFilterStats({ rows, cats, compact = false }) {
  const sz = compact ? SIZE.compact : SIZE.full
  const [h1, setH1] = useState(false)
  const [h2, setH2] = useState(false)
  const filled = rows.map((r) => r.row).filter(Boolean)
  const bs = cats.find((c) => c.type === 'buysell')
  const sl = cats.find((c) => c.type === 'sltarget')
  const oc = cats.find((c) => c.type === 'outcome')
  const count = (cat, key) => (cat ? filled.filter((row) => rowHasOption(row, cat, key)).length : 0)

  // SL/Target decides the result when the sheet has it, otherwise the Result field.
  const useSl = !!sl
  const resultCat = sl || oc
  const wins = count(resultCat, useSl ? 'target' : 'win')
  const losses = count(resultCat, useSl ? 'sl' : 'loss')
  const decided = wins + losses
  const rate = decided ? (wins / decided) * 100 : 0
  const total = rows.length
  const buys = count(bs, 'buy')
  const sells = count(bs, 'sell')
  const dirSum = buys + sells
  const rateColor = !decided ? NEUTRAL : rate >= 60 ? GREEN : rate >= 50 ? '#65a30d' : rate >= 40 ? AMBER : RED

  return (
    <div className={compact ? 'flex shrink-0 items-center gap-2' : 'flex w-full items-stretch gap-2 sm:ml-2 sm:w-auto'}>
      <div onMouseEnter={() => setH1(true)} onMouseLeave={() => setH1(false)} className="contents">
        <Capsule glow="#3b82f6" label="Filtered rows" sz={sz} delay={0}>
          <Total value={total} sz={sz} />
          {bs && <Chip kind="up" label="Buy" value={buys} color={GREEN} pct={dirSum ? (buys / dirSum) * 100 : 0} sz={sz} title="Buy trades" hover={h1} />}
          {bs && <Chip kind="down" label="Sell" value={sells} color={RED} pct={dirSum ? (sells / dirSum) * 100 : 0} sz={sz} title="Sell trades" hover={h1} />}
          {bs && <Split left={buys} right={sells} />}
        </Capsule>
      </div>

      {resultCat && (
        <div onMouseEnter={() => setH2(true)} onMouseLeave={() => setH2(false)} className="contents">
          <Capsule glow={rateColor} label="Filtered results" sz={sz} delay={0.07}>
            <Gauge rate={rate} decided={decided} color={rateColor} sz={sz} />
            <div className="flex items-baseline whitespace-nowrap" style={{ gap: sz.gap * 0.7 }} title="Wins out of decided trades">
              <span className="font-semibold leading-none" style={{ fontSize: sz.label, color: MUTED }}>Win rate</span>
              <motion.span key={decided ? Math.round(rate) : 'x'} initial={{ y: 6, opacity: 0, scale: 1.2 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={POP} className="inline-block font-extrabold tabular-nums leading-none" style={{ fontSize: sz.num + 1, color: rateColor }}>
                {decided ? <CountUp value={rate} duration={0.7} formatter={(v) => `${v.toFixed(0)}%`} /> : '–'}
              </motion.span>
            </div>
            <Divider sz={sz} />
            <Chip kind="target" label={useSl ? 'Target' : 'Win'} value={wins} color={GREEN} pct={decided ? (wins / decided) * 100 : 0} sz={sz} title={useSl ? 'Trades that hit target' : 'Winning trades'} hover={h2} />
            <Chip kind="shield" label={useSl ? 'SL' : 'Loss'} value={losses} color={RED} pct={decided ? (losses / decided) * 100 : 0} sz={sz} title={useSl ? 'Trades stopped out' : 'Losing trades'} hover={h2} />
            <Split left={wins} right={losses} />
          </Capsule>
        </div>
      )}
    </div>
  )
}
