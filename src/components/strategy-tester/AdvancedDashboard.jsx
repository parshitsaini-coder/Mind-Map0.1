import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion, useScroll, useSpring } from 'framer-motion'
import { ChevronLeft, ChevronRight, LayoutDashboard, X } from 'lucide-react'
import { categoriesOf, rowHasOption } from '../../utils/strategyBreakdown'
import { CountNum, DonutChart, GroupedChart, HeatTable } from './dashboardCharts'

const GOOD = '#16a34a'
const BAD = '#dc2626'

const EASE = [0.16, 1, 0.3, 1]
const OUT = [0.23, 1, 0.32, 1] // strong ease-out for entrances
const SPRING = { type: 'spring', stiffness: 520, damping: 40 } // critically damped: no wobble
const LINE = 'color-mix(in srgb, var(--ta-slate) 30%, transparent)'
const GLASS = {
  backgroundColor: 'var(--ta-surface)',
  backgroundImage: 'linear-gradient(150deg, var(--lg-sheen, rgba(255,255,255,0.5)) 0%, transparent 42%, transparent 64%, var(--lg-sheen, rgba(255,255,255,0.3)) 100%)',
  borderColor: 'var(--lg-rim, rgba(255,255,255,0.9))',
  boxShadow: 'inset 0 1px 0 var(--lg-spec, #fff), 0 14px 26px -16px rgba(20,30,50,0.55), 0 2px 6px -3px rgba(20,30,50,0.2)',
}
// Series keep one colour everywhere. Buy / Sell are blue / orange so they never read as profit / loss.
const SERIES = [
  { id: 'all', label: 'All', color: '#64748b' },
  { id: 'buy', label: 'Buy', color: '#2563eb' },
  { id: 'sell', label: 'Sell', color: '#ea580c' },
  { id: 'profit', label: 'Profit (Target)', short: 'Profit', color: '#16a34a' },
  { id: 'sl', label: 'SL', color: '#dc2626' },
]
const METRICS = [['count', 'Trades'], ['share', '% share'], ['rate', 'Win rate']]
const SORTS = [['natural', 'Natural order'], ['high', 'Highest first'], ['az', 'A → Z']]
const PALETTE = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#0891b2', '#db2777', '#ca8a04', '#64748b']

const RATE_FMT = Object.assign((v, axis) => (axis ? `${Math.round(v)}%` : pct(v)), { isCount: false })
const pct = (n) => (n == null ? '–' : `${Math.round(n) || 0}%`)
// Net win rate: win % minus SL %. Below zero means more SL than Target.
const netRate = (w, l) => (w + l ? ((w - l) / (w + l)) * 100 : null)
const timeMin = (label) => {
  const m = /^\s*(\d{1,2}):(\d{2})\s*([ap]m)?\s*$/i.exec(label || '')
  if (!m) return null
  let h = Number(m[1]) % 12
  if (/^p/i.test(m[3] || '')) h += 12
  else if (!m[3]) h = Number(m[1])
  return h * 60 + Number(m[2])
}

// Segmented control: the accent pill slides to the chosen option.
function Seg({ value, onChange, options, label }) {
  const id = useId()
  return (
    <div role="group" aria-label={label} className="flex rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
      {options.map(([k, text]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className="relative whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold active:scale-95" style={{ color: value === k ? '#fffcf2' : 'var(--ta-ink)', transition: 'color .15s ease, transform .12s ease-out' }}>
          {value === k && <motion.span layoutId={`seg-${id}`} transition={SPRING} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)' }} />}
          <span className="relative">{text}</span>
        </button>
      ))}
    </div>
  )
}

function Panel({ title, sub, children, className = '', root, delay = 0 }) {
  const calm = useReducedMotion()
  return (
    <motion.section initial={calm ? { opacity: 0 } : { opacity: 0, y: 22, scale: 0.985 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: true, amount: 0.12, root }} transition={{ duration: 0.5, ease: OUT, delay }} className={`min-w-0 rounded-2xl border p-3 ${className}`} style={GLASS}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h4 className="text-[12px] font-extrabold">{title}</h4>
        {sub && <span className="text-[10px] font-semibold opacity-65">{sub}</span>}
      </div>
      {children}
    </motion.section>
  )
}

function Kpi({ label, value, sub, color, i = 0, num, suffix }) {
  const calm = useReducedMotion()
  return (
    <motion.div initial={{ opacity: 0, y: calm ? 0 : 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: OUT, delay: calm ? 0 : 0.05 + i * 0.055 }} className="min-w-0 rounded-2xl border px-3 py-2" style={{ ...GLASS, borderTop: `3px solid ${color || 'var(--ta-ink)'}` }}>
      <div className="truncate text-[9.5px] font-extrabold uppercase tracking-wide opacity-65">{label}</div>
      <div className="relative h-[21px] overflow-hidden">
        <motion.div key={String(num ?? value)} initial={{ y: calm ? 0 : 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35, ease: OUT }} className="truncate text-[16px] font-extrabold leading-tight" title={String(value)}>
          {num != null ? <CountNum value={num} suffix={suffix} /> : value}
        </motion.div>
      </div>
      <div className="truncate text-[10px] font-semibold opacity-70">{sub}</div>
    </motion.div>
  )
}

