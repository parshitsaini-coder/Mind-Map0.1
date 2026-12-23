import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import {
  ArrowLeftRight, ChevronDown, Coins, Crown, Filter, Plus, Ratio, Scale,
  ShieldX, SquareCheck, Tag, TrendingUp, Trophy, X,
} from 'lucide-react'
import { rowHasOption } from '../../utils/strategyBreakdown'
import { filterCats, passesFilters } from '../../utils/strategySimulation'
import { CountUp } from '../trade-analysis/analysis/primitives'

const EASE = [0.23, 1, 0.32, 1]
const SPRING = { type: 'spring', duration: 0.5, bounce: 0.2 }
const GREEN = 'color-mix(in srgb, #15803d 72%, var(--ta-ink))'
const RED = 'color-mix(in srgb, #b91c1c 72%, var(--ta-ink))'
const LINE = 'color-mix(in srgb, var(--ta-slate) 30%, transparent)'
// The theme's surface can be see-through (Liquid Glass): paint it over a solid base.
const SOLID = 'var(--lg-base, var(--ssv-solid, #ffffff))'
const over = (layer) => ({ backgroundColor: SOLID, backgroundImage: `linear-gradient(${layer}, ${layer})` })
const GLASS = {
  backgroundColor: 'var(--ta-surface)',
  backgroundImage: 'linear-gradient(150deg, var(--lg-sheen, rgba(255,255,255,0.5)) 0%, transparent 42%, transparent 64%, var(--lg-sheen, rgba(255,255,255,0.3)) 100%)',
  borderColor: 'var(--lg-rim, rgba(255,255,255,0.9))',
  boxShadow: 'inset 0 1px 0 var(--lg-spec, #fff), 0 14px 26px -16px rgba(20,30,50,0.55), 0 2px 6px -3px rgba(20,30,50,0.2)',
}
const tint = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`

const CSS = `
@keyframes ps-shine { from { transform: translateX(-120%) } to { transform: translateX(320%) } }
@keyframes ps-float { 0%, 100% { transform: translateY(0) rotate(-6deg) } 50% { transform: translateY(-2px) rotate(6deg) } }
.ps-shine { animation: ps-shine .9s cubic-bezier(.77,0,.175,1) var(--d, .5s) 1 both }
.ps-float { animation: ps-float 2.6s ease-in-out infinite }
.ps-card { transition: transform .2s cubic-bezier(.23,1,.32,1) }
.ps-row { border-radius: 8px; transition: background-color .15s ease }
@media (hover: hover) and (pointer: fine) {
  .ps-card:hover { transform: translateY(-2px) }
  .ps-row:hover { background-color: color-mix(in srgb, var(--ta-slate) 14%, transparent) }
}
@media (prefers-reduced-motion: reduce) { .ps-shine, .ps-float { animation: none; opacity: 0 } .ps-float { opacity: 1 } .ps-card:hover { transform: none } }
`

const iconFor = (cat) => {
  const label = String(cat.label).toLowerCase()
  if (cat.type === 'buysell') return ArrowLeftRight
  if (label.includes('pair')) return Coins
  if (label.includes('rrr') || label.includes('risk')) return Ratio
  if (cat.type === 'checkbox') return SquareCheck
  return Tag
}

function OptionRow({ o, rank, color, delay }) {
  const top = rank === 0 && o.count > 0
  const bar = o.color || color
  return (
    <div className="ps-row px-1 py-[3px]" style={{ opacity: o.count ? 1 : 0.55, backgroundColor: top ? tint(color, 9) : undefined }}>
      <div className="flex items-center gap-1 text-[10px] font-semibold tabular-nums sm:gap-1.5 sm:text-[11px]">
        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-extrabold" style={top ? { backgroundColor: color, color: '#fffcf2' } : { backgroundColor: tint('var(--ta-slate)', 16) }}>
          {top ? (
            <motion.span initial={{ opacity: 0, transform: 'scale(0.5) rotate(-40deg)' }} animate={{ opacity: 1, transform: 'scale(1) rotate(0deg)' }} transition={{ ...SPRING, delay: delay + 0.2 }} className="flex">
              <Crown size={9} strokeWidth={2.6} />
            </motion.span>
          ) : rank + 1}
        </span>
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: bar, boxShadow: `0 0 0 2px ${tint(bar, 22)}` }} />
        <span className="min-w-0 flex-1 truncate" title={o.label}>{o.label}</span>
        <span className="opacity-70">{o.count}</span>
        <span className="w-9 text-right font-extrabold" style={{ color: top ? color : undefined }}>{o.share.toFixed(0)}%</span>
      </div>
      <div className="ml-5 mt-[2px] h-[5px] overflow-hidden rounded-full sm:ml-[22px]" style={{ backgroundColor: LINE }}>
        <motion.div
          className="relative h-full w-full origin-left overflow-hidden rounded-full"
          initial={{ transform: 'scaleX(0)' }}
          animate={{ transform: `scaleX(${o.share / 100})` }}
          transition={{ duration: 0.6, ease: EASE, delay }}
          style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${bar} 65%, #fff), ${bar})` }}
        >
          {top && <span className="ps-shine absolute inset-y-0 left-0 w-1/3" style={{ '--d': `${delay + 0.6}s`, background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.85), transparent)' }} />}
        </motion.div>
      </div>
    </div>
  )
}

