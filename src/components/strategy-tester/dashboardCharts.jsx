import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'
import { scaleBand, scaleLinear } from 'd3-scale'
import { area, arc, curveMonotoneX, line, pie } from 'd3-shape'
import { max as d3max } from 'd3-array'

// D3 does the maths (scales, curves, arcs); React draws the SVG; Motion animates it.
const OUT = [0.23, 1, 0.32, 1]
const SPRING = { type: 'spring', stiffness: 520, damping: 40 }
const GRID = 'color-mix(in srgb, var(--ta-slate) 26%, transparent)'
const GOOD = '#16a34a'
const BAD = '#dc2626'
const pct = (n) => (n == null ? '–' : `${Math.round(n) || 0}%`)

export function CountNum({ value, suffix = '' }) {
  const calm = useReducedMotion()
  const [shown, setShown] = useState(calm ? value : 0)
  useEffect(() => {
    if (calm) {
      setShown(value)
      return undefined
    }
    const c = animate(shown, value, { duration: 0.7, ease: OUT, onUpdate: (v) => setShown(v) })
    return () => c.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, calm])
  return <>{Math.round(shown)}{suffix}</>
}

// Bar with only its top corners rounded.
const barPath = (x, y, w, h, r, down) => {
  const rr = Math.min(r, w / 2, h)
  if (down) return `M${x},${y}V${y + h - rr}Q${x},${y + h} ${x + rr},${y + h}H${x + w - rr}Q${x + w},${y + h} ${x + w},${y + h - rr}V${y}Z`
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

function Tip({ x, top, wrapW, children }) {
  const flip = x > wrapW - 190
  return (
    <motion.div
      initial={false}
      animate={{ left: flip ? x - 12 : x + 12, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 700, damping: 46, opacity: { duration: 0.12 } }}
      className="pointer-events-none absolute z-10 min-w-[128px] rounded-xl border px-2.5 py-1.5 text-[10.5px] font-semibold tabular-nums"
      style={{
        top,
        transform: flip ? 'translateX(-100%)' : undefined,
        backgroundColor: 'color-mix(in srgb, var(--ta-surface) 92%, transparent)',
        backdropFilter: 'blur(10px)',
        borderColor: 'var(--lg-rim, rgba(255,255,255,0.9))',
        boxShadow: '0 12px 28px -10px rgba(15,23,42,0.45), 0 2px 6px -2px rgba(15,23,42,0.2)',
      }}
    >
      {children}
    </motion.div>
  )
}

// Grouped bars, smooth lines or areas: one group per option, one mark per series.
// colorOf(value, item) lets a single-series chart colour bars by threshold (e.g. win rate vs 50%).
export function GroupedChart({ items, series, fmt, type, yMax, yMin = 0, colorOf, height = 290 }) {
  const calm = useReducedMotion()
  const uid = useId().replace(/:/g, '')
  const [hover, setHover] = useState(null)
  const [avail, setAvail] = useState(640)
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
  const H = height
  const M = { l: 40, r: 16, t: 18, b: n > 8 ? 62 : 36 }
  const bandMin = Math.max(series.length * 16 + 16, 44)
  const W = Math.max(avail, M.l + M.r + n * bandMin)
  const iw = W - M.l - M.r
  const ih = H - M.t - M.b

  const x = useMemo(() => scaleBand().domain(items.map((d) => d.key)).range([0, iw]).paddingInner(0.2).paddingOuter(0.1), [items, iw])
  const xs = useMemo(() => scaleBand().domain(series.map((s) => s.id)).range([0, x.bandwidth()]).paddingInner(0.14), [series, x])
  const rawMax = yMax || Math.max(1, d3max(items, (it) => d3max(series, (s) => it.v[s.id] ?? 0)) || 1)
  const y = useMemo(() => scaleLinear().domain([yMin, rawMax]).range(yMin < 0 ? [ih - 14, 14] : [ih, 0]).nice(5), [yMin, rawMax, ih])
  const ticks = useMemo(() => {
    const t = y.ticks(5)
    return fmt.isCount ? t.filter(Number.isInteger) : t
  }, [y, fmt])
  const cx = (i) => x(items[i].key) + x.bandwidth() / 2

  if (!n) return <p className="py-10 text-center text-[11px] opacity-65">Nothing to draw for this view.</p>
  const hi = hover != null ? items[hover] : null
  const showLabels = type === 'bars' && x.bandwidth() / series.length >= 20
  const lineGen = line().curve(curveMonotoneX).defined((d) => d[1] != null)
  const areaGen = area().curve(curveMonotoneX).defined((d) => d[1] != null).y0(y(0))
  const barColor = (s, it) => (colorOf ? colorOf(it.v[s.id], it) : s.color)

  return (
    <div ref={box} className="relative">
      <div className="ta-scroll overflow-x-auto pb-1">
        <div className="relative" style={{ width: W, height: H }} onMouseLeave={() => setHover(null)}>
          <svg width={W} height={H} role="img" aria-label="Chart" style={{ display: 'block', overflow: 'visible' }}>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.id} id={`${uid}-g-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity="1" />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0.62" />
                </linearGradient>
              ))}
              {series.map((s) => (
                <linearGradient key={`a${s.id}`} id={`${uid}-a-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity="0.34" />
                  <stop offset="100%" stopColor={s.color} stopOpacity="0" />
                </linearGradient>
              ))}
              <linearGradient id={`${uid}-good`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={GOOD} /><stop offset="100%" stopColor={GOOD} stopOpacity="0.6" /></linearGradient>
              <linearGradient id={`${uid}-bad`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={BAD} /><stop offset="100%" stopColor={BAD} stopOpacity="0.6" /></linearGradient>
              <filter id={`${uid}-glow`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            </defs>

            <g transform={`translate(${M.l},${M.t})`}>
              {ticks.map((t) => (
                <g key={t} transform={`translate(0,${y(t)})`}>
                  <line x2={iw} stroke={GRID} strokeWidth="1" strokeDasharray={t === 0 ? '' : '2 5'} style={t === 0 && yMin < 0 ? { stroke: 'currentColor', strokeOpacity: 0.55 } : undefined} strokeLinecap="round" />
                  <text x={-8} dy="0.32em" textAnchor="end" fontSize="9.5" fontWeight="600" fill="currentColor" opacity="0.6">{fmt(t, true)}</text>
                </g>
              ))}

              {items.map((it, i) => (
                <motion.rect key={`hl-${it.key}`} x={x(it.key) - 3} y={-6} width={x.bandwidth() + 6} height={ih + 6} rx="9" fill="currentColor" initial={false} animate={{ opacity: hover === i ? 0.07 : 0 }} transition={{ duration: 0.14 }} />
              ))}

              {type === 'bars' &&
                items.map((it, i) =>
                  series.map((s, j) => {
                    const v = it.v[s.id]
                    if (v == null) return null
                    const bx = x(it.key) + xs(s.id)
                    const bw = xs.bandwidth()
                    const down = v < 0
                    const bh = Math.max(Math.abs(y(v) - y(0)), 1.5)
                    const by = down ? y(0) : y(v)
                    const d = calm ? 0 : Math.min(i * 0.035, 0.5) + j * 0.05
                    const col = barColor(s, it)
                    const fill = colorOf ? `url(#${uid}-${col === GOOD ? 'good' : 'bad'})` : `url(#${uid}-g-${s.id})`
                    return (
                      <g key={`${it.key}-${s.id}`}>
                        <motion.path d={barPath(bx, by, bw, bh, 6, down)} fill={fill} style={{ transformBox: 'fill-box', transformOrigin: down ? '50% 0%' : '50% 100%' }} initial={{ scaleY: calm ? 1 : 0, opacity: calm ? 1 : 0 }} animate={{ scaleY: 1, opacity: hover == null || hover === i ? 1 : 0.5 }} transition={{ scaleY: { duration: calm ? 0 : 0.7, ease: OUT, delay: d }, opacity: { duration: 0.2, delay: hover == null ? d : 0 } }} />
                        {showLabels && v !== 0 && (
                          <motion.text x={bx + bw / 2} y={down ? by + bh + 11 : by - 5} textAnchor="middle" fontSize="9.5" fontWeight="800" fill={col} initial={{ opacity: 0, y: calm ? 0 : 6 }} animate={{ opacity: hover == null || hover === i ? 1 : 0.35, y: 0 }} transition={{ duration: 0.35, ease: OUT, delay: calm ? 0 : d + 0.35 }}>
                            {fmt(v)}
                          </motion.text>
                        )}
                      </g>
                    )
                  }),
                )}

              {type !== 'bars' &&
                series.map((s) => {
                  const pts = items.map((it, i) => [cx(i), it.v[s.id] == null ? null : y(it.v[s.id])])
                  const sig = `${type}-${s.id}-${pts.map((p) => `${Math.round(p[0])},${p[1] == null ? 'x' : Math.round(p[1])}`).join(';')}`
                  const dPath = lineGen(pts)
                  return (
                    <g key={sig}>
                      {type === 'area' && <motion.path d={areaGen(pts)} fill={`url(#${uid}-a-${s.id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: calm ? 0 : 0.7, delay: calm ? 0 : 0.45, ease: OUT }} />}
                      <motion.path d={dPath} fill="none" stroke={s.color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${uid}-glow)`} initial={{ pathLength: calm ? 1 : 0, opacity: calm ? 1 : 0.4 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: calm ? 0 : 1, ease: OUT }} />
                      {pts.map((p, i) => p[1] != null && (
                        <motion.circle key={i} cx={p[0]} cy={p[1]} r={3.4} fill="var(--ta-surface)" stroke={s.color} strokeWidth="2" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} initial={{ scale: calm ? 1 : 0, opacity: calm ? 1 : 0 }} animate={{ scale: hover === i ? 1.7 : 1, opacity: 1 }} transition={{ scale: SPRING, default: { duration: calm ? 0 : 0.35, ease: OUT, delay: calm ? 0 : 0.3 + (i / n) * 0.65 } }} />
                      ))}
                    </g>
                  )
                })}

              {type !== 'bars' && hi && <line x1={cx(hover)} x2={cx(hover)} y1={0} y2={ih} stroke="currentColor" strokeOpacity="0.3" strokeWidth="1" strokeDasharray="3 3" />}

              {items.map((it, i) => (
                <text key={`x-${it.key}`} x={cx(i)} y={ih + 15} fontSize="10" fontWeight={hover === i ? 800 : 600} fill="currentColor" opacity={hover === i ? 1 : 0.75} textAnchor={n > 8 ? 'end' : 'middle'} transform={n > 8 ? `rotate(-38 ${cx(i)} ${ih + 15})` : undefined} style={{ transition: 'opacity .15s' }}>
                  {it.label.length > 14 ? `${it.label.slice(0, 13)}…` : it.label}
                </text>
              ))}

              {items.map((it, i) => (
                <rect key={`hit-${it.key}`} x={x(it.key) - x.step() * 0.1} y={-6} width={x.step()} height={ih + M.b + 6} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} onTouchStart={() => setHover(i)} />
              ))}
            </g>
          </svg>

          {hi && (
            <Tip x={M.l + cx(hover)} top={M.t} wrapW={W}>
              <div className="mb-1 text-[11px] font-extrabold">{hi.label}</div>
              {series.map((s) => (
                <div key={s.id} className="flex items-center gap-1.5 py-[1px]">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                  <span className="flex-1 opacity-80">{s.short || s.label}</span>
                  <span className="font-extrabold">{hi.v[s.id] == null ? '–' : fmt(hi.v[s.id])}</span>
                  {hi.n?.[s.id] != null && <span className="opacity-55">({hi.n[s.id]})</span>}
                </div>
              ))}
            </Tip>
          )}
        </div>
      </div>
    </div>
  )
}