// Full-screen dashboard. Pick ONE category (Time, Session, Pair ...) and every chart redraws for it,
// with Buy / Sell / Profit / SL switched on and off as lines or bars.
export default function AdvancedDashboard({ strategy, rowsMonth, rowsAll, result, monthLabel, onStepMonth, initialScope = 'month', onClose }) {
  const [scope, setScope] = useState(initialScope)
  const rows = scope === 'month' ? rowsMonth : rowsAll
  // An arrow always lands on the month view, also when "All months" was open.
  const goMonth = (by) => {
    setScope('month')
    onStepMonth(by)
  }
  const scrollRef = useRef(null)
  const { scrollYProgress } = useScroll({ container: scrollRef })
  const bar = useSpring(scrollYProgress, { stiffness: 220, damping: 34, mass: 0.4 })
  const catPill = useId()
  const calm = useReducedMotion()
  const cats = useMemo(() => categoriesOf(strategy).filter((c) => c.type !== 'buysell' && c.type !== 'sltarget' && c.type !== 'outcome'), [strategy])
  const bsCat = useMemo(() => categoriesOf(strategy).find((c) => c.type === 'buysell') || null, [strategy])
  const firstTime = cats.find((c) => /time/i.test(c.label))
  const [catId, setCatId] = useState(() => (firstTime || cats[0])?.fieldId || null)
  const [active, setActive] = useState(['profit', 'sl'])
  const [metric, setMetric] = useState('count')
  const [type, setType] = useState('bars')
  const [sortBy, setSortBy] = useState('natural')
  const [hideEmpty, setHideEmpty] = useState(true)
  const closeRef = useRef(null)
  const closeFn = useRef(onClose)
  useEffect(() => {
    closeFn.current = onClose
  })
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      closeFn.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const cat = cats.find((c) => c.fieldId === catId) || null
  const sets = useMemo(() => ({
    all: rows,
    buy: bsCat ? rows.filter((r) => rowHasOption(r, bsCat, 'buy')) : [],
    sell: bsCat ? rows.filter((r) => rowHasOption(r, bsCat, 'sell')) : [],
    profit: rows.filter((r) => result(r) === 'win'),
    sl: rows.filter((r) => result(r) === 'loss'),
  }), [rows, bsCat, result])
  const available = (id) => (id === 'buy' || id === 'sell' ? !!bsCat : true) && !(metric === 'rate' && (id === 'profit' || id === 'sl'))
  const shown = SERIES.filter((s) => active.includes(s.id) && available(s.id))
  const toggle = (id) => setActive((a) => (a.includes(id) ? (a.length > 1 ? a.filter((x) => x !== id) : a) : [...a, id]))

  const model = useMemo(() => {
    if (!cat) return []
    let items = cat.options.map((o) => {
      const per = {}
      for (const s of SERIES) {
        const sub = sets[s.id].filter((r) => rowHasOption(r, cat, o.key))
        const w = sub.filter((r) => result(r) === 'win').length
        const l = sub.filter((r) => result(r) === 'loss').length
        per[s.id] = { count: sub.length, wins: w, losses: l, rate: netRate(w, l), share: sets[s.id].length ? (sub.length / sets[s.id].length) * 100 : 0 }
      }
      return { key: o.key, label: o.label, color: o.color, per }
    })
    if (hideEmpty) items = items.filter((it) => it.per.all.count > 0)
    const val = (it) => Math.max(...shown.map((s) => (metric === 'rate' ? it.per[s.id].rate : metric === 'share' ? it.per[s.id].share : it.per[s.id].count) ?? -Infinity))
    if (sortBy === 'az') items = [...items].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
    else if (sortBy === 'high') items = [...items].sort((a, b) => val(b) - val(a))
    else if (items.length && items.every((it) => timeMin(it.label) != null)) items = [...items].sort((a, b) => timeMin(a.label) - timeMin(b.label))
    return items
  }, [cat, sets, result, hideEmpty, sortBy, metric, shown])

  const mainItems = model.map((it) => ({
    key: it.key,
    label: it.label,
    v: Object.fromEntries(shown.map((s) => [s.id, metric === 'rate' ? it.per[s.id].rate : metric === 'share' ? it.per[s.id].share : it.per[s.id].count])),
    n: metric === 'count' ? undefined : Object.fromEntries(shown.map((s) => [s.id, it.per[s.id].count])),
  }))
  const fmtMain = Object.assign((v, axis) => (metric === 'count' ? (axis ? String(Math.round(v)) : String(v)) : axis ? `${Math.round(v)}%` : pct(v)), { isCount: metric === 'count' })
  const rateSeries = SERIES.filter((s) => ['all', 'buy', 'sell'].includes(s.id) && available(s.id) && (active.includes(s.id) || (s.id === 'all' && !active.some((a) => ['buy', 'sell'].includes(a)))))
  const rateItems = model.map((it) => ({ key: it.key, label: it.label, v: Object.fromEntries(rateSeries.map((s) => [s.id, it.per[s.id].rate])), n: Object.fromEntries(rateSeries.map((s) => [s.id, it.per[s.id].wins + it.per[s.id].losses])) }))
  const donutSeries = shown[0] || SERIES[0]
  const sorted = [...model].sort((a, b) => b.per[donutSeries.id].count - a.per[donutSeries.id].count).filter((it) => it.per[donutSeries.id].count > 0)
  const slices = sorted.slice(0, 7).map((it, i) => ({ label: it.label, value: it.per[donutSeries.id].count, color: PALETTE[i] }))
  const rest = sorted.slice(7).reduce((a, it) => a + it.per[donutSeries.id].count, 0)
  if (rest) slices.push({ label: 'Others', value: rest, color: '#94a3b8' })

  const top = (id) => model.reduce((m, it) => (it.per[id].count > (m?.per[id].count ?? 0) ? it : m), null)
  const rated = model.filter((it) => it.per.all.wins + it.per.all.losses >= Math.min(3, Math.max(1, Math.floor(rows.length / 10)) + 1))
  const bestRate = rated.reduce((m, it) => (m == null || it.per.all.rate > m.per.all.rate ? it : m), null)
  const worstRate = rated.reduce((m, it) => (m == null || it.per.all.rate < m.per.all.rate ? it : m), null)
  const tp = top('profit')
  const ts = top('sl')
  const allRate = netRate(sets.profit.length, sets.sl.length)

  
  return (
    <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.14 } }} transition={{ duration: 0.24, ease: EASE }} role="dialog" aria-modal="true" aria-label="Advanced dashboard" className="fixed inset-0 z-[260] flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}>
      <div className="relative flex shrink-0 items-center gap-2 border-b px-3 py-2" style={{ backgroundColor: 'var(--ta-surface)', borderColor: LINE }}>
        <LayoutDashboard size={14} style={{ color: 'var(--ta-accent)' }} />
        <h3 className="min-w-0 truncate text-[13px] font-extrabold sm:text-[14px]">Advanced dashboard</h3>
        <span className="hidden text-[10px] font-bold opacity-70 sm:inline">{rows.length} trades</span>
        <div className="ml-auto flex items-center gap-0.5">
          <button type="button" onClick={() => goMonth(-1)} aria-label="Previous month" title="Previous month" className="rounded-full p-1 hover:bg-black/10 active:scale-90"><ChevronLeft size={14} /></button>
          <Seg label="Period" value={scope} onChange={setScope} options={[['month', monthLabel], ['all', 'All months']]} />
          <button type="button" onClick={() => goMonth(1)} aria-label="Next month" title="Next month" className="rounded-full p-1 hover:bg-black/10 active:scale-90"><ChevronRight size={14} /></button>
        </div>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-black/10 active:scale-90"><X size={14} /></button>
        <motion.div aria-hidden className="absolute inset-x-0 bottom-[-1px] h-[2px] origin-left" style={{ scaleX: bar, backgroundColor: 'var(--ta-accent)' }} />
      </div>

      <div className="shrink-0 space-y-2 border-b px-3 py-2" style={{ borderColor: LINE }}>
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-[10px] font-extrabold uppercase opacity-65">Category</span>
          <div className="ta-scroll flex min-w-0 gap-1 overflow-x-auto pb-0.5" role="group" aria-label="Category (one at a time)">
            {cats.map((c) => (
              <button key={c.fieldId} type="button" aria-pressed={c.fieldId === catId} onClick={() => setCatId(c.fieldId)} className="relative whitespace-nowrap rounded-full border px-2.5 py-1 text-[10.5px] font-bold active:scale-95" style={{ borderColor: LINE, color: c.fieldId === catId ? '#fffcf2' : 'var(--ta-ink)', transition: 'color .15s ease, transform .12s ease-out' }}>
                {c.fieldId === catId && <motion.span layoutId={`cat-${catPill}`} transition={SPRING} className="absolute -inset-px rounded-full" style={{ backgroundColor: 'var(--ta-accent)' }} />}
                <span className="relative">{c.label}</span>
              </button>
            ))}
            {cats.length === 0 && <span className="text-[11px] opacity-65">Add a Select / Time column to the strategy to chart it here.</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div className="flex flex-wrap gap-1" role="group" aria-label="Lines to show">
            {SERIES.map((s) => {
              const on = active.includes(s.id) && available(s.id)
              return (
                <button key={s.id} type="button" aria-pressed={on} disabled={!available(s.id)} onClick={() => toggle(s.id)} className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold active:scale-95 disabled:opacity-35" style={{ borderColor: s.color, backgroundColor: on ? s.color : 'transparent', color: on ? '#fff' : 'var(--ta-ink)', transition: 'background-color .2s ease, color .2s ease, transform .12s ease-out' }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: on ? '#fff' : s.color }} />{s.label}
                </button>
              )
            })}
          </div>
          <Seg label="Metric" value={metric} onChange={setMetric} options={METRICS} />
          <Seg label="Chart type" value={type} onChange={setType} options={[['bars', 'Bars'], ['line', 'Line'], ['area', 'Area']]} />
          <Seg label="Sort" value={sortBy} onChange={setSortBy} options={SORTS} />
          <label className="flex items-center gap-1 text-[10.5px] font-bold"><input type="checkbox" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} /> Hide empty</label>
        </div>
      </div>

      <div ref={scrollRef} className="ta-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-8 pt-3" style={{ scrollbarGutter: 'stable', scrollBehavior: calm ? 'auto' : 'smooth', WebkitOverflowScrolling: 'touch' }}>
        {!cat ? (
          <p className="py-10 text-center text-[12px] opacity-70">This strategy has no category columns to chart.</p>
        ) : (
          <div className="mx-auto max-w-[1400px] space-y-3">
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-6">
              <Kpi i={0} label="Trades" value={rows.length} num={rows.length} sub={`${sets.profit.length} profit · ${sets.sl.length} SL`} />
              <Kpi i={1} label="Win rate" value={pct(allRate)} num={allRate == null ? undefined : allRate} suffix="%" sub="(Target − SL) ÷ (Target + SL)" color={allRate != null && allRate >= 0 ? '#16a34a' : '#dc2626'} />
              <Kpi i={2} label={`Top profit ${cat.label}`} value={tp?.label ?? '–'} sub={tp ? `${tp.per.profit.count} wins · ${pct(tp.per.profit.share)} of profit` : ''} color="#16a34a" />
              <Kpi i={3} label={`Top SL ${cat.label}`} value={ts?.label ?? '–'} sub={ts ? `${ts.per.sl.count} SL · ${pct(ts.per.sl.share)} of SL` : ''} color="#dc2626" />
              <Kpi i={4} label="Best win rate" value={bestRate?.label ?? '–'} sub={bestRate ? `${pct(bestRate.per.all.rate)} of ${bestRate.per.all.wins + bestRate.per.all.losses} trades` : 'not enough trades'} color="#16a34a" />
              <Kpi i={5} label="Worst win rate" value={worstRate?.label ?? '–'} sub={worstRate ? `${pct(worstRate.per.all.rate)} of ${worstRate.per.all.wins + worstRate.per.all.losses} trades` : 'not enough trades'} color="#dc2626" />
            </div>

            <Panel root={scrollRef} title={`${cat.label}: ${METRICS.find((m) => m[0] === metric)[1]}`} sub={shown.map((s) => s.short || s.label).join(' · ')}>
              <GroupedChart items={mainItems} series={shown} fmt={fmtMain} type={type} yMax={metric === 'rate' ? 100 : null} yMin={metric === 'rate' ? -100 : 0} colorOf={metric === 'rate' && shown.length === 1 ? (v) => (v >= 0 ? GOOD : BAD) : undefined} />
            </Panel>

            <div className="grid gap-3 lg:grid-cols-2">
              <Panel root={scrollRef} title={`Win rate by ${cat.label}`} sub="below 0 = more SL than Target">
                <GroupedChart items={rateItems} series={rateSeries} fmt={RATE_FMT} type="bars" yMax={100} yMin={-100} height={260} colorOf={rateSeries.length === 1 ? (v) => (v >= 0 ? GOOD : BAD) : undefined} />
              </Panel>
              <Panel root={scrollRef} delay={0.08} title={`Share of ${donutSeries.short || donutSeries.label} by ${cat.label}`} sub="first selected line">
                <DonutChart slices={slices} />
              </Panel>
            </div>

            <Panel root={scrollRef} title={`${cat.label} table`} sub="ringed = column leader">
              <HeatTable model={model} series={SERIES} label={cat.label} scrollRoot={scrollRef} />
            </Panel>
          </div>
        )}
      </div>
    </motion.div>
  )
}
