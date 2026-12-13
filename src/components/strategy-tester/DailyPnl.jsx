import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { RotateCcw } from 'lucide-react'
import { scaleBand, scaleLinear } from 'd3-scale'
import { curveMonotoneX, line } from 'd3-shape'
import { LITE } from '../../lib/perfMode'

const UP = '#16a34a'
const DOWN = '#dc2626'
const OUT = [0.23, 1, 0.32, 1]
const W = 800
const H = 220
const L = 52
const R = 16
const TOP = 26
const BOTTOM = 26

// Profit / loss per day: blocky bars rise from zero, then the running total draws over them.
export default function DailyPnl({ days, money, plain }) {
  const calm = useReducedMotion()
  const [hover, setHover] = useState(null)
  const [run, setRun] = useState(0)
  const [seen, setSeen] = useState(false)
  if (!days.length) return null
  const on = calm || seen

  const max = Math.max(1, ...days.map((d) => Math.abs(d.pnl)))
  const totals = days.reduce((a, d) => [...a, (a.at(-1) ?? 0) + d.pnl], [])
  const x = scaleBand().domain(days.map((d) => d.date)).range([L, W - R]).paddingInner(0.42).paddingOuter(0.2)
  const y = scaleLinear().domain([-max, max]).range([H - BOTTOM, TOP])
  // The running total has its own scale, so a large total does not flatten the bars.
  const yt = scaleLinear().domain([Math.min(0, ...totals), Math.max(1, ...totals)]).range([H - BOTTOM, TOP])
  const cx = (d) => x(d.date) + x.bandwidth() / 2
  const bw = Math.min(30, x.bandwidth())
  const path = line().x((d) => cx(d)).y((_, i) => yt(totals[i])).curve(curveMonotoneX)(days)
  const best = days.reduce((a, d) => (d.pnl > a.pnl ? d : a))
  const worst = days.reduce((a, d) => (d.pnl < a.pnl ? d : a))
  const green = days.filter((d) => d.pnl > 0).length
  const shown = hover == null ? null : days[hover]
  const step = calm ? 0 : Math.min(0.09, 1.2 / days.length)
  const lineAt = calm ? 0 : days.length * step + 0.2
  const stats = [
    ['Best day', money(best.pnl), best.pnl >= 0 ? UP : DOWN],
    ['Worst day', money(worst.pnl), worst.pnl >= 0 ? UP : DOWN],
    ['Green days', `${green} / ${days.length}`],
    ['Total', money(totals.at(-1)), totals.at(-1) >= 0 ? UP : DOWN],
  ]

  return (
    <motion.div onViewportEnter={() => setSeen(true)} viewport={{ once: true, amount: 0.25 }}>
      <div className="my-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {stats.map(([label, value, color], i) => (
          <motion.div key={label} initial={{ opacity: 0, y: calm ? 0 : 10 }} animate={on ? { opacity: 1, y: 0 } : undefined} transition={{ delay: i * 0.07, duration: 0.3, ease: OUT }} className="rounded-xl px-2 py-1" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-slate) 12%, transparent)' }}>
            <div className="text-[9px] font-bold uppercase opacity-60">{label}</div>
            <div className="text-[13px] font-extrabold tabular-nums" style={{ color }}>{value}</div>
          </motion.div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
        <span aria-live="polite" className="tabular-nums">
          {shown ? `${shown.date} · ${money(shown.pnl)} · ${shown.wins} win / ${shown.losses} loss · total ${money(totals[hover])}` : 'Bars = each day · line = running total'}
        </span>
        <button type="button" onClick={() => { setHover(null); setRun((r) => r + 1) }} className="flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-bold hover:bg-black/10 active:scale-95">
          <RotateCcw size={10} /> Replay
        </button>
      </div>
      <svg key={run} viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Profit and loss per day with running total" onMouseLeave={() => setHover(null)}>
        {[max, max / 2, 0, -max / 2, -max].map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="currentColor" strokeOpacity={t ? 0.1 : 0.4} strokeDasharray={t ? '2 6' : undefined} />
            {(t === 0 || Math.abs(t) === max) && <text x={L - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fill="currentColor" opacity="0.65">{plain(t)}</text>}
          </g>
        ))}
        {days.map((d, i) => {
          const up = d.pnl >= 0
          const h = Math.max(2, Math.abs(y(d.pnl) - y(0)))
          const bx = cx(d) - bw / 2
          const by = up ? y(0) - h : y(0)
          const color = up ? UP : DOWN
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} style={{ opacity: hover == null || hover === i ? 1 : 0.45, transition: 'opacity .15s' }}>
              <rect x={x(d.date) - 4} y={TOP - 8} width={x.bandwidth() + 8} height={H - TOP - BOTTOM + 16} rx="8" fill="currentColor" opacity={hover === i ? 0.07 : 0} />
              <motion.g style={{ transformBox: 'fill-box', transformOrigin: up ? '50% 100%' : '50% 0%' }} initial={{ scaleY: calm ? 1 : 0 }} animate={on ? { scaleY: 1 } : undefined} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: i * step }}>
                {/* side and top faces give the blocky 3D look */}
                <path d={`M${bx + bw},${by}l5,-4v${h}l-5,4Z`} fill={color} style={{ filter: 'brightness(0.7)' }} />
                <path d={`M${bx},${by}l5,-4h${bw}l-5,4Z`} fill={color} style={{ filter: 'brightness(1.3)' }} />
                <rect x={bx} y={by} width={bw} height={h} fill={color} />
              </motion.g>
              {days.length <= 31 && <text x={cx(d)} y={H - 6} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.65">{Number(d.date.slice(8, 10))}</text>}
            </g>
          )
        })}
        <motion.path d={path} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" pointerEvents="none" initial={{ pathLength: calm ? 1 : 0, opacity: 0 }} animate={on ? { pathLength: 1, opacity: 0.85 } : undefined} transition={{ delay: lineAt, duration: calm ? 0 : 1.2, ease: 'easeInOut' }} />
        {on && days.map((d, i) => (
          <motion.circle key={d.date} cx={cx(d)} cy={yt(totals[i])} fill="var(--ta-surface)" stroke="currentColor" strokeWidth="2" pointerEvents="none" initial={{ r: calm ? 3 : 0 }} animate={{ r: hover === i ? 6 : 3 }} transition={{ delay: hover == null && !calm ? lineAt + (i / days.length) * 1.1 : 0 }} />
        ))}
        {on && !calm && !LITE && (
          <motion.circle cx={cx(days.at(-1))} cy={yt(totals.at(-1))} fill="none" stroke="currentColor" pointerEvents="none" initial={{ r: 3, opacity: 0 }} animate={{ r: [3, 14], opacity: [0.7, 0] }} transition={{ delay: lineAt + 1.2, duration: 1.4, repeat: Infinity }} />
        )}
      </svg>
    </motion.div>
  )
}

