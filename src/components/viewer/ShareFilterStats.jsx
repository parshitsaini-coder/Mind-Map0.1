import { motion } from 'framer-motion'
import { CountUp } from '../trade-analysis/analysis/primitives'
import { rowHasOption } from '../../utils/strategyBreakdown'

const GREEN = '#16a34a'
const RED = '#e5484d'
const NEUTRAL = '#94a3b8'
const R = 13 // win-rate ring radius (viewBox 32)
const SPRING = { type: 'spring', stiffness: 420, damping: 30 }
const EASE = [0.16, 1, 0.3, 1]

// compact = inside the Strategy Tester table header; full = share view bar.
const SIZE = {
  compact: { h: 28, px: 10, gap: 9, label: 9.5, num: 13.5, ring: 20, dot: 6 },
  full: { h: 40, px: 14, gap: 13, label: 11, num: 18, ring: 28, dot: 7 },
}

const MUTED = 'color-mix(in srgb, var(--ta-ink) 58%, transparent)'
const HAIR = 'color-mix(in srgb, var(--ta-ink) 16%, transparent)'

function Capsule({ children, glow, label, sz }) {
  return (
    <motion.div
      role="group"
      aria-label={label}
      initial={{ opacity: 0, y: -8, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.14 } }}
      transition={SPRING}
      whileHover={{ y: -1 }}
      className="relative flex flex-1 items-center justify-center overflow-hidden rounded-full sm:flex-none"
      style={{
        height: sz.h,
        paddingInline: sz.px,
        gap: sz.gap,
        color: 'var(--ta-ink)',
        background: 'color-mix(in srgb, var(--ta-surface) 92%, var(--ta-bg) 8%)',
        border: '1px solid color-mix(in srgb, var(--ta-slate) 22%, transparent)',
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.55), 0 5px 12px -8px color-mix(in srgb, ${glow} 70%, transparent)`,
      }}
    >
      {children}
    </motion.div>
  )
}

// Thin proportion bar along the bottom edge: left part green, right part red.
function Split({ left, right, other }) {
  const sum = left + right
  const l = sum ? left / sum : 0
  return (
    <div aria-hidden className="absolute inset-x-3 bottom-0 flex h-[2.5px] overflow-hidden rounded-full" style={{ background: HAIR, opacity: sum ? 1 : 0.5 }}>
      <motion.div className="h-full" style={{ background: other?.l || GREEN }} initial={{ width: 0 }} animate={{ width: `${l * 100}%` }} transition={{ duration: 0.8, ease: EASE }} />
      <motion.div className="h-full flex-1" style={{ background: other?.r || RED, opacity: sum ? 1 : 0 }} />
    </div>
  )
}

function Divider({ sz }) {
  return <span aria-hidden className="shrink-0 self-center" style={{ width: 1, height: sz.h * 0.46, background: HAIR }} />
}

// One stat: tiny coloured dot + label, then the number (pops when it changes).
function Stat({ label, value, color, dot, sz, title }) {
  return (
    <div className="flex items-baseline whitespace-nowrap" style={{ gap: sz.gap * 0.6 }} title={title}>
      <span className="flex items-center font-semibold leading-none" style={{ gap: 4, fontSize: sz.label, color: MUTED }}>
        {dot && <i aria-hidden className="inline-block shrink-0 rounded-full" style={{ width: sz.dot, height: sz.dot, background: color, transform: 'translateY(-0.5px)' }} />}
        {label}
      </span>
      {/* The key replays the pop whenever the number changes. */}
      <motion.span key={value} initial={{ scale: 1.3 }} animate={{ scale: 1 }} transition={SPRING} className="inline-block origin-left font-extrabold tabular-nums leading-none" style={{ fontSize: sz.num, color: color || 'var(--ta-ink)' }}>
        <CountUp value={value} duration={0.6} />
      </motion.span>
    </div>
  )
}

// Live totals of the filtered rows: All / Buy / Sell, and win rate / Target / SL.
export default function ShareFilterStats({ rows, cats, compact = false }) {
  const sz = compact ? SIZE.compact : SIZE.full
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
  const rateColor = !decided ? NEUTRAL : rate >= 50 ? GREEN : RED

  return (
    <div className={compact ? 'flex shrink-0 items-center gap-1.5' : 'flex w-full items-stretch gap-2 sm:ml-2 sm:w-auto'}>
      <Capsule glow="#3b82f6" label="Filtered rows" sz={sz}>
        <Stat label="All" value={total} sz={sz} title="Rows shown after filters" />
        {bs && <Divider sz={sz} />}
        {bs && <Stat label="Buy" value={buys} color={GREEN} dot sz={sz} title="Buy trades" />}
        {bs && <Stat label="Sell" value={sells} color={RED} dot sz={sz} title="Sell trades" />}
        {bs && <Split left={buys} right={sells} />}
      </Capsule>

      {resultCat && (
        <Capsule glow={rateColor} label="Filtered results" sz={sz}>
          <div className="relative shrink-0" style={{ width: sz.ring, height: sz.ring }}>
            <svg viewBox="0 0 32 32" className="h-full w-full -rotate-90">
              <circle cx="16" cy="16" r={R} fill="none" stroke={HAIR} strokeWidth="4" />
              <motion.circle cx="16" cy="16" r={R} fill="none" stroke={rateColor} strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: rate / 100, opacity: rate ? 1 : 0 }} transition={{ duration: 0.9, ease: EASE }} />
            </svg>
          </div>
          <div className="flex items-baseline whitespace-nowrap" style={{ gap: sz.gap * 0.6 }} title="Wins out of decided trades">
            <span className="font-semibold leading-none" style={{ fontSize: sz.label, color: MUTED }}>Win rate</span>
            <span className="font-extrabold tabular-nums leading-none" style={{ fontSize: sz.num, color: rateColor }}>
              {decided ? <CountUp value={rate} duration={0.7} formatter={(v) => `${v.toFixed(0)}%`} /> : '–'}
            </span>
          </div>
          <Divider sz={sz} />
          <Stat label={useSl ? 'Target' : 'Win'} value={wins} color={GREEN} dot sz={sz} title={useSl ? 'Trades that hit target' : 'Winning trades'} />
          <Stat label={useSl ? 'SL' : 'Loss'} value={losses} color={RED} dot sz={sz} title={useSl ? 'Trades stopped out' : 'Losing trades'} />
          <Split left={wins} right={losses} />
        </Capsule>
      )}
    </div>
  )
}