// Rounded donut (D3 pie + arc). Hover a slice or a legend row to read it in the centre.
export function DonutChart({ slices, size = 200 }) {
  const calm = useReducedMotion()
  const uid = useId().replace(/:/g, '')
  const [hover, setHover] = useState(null)
  const total = slices.reduce((a, s) => a + s.value, 0)
  const R = size / 2
  const arcs = useMemo(() => pie().sort(null).value((d) => d.value).padAngle(0.025)(slices), [slices])
  const gen = useMemo(() => arc().innerRadius(R * 0.62).outerRadius(R - 6).cornerRadius(5), [R])
  if (!total) return <p className="py-10 text-center text-[11px] opacity-65">No trades.</p>
  const hs = hover != null ? slices[hover] : null
  const circ = 2 * Math.PI * (R * 0.5)
  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <svg width={size} height={size} viewBox={`${-R} ${-R} ${size} ${size}`} role="img" aria-label="Share chart" className="shrink-0" style={{ overflow: 'visible' }}>
        <defs>
          <mask id={`${uid}-m`}>
            <motion.circle r={R * 0.5} fill="none" stroke="#fff" strokeWidth={R} transform="rotate(-90)" initial={{ strokeDasharray: calm ? `${circ} ${circ}` : `0 ${circ}` }} animate={{ strokeDasharray: `${circ} ${circ}` }} transition={{ duration: calm ? 0 : 1, ease: OUT }} />
          </mask>
        </defs>
        <g mask={`url(#${uid}-m)`}>
          {arcs.map((a, i) => {
            const mid = (a.startAngle + a.endAngle) / 2 - Math.PI / 2
            const on = hover === i
            return (
              <motion.path key={`${a.data.label}-${a.data.value}`} d={gen(a)} fill={a.data.color} initial={false} animate={{ x: on ? Math.cos(mid) * 6 : 0, y: on ? Math.sin(mid) * 6 : 0, opacity: hover == null || on ? 1 : 0.4 }} transition={SPRING} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: 'pointer' }} />
            )
          })}
        </g>
        <text textAnchor="middle" y={hs ? -4 : 2} fontSize={hs ? 24 : 30} fontWeight="800" fill="currentColor">
          {hs ? pct((hs.value / total) * 100) : <CountNum value={total} />}
        </text>
        <text textAnchor="middle" y={hs ? 14 : 20} fontSize="10.5" fontWeight="700" fill="currentColor" opacity="0.65">
          {hs ? (hs.label.length > 14 ? `${hs.label.slice(0, 13)}…` : hs.label) : 'trades'}
        </text>
      </svg>
      <ul className="min-w-[170px] flex-1 text-[11px] font-semibold tabular-nums">
        {slices.map((s, i) => (
          <motion.li key={`${s.label}-${s.value}`} initial={{ opacity: 0, x: calm ? 0 : -10 }} animate={{ opacity: hover == null || hover === i ? 1 : 0.4, x: 0 }} transition={{ duration: 0.35, ease: OUT, delay: calm ? 0 : 0.12 + i * 0.05 }} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="flex cursor-default items-center gap-2 rounded-lg px-1.5 py-[3px]" style={{ backgroundColor: hover === i ? 'color-mix(in srgb, currentColor 7%, transparent)' : 'transparent' }}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-[4px]" style={{ backgroundColor: s.color }} />
            <span className="min-w-0 flex-1 truncate">{s.label}</span>
            <span className="opacity-60">{s.value}</span>
            <span className="w-9 text-right font-extrabold">{pct((s.value / total) * 100)}</span>
          </motion.li>
        ))}
      </ul>
    </div>
  )
}