// The "how it is worked out" note as short cards that slide in one by one.
export function HowItWorks({ sim }) {
  const calm = useReducedMotion()
  const full = sim.tp2On && !sim.reduceOn
  const steps = [
    ['Risk per trade', 'lot × stop-loss pips × pip value'],
    ['Reached 2nd TP', full ? `Full lot at every TP: 1:${sim.tp1} + 1:${sim.tp2} added together` : `${sim.tp1Share}% at 1:${sim.tp1}, the rest at 1:${sim.tp2}`],
    ['Reached only 1st TP', full ? `1:${sim.tp1} · untagged targets count as 1st TP` : `${sim.tp1Share}% at 1:${sim.tp1}, the rest at break-even · untagged counts as 1st TP only`],
    ['Stop loss', 'SL entries lose 1R'],
  ]
  return (
    <div className="px-1">
      <div className="grid gap-1.5 sm:grid-cols-4">
        {steps.map(([title, text], i) => (
          <motion.div key={title} initial={{ opacity: 0, x: calm ? 0 : -18 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} whileHover={calm ? undefined : { y: -3 }} transition={{ duration: 0.35, ease: OUT, delay: calm ? 0 : i * 0.1 }} className="rounded-xl border px-2 py-1.5 text-[length:var(--sim-fs-xs)] leading-snug" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 35%, transparent)' }}>
            <div className="font-extrabold">{i + 1}. {title}</div>
            <div className="opacity-70">{text}</div>
          </motion.div>
        ))}
      </div>
      <p className="mt-1 text-[length:var(--sim-fs-2xs)] opacity-65">This is a replay of your log, not a promise of future results.</p>
    </div>
  )
}