function Section({ cat, opts, color, index }) {
  const [showAll, setShowAll] = useState(false)
  const Icon = iconFor(cat)
  const used = opts.filter((o) => o.count)
  const zero = opts.length - used.length
  const shown = showAll ? opts : used
  const delay = 0.12 + Math.min(index, 5) * 0.05
  return (
    <motion.section
      initial={{ opacity: 0, transform: 'translateY(12px) scale(0.97)' }}
      animate={{ opacity: 1, transform: 'translateY(0px) scale(1)' }}
      transition={{ duration: 0.3, ease: EASE, delay }}
      className="mb-2"
    >
      <div className="ps-card rounded-2xl border px-1.5 py-1.5 sm:px-2.5" style={GLASS}>
        <div className="mb-1 flex items-center gap-1.5 px-0.5 pb-1 text-[11px] font-extrabold" style={{ borderBottom: `1px solid ${LINE}` }}>
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: tint(color, 14), color }}>
            <Icon size={11} strokeWidth={2.4} />
          </span>
          <span className="min-w-0 flex-1 truncate">{cat.label}</span>
        </div>
        {shown.map((o, i) => (
          <OptionRow key={o.key} o={o} rank={i} color={color} delay={delay + 0.05 + Math.min(i, 6) * 0.04} />
        ))}
        {!used.length && !showAll && <p className="px-1 py-0.5 text-[10px] font-semibold opacity-60">No data yet</p>}
        {zero > 0 && (
          <button type="button" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} className="mt-0.5 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold opacity-70 active:scale-95">
            <motion.span animate={{ rotate: showAll ? 180 : 0 }} transition={SPRING} className="flex"><ChevronDown size={10} /></motion.span>
            {showAll ? 'Hide' : `${zero} with 0`}
          </button>
        )}
      </div>
    </motion.section>
  )
}

// One side (Profit or SL): every category, its options ranked by share of this side's trades, biggest first.
function Side({ title, Icon, color, rows, cats }) {
  const total = rows.length
  const sections = cats.map((cat) => {
    const opts = cat.options
      .map((o) => {
        const count = rows.filter((r) => rowHasOption(r, cat, o.key)).length
        return { ...o, count, share: total ? (count / total) * 100 : 0 }
      })
      .sort((a, b) => b.share - a.share || a.label.localeCompare(b.label))
    return { cat, opts }
  })
  return (
    <div className="flex min-h-0 min-w-0 flex-col">
      <div className="relative mb-2 flex items-center gap-2 overflow-hidden rounded-2xl border px-2 py-2 sm:px-3" style={{ ...GLASS, borderTop: `3px solid ${color}` }}>
        <motion.span initial={{ opacity: 0, transform: 'scale(0.6) rotate(-25deg)' }} animate={{ opacity: 1, transform: 'scale(1) rotate(0deg)' }} transition={SPRING} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl sm:h-8 sm:w-8" style={{ backgroundColor: color, color: '#fffcf2', boxShadow: `0 6px 14px -6px ${color}` }}>
          <Icon size={15} strokeWidth={2.4} />
        </motion.span>
        <span className="text-[14px] font-extrabold" style={{ color }}>{title}</span>
        <span className="ml-auto flex items-baseline gap-1 tabular-nums">
          <span className="text-[18px] font-extrabold leading-none"><CountUp value={total} duration={0.6} /></span>
          <span className="text-[10px] font-bold opacity-70">trade{total === 1 ? '' : 's'}</span>
        </span>
      </div>
      <div className="ta-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 pb-6 pt-0.5" style={{ scrollbarGutter: 'stable' }}>
        {total === 0 ? (
          <p className="py-6 text-center text-[11px] opacity-70">No {title.toLowerCase()} trades{' '}in this view.</p>
        ) : (
          sections.map(({ cat, opts }, i) => <Section key={cat.fieldId} cat={cat} opts={opts} color={color} index={i} />)
        )}
      </div>
    </div>
  )
}