// Heat table: every cell is shaded by its column's maximum, the leader of each column is ringed, win % gets a bar.
export function HeatTable({ model, series, label, scrollRoot }) {
  const calm = useReducedMotion()
  const colMax = Object.fromEntries(series.map((s) => [s.id, Math.max(1, ...model.map((it) => it.per[s.id].count))]))
  return (
    <div className="ta-scroll overflow-x-auto">
      <table className="w-full min-w-[560px] border-separate border-spacing-y-[3px] text-[11px] tabular-nums">
        <thead>
          <tr className="text-[9.5px] font-extrabold uppercase tracking-wide opacity-75">
            <th className="px-2 text-left">{label}</th>
            {series.map((s) => (
              <th key={s.id} className="px-1 text-center" style={{ color: s.color }}>{s.short || s.label}</th>
            ))}
            <th className="px-2 text-left">Win rate</th>
          </tr>
        </thead>
        <tbody>
          {model.map((it, ri) => {
            const r = it.per.all.rate
            return (
              <motion.tr key={it.key} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, root: scrollRoot }} transition={{ duration: 0.35, ease: OUT, delay: calm ? 0 : Math.min(ri * 0.03, 0.4) }} className="font-semibold">
                <td className="whitespace-nowrap px-2 font-bold">{it.label}</td>
                {series.map((s) => {
                  const c = it.per[s.id].count
                  const lead = c > 0 && c === colMax[s.id]
                  return (
                    <td key={s.id} className="px-[3px] text-center">
                      <div className="rounded-lg py-[3px]" style={{ backgroundColor: `color-mix(in srgb, ${s.color} ${Math.round((c / colMax[s.id]) * 58)}%, transparent)`, boxShadow: lead ? `inset 0 0 0 1.5px ${s.color}` : 'none', fontWeight: lead ? 800 : 600 }}>
                        {c}
                      </div>
                    </td>
                  )
                })}
                <td className="px-2">
                  <div className="flex items-center gap-2">
                    <div className="relative h-[6px] w-20 overflow-hidden rounded-full" style={{ backgroundColor: GRID }}>
                      <motion.div className="absolute inset-y-0" initial={{ width: 0 }} whileInView={{ width: `${Math.abs(r ?? 0) / 2}%` }} viewport={{ once: true, root: scrollRoot }} transition={{ duration: calm ? 0 : 0.7, ease: OUT, delay: calm ? 0 : Math.min(ri * 0.03, 0.4) + 0.15 }} style={{ [r < 0 ? 'right' : 'left']: '50%', backgroundColor: r < 0 ? BAD : GOOD }} />
                      <span className="absolute inset-y-0 left-1/2 w-px bg-current opacity-50" />
                    </div>
                    <span className="w-11 font-extrabold" style={{ color: r == null ? undefined : r < 0 ? BAD : GOOD }}>{pct(r)}</span>
                  </div>
                </td>
              </motion.tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
