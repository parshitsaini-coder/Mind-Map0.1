import { useId } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowDownAZ, ArrowDownWideNarrow, ChartArea, ChartColumn, ChartLine, Check, Eye, EyeOff, Hash, Layers, ListOrdered, Percent, RotateCcw, ShieldX, Target, TrendingDown, TrendingUp, Trophy } from 'lucide-react'

const SERIES_ICON = { all: Layers, buy: TrendingUp, sell: TrendingDown, profit: Target, sl: ShieldX }
const GROUPS = {
  metric: [['count', 'Trades', Hash], ['share', '% share', Percent], ['rate', 'Win rate', Trophy]],
  type: [['bars', 'Bars', ChartColumn], ['line', 'Line', ChartLine], ['area', 'Area', ChartArea]],
  sort: [['natural', 'Natural', ListOrdered], ['high', 'Highest', ArrowDownWideNarrow], ['az', 'A → Z', ArrowDownAZ]],
}
const SPRING = { type: 'spring', duration: 0.35, bounce: 0.15 }
const EASE = [0.23, 1, 0.32, 1]

const CSS = `
.dfb-btn{position:relative;display:flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:999px;font-size:10.5px;font-weight:800;white-space:nowrap;transition:transform .14s cubic-bezier(.23,1,.32,1),color .18s ease,background-color .18s ease,border-color .18s ease,box-shadow .18s ease}
.dfb-btn:active{transform:scale(.96)}
.dfb-btn:focus-visible{outline:2px solid var(--ta-accent);outline-offset:2px}
.dfb-btn:disabled{opacity:.35;pointer-events:none}
.dfb-btn svg{transition:transform .18s cubic-bezier(.23,1,.32,1)}
@media (hover:hover) and (pointer:fine){.dfb-btn:hover svg{transform:scale(1.15) rotate(-6deg)}.dfb-chip:hover{transform:translateY(-1px)}.dfb-chip:active{transform:scale(.96)}}
@media (prefers-reduced-motion:reduce){.dfb-btn,.dfb-btn svg{transform:none!important}}
`

function Segment({ label, value, onChange, options, calm }) {
  const id = useId()
  return (
    <div role="group" aria-label={label} className="flex rounded-full border p-0.5" style={{ backgroundColor: 'var(--ta-bg)', borderColor: 'rgba(127,127,127,.18)' }}>
      {options.map(([key, text, Icon]) => {
        const on = value === key
        return (
          <button key={key} type="button" aria-pressed={on} onClick={() => onChange(key)} className="dfb-btn" style={{ color: on ? '#fffcf2' : 'var(--ta-ink)' }}>
            {on && <motion.span layoutId={`dfb-${id}`} transition={calm ? { duration: 0 } : SPRING} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)', boxShadow: '0 5px 12px -5px rgba(0,0,0,.5)' }} />}
            <Icon size={12} strokeWidth={2.6} className="relative" />
            <span className="relative">{text}</span>
          </button>
        )
      })}
    </div>
  )
}

export default function DashboardFilterBar({ series, active, available, counts, onToggle, metric, onMetric, type, onType, sort, onSort, hideEmpty, onHideEmpty, onReset }) {
  const calm = useReducedMotion()
  const dirty = metric !== 'count' || type !== 'bars' || sort !== 'natural' || !hideEmpty || [...active].sort().join() !== 'profit,sl'
  const enter = (i) => ({
    initial: calm ? { opacity: 0 } : { opacity: 0, transform: 'translateY(6px)' },
    animate: { opacity: 1, transform: 'translateY(0px)' },
    transition: { duration: 0.25, delay: i * 0.04, ease: EASE },
  })
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
      <style>{CSS}</style>
      <motion.div {...enter(0)} className="flex flex-wrap gap-1.5" role="group" aria-label="Lines to show">
        {series.map((s) => {
          const ok = available(s.id)
          const on = ok && active.includes(s.id)
          const Icon = SERIES_ICON[s.id]
          return (
            <button key={s.id} type="button" aria-pressed={on} disabled={!ok} onClick={() => onToggle(s.id)} className="dfb-btn dfb-chip border" style={{ borderColor: on ? s.color : `${s.color}66`, backgroundColor: on ? s.color : `${s.color}12`, color: on ? '#fff' : 'var(--ta-ink)', boxShadow: on ? `0 6px 14px -7px ${s.color}` : 'none' }}>
              <motion.span key={String(on)} className="flex" initial={calm ? false : { transform: 'scale(.6)', opacity: 0.4 }} animate={{ transform: 'scale(1)', opacity: 1 }} transition={SPRING}>
                {on ? <Check size={12} strokeWidth={3.2} /> : <Icon size={12} strokeWidth={2.6} style={{ color: s.color }} />}
              </motion.span>
              {s.label}
              <span className="rounded-full px-1.5 text-[9px] leading-[15px] tabular-nums" style={{ backgroundColor: on ? 'rgba(255,255,255,.25)' : `${s.color}22` }}>{counts[s.id]?.length ?? 0}</span>
            </button>
          )
        })}
      </motion.div>
      <motion.div {...enter(1)}><Segment label="Metric" value={metric} onChange={onMetric} options={GROUPS.metric} calm={calm} /></motion.div>
      <motion.div {...enter(2)}><Segment label="Chart type" value={type} onChange={onType} options={GROUPS.type} calm={calm} /></motion.div>
      <motion.div {...enter(3)}><Segment label="Sort" value={sort} onChange={onSort} options={GROUPS.sort} calm={calm} /></motion.div>
      <motion.div {...enter(4)} className="flex items-center gap-1.5">
        <button type="button" role="switch" aria-checked={hideEmpty} onClick={() => onHideEmpty(!hideEmpty)} className="dfb-btn" style={{ color: 'var(--ta-ink)' }}>
          {hideEmpty ? <EyeOff size={12} strokeWidth={2.6} /> : <Eye size={12} strokeWidth={2.6} />}
          Hide empty
          <span aria-hidden className="relative h-4 w-7 rounded-full" style={{ backgroundColor: hideEmpty ? 'var(--ta-accent)' : 'rgba(127,127,127,.35)', transition: 'background-color .18s ease' }}>
            <span className="absolute left-0.5 top-0.5 h-3 w-3 rounded-full bg-white shadow" style={{ transform: `translateX(${hideEmpty ? 12 : 0}px)`, transition: calm ? 'none' : 'transform .2s cubic-bezier(.23,1,.32,1)' }} />
          </span>
        </button>
        <AnimatePresence>
          {dirty && (
            <motion.button type="button" onClick={onReset} className="dfb-btn border border-dashed" style={{ color: 'var(--ta-ink)', borderColor: 'var(--ta-accent)' }} initial={{ opacity: 0, scale: calm ? 1 : 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: calm ? 1 : 0.95 }} transition={{ duration: 0.18, ease: EASE }}>
              <RotateCcw size={12} strokeWidth={2.6} /> Reset
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}