// Profit and SL pulling against each other: one bar, split by their shares.
function VersusBar({ wins, losses }) {
  const decided = wins + losses
  const winPct = decided ? Math.round((wins / decided) * 100) : 0
  const lossPct = decided ? 100 - winPct : 0
  return (
    <div className="shrink-0 px-2.5 pt-2.5">
      <div className="rounded-2xl border px-3 py-2" style={GLASS}>
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-extrabold tabular-nums">
          <span className="flex items-center gap-1" style={{ color: GREEN }}><Trophy size={12} className="ps-float" /> <span>Win <CountUp value={winPct} duration={0.8} />%</span></span>
          <span className="text-[9.5px] font-bold opacity-60">{decided} decided</span>
          <span className="flex items-center gap-1" style={{ color: RED }}><span>SL <CountUp value={lossPct} duration={0.8} />%</span> <ShieldX size={12} /></span>
        </div>
        <div role="img" aria-label={`Win ${winPct}%, SL ${lossPct}%`} className="relative h-2.5 overflow-hidden rounded-full" style={{ backgroundColor: decided ? RED : LINE }}>
          <motion.div className="absolute inset-0 origin-left overflow-hidden" initial={{ transform: 'scaleX(0.5)' }} animate={{ transform: `scaleX(${winPct / 100})` }} transition={{ type: 'spring', duration: 0.8, bounce: 0.2 }} style={{ backgroundColor: GREEN }}>
            <span className="ps-shine absolute inset-y-0 left-0 w-1/3" style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.7), transparent)' }} />
          </motion.div>
        </div>
      </div>
    </div>
  )
}

