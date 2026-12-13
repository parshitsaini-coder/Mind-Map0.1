import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { LayoutDashboard, X } from 'lucide-react'
import { categoriesOf, rowHasOption } from '../../utils/strategyBreakdown'

const EASE = [0.16, 1, 0.3, 1]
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

const pct = (n) => (n == null ? '–' : `${n.toFixed(0)}%`)
const timeMin = (label) => {
  const m = /^\s*(\d{1,2}):(\d{2})\s*([ap]m)?\s*$/i.exec(label || '')
  if (!m) return null
  let h = Number(m[1]) % 12
  if (/^p/i.test(m[3] || '')) h += 12
  else if (!m[3]) h = Number(m[1])
  return h * 60 + Number(m[2])
}

function Seg({ value, onChange, options, label }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className="whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold" style={{ backgroundColor: value === id ? 'var(--ta-accent)' : 'transparent', color: value === id ? '#fffcf2' : 'var(--ta-ink)' }}>
          {text}
        </button>
      ))}
    </div>
  )
}

function Panel({ title, sub, children, className = '' }) {
  return (
    <section className={`min-w-0 rounded-2xl border p-3 ${className}`} style={GLASS}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h4 className="text-[12px] font-extrabold">{title}</h4>
        {sub && <span className="text-[10px] font-semibold opacity-65">{sub}</span>}
      </div>
      {children}
    </section>
  )
}

// Grouped bars, lines or areas: one group per option, one mark per series.
function Chart({ items, series, fmt, type, yMax, ref50 }) {
  const [hover, setHover] = useState(null)
  const [avail, setAvail] = useState(600)
  const box = useRef(null)
  useEffect(() => {
    const el = box.current
    if (!el) return undefined
    const ro = new ResizeObserver(() => setAvail(el.clientWidth))
    ro.observe(el)
    setAvail(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const n = items.length
  const H = 240
  const P = { l: 38, r: 10, t: 12, b: n > 8 ? 62 : 34 }
  // Fill the card when there is room, scroll sideways when there are many options.
  const groupW = Math.min(110, Math.max(series.length * 15 + 14, (avail - P.l - P.r) / Math.max(1, n)))
  const W = P.l + P.r + n * groupW
  const ih = H - P.t - P.b
  const rawMax = yMax || Math.max(1, ...items.flatMap((it) => series.map((s) => it.v[s.id] || 0)))
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((x) => x * 4 >= rawMax) || Math.ceil(rawMax / 4)
  const max = yMax || step * 4
  const y = (v) => P.t + ih - (Math.max(0, v) / max) * ih
  const cx = (i) => P.l + i * groupW + groupW / 2
  const bw = Math.min(26, (groupW - 12) / Math.max(1, series.length))
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max)
  if (!n) return <p className="py-8 text-center text-[11px] opacity-65">Nothing to draw for this view.</p>
  const hi = hover != null ? items[hover] : null
  return (
    <div>
      <div className="mb-1 min-h-[18px] text-[10.5px] font-bold tabular-nums">
        {hi ? (
          <>
            <span className="mr-1.5">{hi.label}</span>
            {series.map((s) => (
              <span key={s.id} className="mr-2" style={{ color: s.color }}>{s.short || s.label}: {hi.v[s.id] == null ? '–' : fmt(hi.v[s.id])}{hi.n?.[s.id] != null ? ` (${hi.n[s.id]})` : ''}</span>
            ))}
          </>
        ) : (
          <span className="opacity-55">Hover or tap a column for the numbers</span>
        )}
      </div>
      <div ref={box} className="ta-scroll overflow-x-auto">
        <svg width={Math.max(W, avail)} height={H} role="img" aria-label="Chart" style={{ display: 'block' }}>
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke={LINE} strokeWidth="1" strokeDasharray={i ? '3 3' : ''} />
              <text x={P.l - 5} y={y(t) + 3} textAnchor="end" fontSize="9" fill="currentColor" opacity="0.65">{fmt(t, true)}</text>
            </g>
          ))}
          {ref50 != null && <line x1={P.l} x2={W - P.r} y1={y(ref50)} y2={y(ref50)} stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="5 3" />}
          {type !== 'bars' &&
            series.map((s) => {
              const pts = items.map((it, i) => (it.v[s.id] == null ? null : [cx(i), y(it.v[s.id])]))
              const segs = []
              let cur = []
              for (const p of pts) { if (p) cur.push(p); else if (cur.length) { segs.push(cur); cur = [] } }
              if (cur.length) segs.push(cur)
              return (
                <g key={s.id}>
                  {segs.map((sg, k) => (
                    <g key={k}>
                      {type === 'area' && sg.length > 1 && <polygon points={`${sg[0][0]},${y(0)} ${sg.map((p) => p.join(',')).join(' ')} ${sg[sg.length - 1][0]},${y(0)}`} fill={s.color} opacity="0.16" />}
                      <polyline points={sg.map((p) => p.join(',')).join(' ')} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
                    </g>
                  ))}
                  {pts.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r={hover === i ? 4 : 2.6} fill={s.color} />)}
                </g>
              )
            })}
          {items.map((it, i) => (
            <g key={it.key}>
              {hover === i && <rect x={P.l + i * groupW} y={P.t} width={groupW} height={ih} fill="currentColor" opacity="0.07" />}
              {type === 'bars' &&
                series.map((s, j) => {
                  const v = it.v[s.id]
                  if (v == null) return null
                  const x = cx(i) - (series.length * bw) / 2 + j * bw
                  return <motion.rect key={s.id} x={x + 1} width={Math.max(1, bw - 2)} rx="2" fill={s.color} initial={{ y: y(0), height: 0 }} animate={{ y: y(v), height: Math.max(0, y(0) - y(v)) }} transition={{ duration: 0.45, ease: EASE }} />
                })}
              <text x={cx(i)} y={H - P.b + 13} fontSize="9.5" fontWeight="600" fill="currentColor" textAnchor={n > 8 ? 'end' : 'middle'} transform={n > 8 ? `rotate(-40 ${cx(i)} ${H - P.b + 13})` : undefined}>
                {it.label.length > 14 ? `${it.label.slice(0, 13)}…` : it.label}
              </text>
              <rect x={P.l + i * groupW} y={P.t} width={groupW} height={ih + P.b} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)} />
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}

