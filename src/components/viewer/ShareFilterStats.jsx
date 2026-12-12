import { motion } from 'framer-motion'
import { CountUp } from '../trade-analysis/analysis/primitives'
import { rowHasOption } from '../../utils/strategyBreakdown'

const GREEN = '#22c55e'
const RED = '#f87171'
const R = 13 // win-rate ring radius
const SPRING = { type: 'spring', stiffness: 420, damping: 28 }

const CSS = `
@keyframes sfs-shine { 0% { transform: translateX(-120%) } 35%, 100% { transform: translateX(420%) } }
.sfs-shine { animation: sfs-shine 3.6s ease-in-out .5s infinite }
@media (prefers-reduced-motion: reduce) { .sfs-shine { animation: none; opacity: 0 } }
`

function Widget({ delay, glow, children, label, compact }) {
  return (
    <motion.div
      role="group"
      aria-label={label}
      initial={{ opacity: 0, y: -10, scale: 0.85 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.14 } }}
      transition={{ ...SPRING, delay }}
      whileHover={{ y: -2 }}
      className={compact ? 'relative flex flex-none items-center justify-center gap-2 overflow-hidden rounded-lg px-2 text-white' : 'relative flex flex-1 items-center justify-center gap-2 overflow-hidden rounded-xl px-2 py-1 sm:gap-3 sm:px-3 text-white sm:flex-none'}
      style={{ height: compact ? 22 : undefined, background: 'linear-gradient(135deg, #1b1e2e, #0d0f17)', boxShadow: `0 6px 16px -8px ${glow}, inset 0 1px 0 rgba(255,255,255,0.12)` }}
    >
      <span aria-hidden className="sfs-shine pointer-events-none absolute inset-y-0 left-0 w-1/4" style={{ background: 'linear-gradient(100deg, transparent, rgba(255,255,255,0.13), transparent)' }} />
      {children}
    </motion.div>
  )
}

// A number with a small label; `share` (0–1) draws a bar under it.
function Num({ label, value, color = '#fff', share, compact }) {
  return (
    <div className={compact ? 'relative min-w-[24px]' : 'relative min-w-[30px]'}>
      <div className={`whitespace-nowrap font-bold leading-none ${compact ? 'text-[6.5px]' : 'text-[8px]'}`} style={{ color: 'rgba(255,255,255,0.7)' }}>{label}</div>
      {/* The key replays the pop whenever the number changes. */}
      <motion.div key={value} initial={{ scale: 1.35 }} animate={{ scale: 1 }} transition={SPRING} className={`origin-left font-extrabold tabular-nums ${compact ? 'text-[11px] leading-[12px]' : 'text-[14px] leading-tight'}`} style={{ color }}>
        <CountUp value={value} duration={0.6} />
      </motion.div>
      <div className={`overflow-hidden rounded-full ${compact ? 'h-[1.5px]' : 'h-[2px]'}`} style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}>
        <motion.div className="h-full origin-left rounded-full" style={{ backgroundColor: color }} initial={{ scaleX: 0 }} animate={{ scaleX: share }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }} />
      </div>
    </div>
  )
}

// Live totals of the filtered rows: All / Buy / Sell, and win rate / Target / SL.
export default function ShareFilterStats({ rows, cats, compact = false }) {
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
  const share = (n) => (total ? n / total : 0)
  const rateColor = !decided ? '#94a3b8' : rate >= 50 ? GREEN : RED

  return (
    <div className={compact ? 'flex shrink-0 items-center gap-1.5' : 'flex w-full items-stretch gap-1.5 sm:ml-2 sm:w-auto'}>
      <style>{CSS}</style>
      <Widget delay={0} glow="#3b82f6" label="Filtered rows" compact={compact}>
        <Num compact={compact} label="All" value={total} share={total ? 1 : 0} />
        {bs && <Num compact={compact} label="Buy" value={count(bs, 'buy')} color={GREEN} share={share(count(bs, 'buy'))} />}
        {bs && <Num compact={compact} label="Sell" value={count(bs, 'sell')} color={RED} share={share(count(bs, 'sell'))} />}
      </Widget>
      {resultCat && (
        <Widget delay={0.07} glow={rateColor} label="Filtered results" compact={compact}>
          <div className={compact ? 'relative h-[18px] w-[18px] shrink-0' : 'relative h-8 w-8 shrink-0'}>
            <svg viewBox="0 0 32 32" className="h-full w-full -rotate-90">
              <circle cx="16" cy="16" r={R} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="3.5" />
              <motion.circle cx="16" cy="16" r={R} fill="none" stroke={rateColor} strokeWidth="3.5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: rate / 100, opacity: rate ? 1 : 0 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
            </svg>
          </div>
          <div>
            <div className={`whitespace-nowrap font-bold leading-none ${compact ? 'text-[6.5px]' : 'text-[8px]'}`} style={{ color: 'rgba(255,255,255,0.7)' }}>Win rate</div>
            <div className={`font-extrabold tabular-nums ${compact ? 'text-[11px] leading-[12px]' : 'text-[14px] leading-tight'}`} style={{ color: rateColor }}>
              {decided ? <CountUp value={rate} duration={0.7} formatter={(v) => `${v.toFixed(0)}%`} /> : '–'}
            </div>
          </div>
          <Num compact={compact} label={useSl ? 'Target' : 'Win'} value={wins} color={GREEN} share={decided ? wins / decided : 0} />
          <Num compact={compact} label={useSl ? 'SL' : 'Loss'} value={losses} color={RED} share={decided ? losses / decided : 0} />
        </Widget>
      )}
    </div>
  )
}