// Full-screen popup: winning trades on one side, SL trades on the other, options ranked by % with your own filters.
export default function ProfitSlPopup({ strategy, rows, result, scopeLabel, onClose }) {
  const [filters, setFilters] = useState({})
  const [panel, setPanel] = useState(false)
  const closeRef = useRef(null)
  const closeFn = useRef(onClose)
  useEffect(() => {
    closeFn.current = onClose
  })
  useEffect(() => {
    closeRef.current?.focus()
    // Capture phase: Esc closes only this popup, not the Deep analysis window underneath.
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      closeFn.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const cats = useMemo(() => filterCats(strategy), [strategy])
  const filtered = useMemo(() => rows.filter((r) => passesFilters(r, cats, filters)), [rows, cats, filters])
  const profit = useMemo(() => filtered.filter((r) => result(r) === 'win'), [filtered, result])
  const sl = useMemo(() => filtered.filter((r) => result(r) === 'loss'), [filtered, result])
  const active = cats.flatMap((c) => (filters[c.fieldId] || []).map((k) => ({ cat: c, opt: c.options.find((o) => o.key === k) }))).filter((a) => a.opt)
  const toggle = (fieldId, key) =>
    setFilters((f) => {
      const cur = f[fieldId] || []
      return { ...f, [fieldId]: cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key] }
    })

  return (
    <MotionConfig reducedMotion="user">
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.24, ease: EASE }}
      role="dialog"
      aria-modal="true"
      aria-label="Profit and SL breakdown"
      className="fixed inset-0 z-[260] flex flex-col overflow-hidden"
      style={{ ...over('var(--ta-bg)'), color: 'var(--ta-ink)' }}
    >
      <style>{CSS}</style>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2" style={{ ...over('var(--ta-surface)'), borderColor: LINE }}>
        <motion.span initial={{ rotate: -35 }} animate={{ rotate: 0 }} transition={{ type: 'spring', duration: 1, bounce: 0.55 }} className="flex h-7 w-7 items-center justify-center rounded-xl" style={{ backgroundColor: tint('var(--ta-accent)', 14), color: 'var(--ta-accent)' }}>
          <Scale size={15} />
        </motion.span>
        <h3 className="text-[13px] font-extrabold sm:text-[14px]">Profit vs SL</h3>
        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: tint('var(--ta-slate)', 16) }}>{scopeLabel}</span>
        <button type="button" aria-pressed={panel} onClick={() => setPanel((p) => !p)} className="ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold" style={{ backgroundColor: panel || active.length ? 'var(--ta-accent)' : 'var(--ta-bg)', color: panel || active.length ? '#fffcf2' : 'var(--ta-ink)' }}>
          <Filter size={11} /> Filter
          {active.length > 0 && (
            <motion.span key={active.length} initial={{ opacity: 0, transform: 'scale(0.6)' }} animate={{ opacity: 1, transform: 'scale(1)' }} transition={SPRING} className="flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[8px] font-extrabold" style={{ backgroundColor: '#fffcf2', color: '#161a2b' }}>
              {active.length}
            </motion.span>
          )}
        </button>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-black/10 active:scale-90"><X size={14} /></button>
      </div>

      <AnimatePresence initial={false}>
      {(panel || active.length > 0) && (
        <motion.div key="filters" initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} exit={{ opacity: 0, transform: 'translateY(-8px)' }} transition={{ duration: 0.2, ease: EASE }} className="shrink-0 border-b px-3 py-2" style={{ borderColor: LINE }}>
          {active.length > 0 && (
            <div className="mb-1.5 flex flex-wrap items-center gap-1">
              {active.map(({ cat, opt }) => (
                <button key={cat.fieldId + opt.key} type="button" onClick={() => toggle(cat.fieldId, opt.key)} className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: opt.color || 'var(--ta-accent)', color: '#fff' }}>
                  {cat.label}: {opt.label} <X size={9} />
                </button>
              ))}
              <button type="button" onClick={() => setFilters({})} className="rounded-full px-2 py-0.5 text-[10px] font-bold underline">Clear all</button>
              <span className="ml-auto text-[10px] font-semibold opacity-70">{filtered.length} of {rows.length} trades used</span>
            </div>
          )}
          {panel && (
            <div className="ta-scroll flex max-h-[38vh] flex-col gap-2 overflow-y-auto">
              {cats.length === 0 && <p className="text-[11px] opacity-70">No select / checkbox columns to filter by yet.</p>}
              {cats.map((cat) => (
                <div key={cat.fieldId}>
                  <div className="mb-0.5 text-[10px] font-extrabold opacity-80">{cat.label}</div>
                  <div className="flex flex-wrap gap-1">
                    {cat.options.map((o) => {
                      const on = (filters[cat.fieldId] || []).includes(o.key)
                      return (
                        <button key={o.key} type="button" aria-pressed={on} onClick={() => toggle(cat.fieldId, o.key)} className="flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-bold" style={{ borderColor: o.color || LINE, backgroundColor: on ? o.color || 'var(--ta-accent)' : 'transparent', color: on ? '#fff' : 'var(--ta-ink)' }}>
                          {!on && <Plus size={9} />}{o.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
              <p className="text-[9.5px] opacity-60">Options in one category are OR-ed, different categories are AND-ed. Both sides use the same filter.</p>
            </div>
          )}
        </motion.div>
      )}
      </AnimatePresence>

      <VersusBar wins={profit.length} losses={sl.length} />

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 px-2.5 pt-2 sm:gap-3">
        <Side title="Profit" Icon={TrendingUp} color={GREEN} rows={profit} cats={cats} />
        <Side title="SL" Icon={ShieldX} color={RED} rows={sl} cats={cats} />
      </div>
    </motion.div>
    </MotionConfig>
  )
}