function Donut({ slices }) {
  const total = slices.reduce((a, s) => a + s.value, 0)
  const R = 52
  const C = 2 * Math.PI * R
  if (!total) return <p className="py-8 text-center text-[11px] opacity-65">No trades.</p>
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label="Share chart" className="shrink-0">
        <g transform="rotate(-90 70 70)">
          {slices.map((s, i) => {
            const len = (s.value / total) * C
            const before = slices.slice(0, i).reduce((a, x) => a + (x.value / total) * C, 0)
            return <circle key={s.label} cx="70" cy="70" r={R} fill="none" stroke={s.color} strokeWidth="22" strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-before} />
          })}
        </g>
        <text x="70" y="68" textAnchor="middle" fontSize="20" fontWeight="800" fill="currentColor">{total}</text>
        <text x="70" y="82" textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.65">trades</text>
      </svg>
      <ul className="min-w-0 flex-1 text-[10.5px] font-semibold tabular-nums">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-1.5 py-[1px]">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
            <span className="min-w-0 flex-1 truncate">{s.label}</span>
            <span className="opacity-65">{s.value}</span>
            <span className="w-8 text-right font-extrabold">{pct((s.value / total) * 100)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Kpi({ label, value, sub, color }) {
  return (
    <div className="min-w-0 rounded-2xl border px-3 py-2" style={{ ...GLASS, borderTop: `3px solid ${color || 'var(--ta-ink)'}` }}>
      <div className="truncate text-[9.5px] font-extrabold uppercase tracking-wide opacity-65">{label}</div>
      <div className="truncate text-[16px] font-extrabold leading-tight" title={String(value)}>{value}</div>
      <div className="truncate text-[10px] font-semibold opacity-70">{sub}</div>
    </div>
  )
}

// Full-screen dashboard. Pick ONE category (Time, Session, Pair ...) and every chart redraws for it,
// with Buy / Sell / Profit / SL switched on and off as lines or bars.
export default function AdvancedDashboard({ strategy, rows, result, scopeLabel, onClose }) {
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
        per[s.id] = { count: sub.length, wins: w, losses: l, rate: w + l ? (w / (w + l)) * 100 : null, share: sets[s.id].length ? (sub.length / sets[s.id].length) * 100 : 0 }
      }
      return { key: o.key, label: o.label, color: o.color, per }
    })
    if (hideEmpty) items = items.filter((it) => it.per.all.count > 0)
    const val = (it) => Math.max(0, ...shown.map((s) => (metric === 'rate' ? it.per[s.id].rate : metric === 'share' ? it.per[s.id].share : it.per[s.id].count) ?? 0))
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
  const fmtMain = (v, axis) => (metric === 'count' ? (axis ? String(Math.round(v)) : String(v)) : axis ? `${Math.round(v)}%` : pct(v))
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
  const allRate = sets.profit.length + sets.sl.length ? (sets.profit.length / (sets.profit.length + sets.sl.length)) * 100 : null

  const colMax = Object.fromEntries(SERIES.map((s) => [s.id, Math.max(1, ...model.map((it) => it.per[s.id].count))]))

  return (
    <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.14 } }} transition={{ duration: 0.24, ease: EASE }} role="dialog" aria-modal="true" aria-label="Advanced dashboard" className="fixed inset-0 z-[260] flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}>
      <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2" style={{ backgroundColor: 'var(--ta-surface)', borderColor: LINE }}>
        <LayoutDashboard size={14} style={{ color: 'var(--ta-accent)' }} />
        <h3 className="text-[13px] font-extrabold sm:text-[14px]">Advanced dashboard</h3>
        <span className="text-[10px] font-bold opacity-70">{scopeLabel} · {rows.length} trades</span>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="ml-auto rounded-full p-1.5 hover:bg-black/10 active:scale-90"><X size={14} /></button>
      </div>

      <div className="shrink-0 space-y-2 border-b px-3 py-2" style={{ borderColor: LINE }}>
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-[10px] font-extrabold uppercase opacity-65">Category</span>
          <div className="ta-scroll flex min-w-0 gap-1 overflow-x-auto pb-0.5" role="group" aria-label="Category (one at a time)">
            {cats.map((c) => (
              <button key={c.fieldId} type="button" aria-pressed={c.fieldId === catId} onClick={() => setCatId(c.fieldId)} className="whitespace-nowrap rounded-full border px-2.5 py-1 text-[10.5px] font-bold" style={{ borderColor: LINE, backgroundColor: c.fieldId === catId ? 'var(--ta-accent)' : 'transparent', color: c.fieldId === catId ? '#fffcf2' : 'var(--ta-ink)' }}>
                {c.label}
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
                <button key={s.id} type="button" aria-pressed={on} disabled={!available(s.id)} onClick={() => toggle(s.id)} className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold disabled:opacity-35" style={{ borderColor: s.color, backgroundColor: on ? s.color : 'transparent', color: on ? '#fff' : 'var(--ta-ink)' }}>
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

      <div className="ta-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-8 pt-3" style={{ scrollbarGutter: 'stable' }}>
        {!cat ? (
          <p className="py-10 text-center text-[12px] opacity-70">This strategy has no category columns to chart.</p>
        ) : (
          <div className="mx-auto max-w-[1400px] space-y-3">
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-6">
              <Kpi label="Trades" value={rows.length} sub={`${sets.profit.length} profit · ${sets.sl.length} SL`} />
              <Kpi label="Win rate" value={pct(allRate)} sub="Target ÷ (Target + SL)" color={allRate != null && allRate >= 50 ? '#16a34a' : '#dc2626'} />
              <Kpi label={`Top profit ${cat.label}`} value={tp?.label ?? '–'} sub={tp ? `${tp.per.profit.count} wins · ${pct(tp.per.profit.share)} of profit` : ''} color="#16a34a" />
              <Kpi label={`Top SL ${cat.label}`} value={ts?.label ?? '–'} sub={ts ? `${ts.per.sl.count} SL · ${pct(ts.per.sl.share)} of SL` : ''} color="#dc2626" />
              <Kpi label="Best win rate" value={bestRate?.label ?? '–'} sub={bestRate ? `${pct(bestRate.per.all.rate)} of ${bestRate.per.all.wins + bestRate.per.all.losses} trades` : 'not enough trades'} color="#16a34a" />
              <Kpi label="Worst win rate" value={worstRate?.label ?? '–'} sub={worstRate ? `${pct(worstRate.per.all.rate)} of ${worstRate.per.all.wins + worstRate.per.all.losses} trades` : 'not enough trades'} color="#dc2626" />
            </div>

            <Panel title={`${cat.label}: ${METRICS.find((m) => m[0] === metric)[1]}`} sub={shown.map((s) => s.short || s.label).join(' · ')}>
              <Chart items={mainItems} series={shown} fmt={fmtMain} type={type} yMax={metric === 'rate' ? 100 : null} ref50={metric === 'rate' ? 50 : null} />
            </Panel>

            <div className="grid gap-3 lg:grid-cols-2">
              <Panel title={`Win rate by ${cat.label}`} sub="dashed line = 50%">
                <Chart items={rateItems} series={rateSeries} fmt={(v, axis) => (axis ? `${Math.round(v)}%` : pct(v))} type="bars" yMax={100} ref50={50} />
              </Panel>
              <Panel title={`Share of ${donutSeries.short || donutSeries.label} by ${cat.label}`} sub="first selected line">
                <Donut slices={slices} />
              </Panel>
            </div>

            <Panel title={`${cat.label} table`} sub="darker = more trades">
              <div className="ta-scroll overflow-x-auto">
                <table className="w-full min-w-[520px] border-separate border-spacing-y-[2px] text-[10.5px] tabular-nums">
                  <thead>
                    <tr className="text-[9.5px] font-extrabold uppercase opacity-70">
                      <th className="px-1 text-left">{cat.label}</th>
                      {SERIES.map((s) => <th key={s.id} className="px-1 text-center" style={{ color: s.color }}>{s.short || s.label}</th>)}
                      <th className="px-1 text-center">Win %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {model.map((it) => (
                      <tr key={it.key} className="font-semibold">
                        <td className="whitespace-nowrap px-1">{it.label}</td>
                        {SERIES.map((s) => (
                          <td key={s.id} className="rounded px-1 text-center" style={{ backgroundColor: `color-mix(in srgb, ${s.color} ${Math.round((it.per[s.id].count / colMax[s.id]) * 55)}%, transparent)` }}>{it.per[s.id].count}</td>
                        ))}
                        <td className="px-1 text-center font-extrabold" style={{ color: it.per.all.rate == null ? undefined : it.per.all.rate >= 50 ? '#16a34a' : '#dc2626' }}>{pct(it.per.all.rate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        )}
      </div>
    </motion.div>
  )
}
