import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { CountUp } from '../trade-analysis/analysis/primitives'
import { afterResult, equityCurve, fmtPf, fmtR, sessionGrid, DOW_KEYS } from '../../utils/strategyDeepStats'
import { EASE, GLASS, GREEN, MUTED, RED, rColor, rateColor } from './deepKit'

const pct = (v) => (v == null ? '–' : `${v.toFixed(0)}%`)

// Animated R / profit-factor number. Infinity and "no data" are shown as text.
function RNum({ value, digits, className = '', style }) {
  if (value == null || !Number.isFinite(value)) return <span className={className} style={style}>{value === Infinity ? '∞' : '–'}</span>
  return (
    <span className={`tabular-nums ${className}`} style={style}>
      <CountUp value={value} duration={0.7} formatter={(v) => fmtR(v, digits)} />
    </span>
  )
}

/* ───────────────────────── KPI strip ───────────────────────── */

function Tile({ label, delay, big, sub, span }) {
  return (
    <div className={`sda-in sda-card min-w-0 rounded-2xl border px-2.5 py-2 ${span ? 'col-span-2 sm:col-span-1' : ''}`} style={{ ...GLASS, animationDelay: `${delay}ms` }}>
      <div className="text-[9px] font-bold uppercase tracking-wide opacity-70" style={MUTED}>{label}</div>
      <div className="mt-0.5 text-[19px] font-extrabold leading-tight tabular-nums">{big}</div>
      <div className="mt-0.5 flex flex-wrap gap-x-2 text-[9px] font-semibold tabular-nums">{sub}</div>
    </div>
  )
}

// Buy / Sell split shown under a number, so All, Buy and Sell are always visible together.
const Split = ({ buy, sell, render, hasDir = true }) => hasDir && (
  <>
    <span><span className="opacity-60">Buy </span>{render(buy)}</span>
    <span><span className="opacity-60">Sell </span>{render(sell)}</span>
  </>
)

export function KpiStrip({ stats, hasDir = true }) {
  const { all, buy, sell } = stats
  return (
    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 sm:gap-2.5">
      <Tile
        label="Trades · Win rate"
        delay={40}
        big={<><CountUp value={all.count} duration={0.6} /> <span className="text-[13px]" style={{ color: rateColor(all.rate) }}>{pct(all.rate)}</span></>}
        sub={<><span style={{ color: GREEN }}>{all.wins} W</span><span style={{ color: RED }}>{all.losses} L</span><Split hasDir={hasDir} buy={buy} sell={sell} render={(s) => s.count} /></>}
      />
      <Tile
        label="Total net R"
        delay={90}
        big={<RNum value={all.netR} digits={1} style={{ color: rColor(all.netR) }} />}
        sub={<Split hasDir={hasDir} buy={buy} sell={sell} render={(s) => <span style={{ color: rColor(s.netR) }}>{fmtR(s.netR, 1)}</span>} />}
      />
      <Tile
        label="Expectancy / trade"
        delay={140}
        big={<RNum value={all.exp} digits={2} style={{ color: rColor(all.exp) }} />}
        sub={<Split hasDir={hasDir} buy={buy} sell={sell} render={(s) => <span style={{ color: rColor(s.exp) }}>{fmtR(s.exp)}</span>} />}
      />
      <Tile
        label="Profit factor"
        delay={190}
        big={<span style={{ color: all.pf == null ? undefined : all.pf >= 1 ? GREEN : RED }}>{all.pf != null && Number.isFinite(all.pf) ? <CountUp value={all.pf} decimals={2} duration={0.7} /> : fmtPf(all.pf)}</span>}
        sub={<Split hasDir={hasDir} buy={buy} sell={sell} render={(s) => fmtPf(s.pf)} />}
      />
      <Tile
        span
        label="Max streak  SL · TP"
        delay={240}
        big={<><span style={{ color: RED }}>{all.maxSl}</span><span className="px-1 text-[13px] opacity-50">/</span><span style={{ color: GREEN }}>{all.maxTp}</span></>}
        sub={<Split hasDir={hasDir} buy={buy} sell={sell} render={(s) => `${s.maxSl}/${s.maxTp}`} />}
      />
    </div>
  )
}

/* ───────────────────── Equity + drawdown chart ───────────────────── */

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dateText = (t) => `${DOW_KEYS[t.dow][0]}${DOW_KEYS[t.dow].slice(1).toLowerCase()}, ${t.d} ${MON[t.m]} ${t.y}`
const shortDate = (t) => `${t.d} ${MON[t.m]}`
const axisR = (v) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v) >= 10 ? Math.abs(v).toFixed(0) : Math.abs(v).toFixed(1)}`

function useWidth() {
  const ref = useRef(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    setW(el.clientWidth)
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

const PAD = { l: 34, r: 8, t: 8 }
const H1 = 140 // equity plot
const GAP = 22
const H2 = 46 // drawdown plot
const FOOT = 16

export function EquityCard({ trades }) {
  const [dir, setDir] = useState('all')
  const [hi, setHi] = useState(null)
  const [wrap, w] = useWidth()
  const reduce = useReducedMotion()
  const clipId = `eqc-${useId().replace(/:/g, '')}`

  const shown = useMemo(() => (dir === 'all' ? trades : trades.filter((t) => t.dir === dir)), [trades, dir])
  const curve = useMemo(() => equityCurve(shown), [shown])
  const n = shown.length

  // Points include the starting 0R, so the curve begins on the baseline.
  const pts = useMemo(() => [{ cum: 0, dd: 0, t: null }, ...curve.points], [curve])
  const plotW = Math.max(40, w - PAD.l - PAD.r)
  const xAt = (i) => PAD.l + (pts.length > 1 ? (i / (pts.length - 1)) * plotW : plotW / 2)

  const cums = pts.map((p) => p.cum)
  let lo = Math.min(0, ...cums)
  let up = Math.max(0, ...cums)
  if (up - lo < 1) { up += 0.5; lo -= 0.5 }
  const span = up - lo
  const yEq = (v) => PAD.t + (1 - (v - (lo - span * 0.06)) / (span * 1.12)) * H1
  const ddY0 = PAD.t + H1 + GAP
  const yDd = (v) => ddY0 + (curve.maxDd < 0 ? (v / curve.maxDd) * H2 : 0)

  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${yEq(p.cum).toFixed(1)}`).join('')
  const area = `${line}L${xAt(pts.length - 1).toFixed(1)},${yEq(0).toFixed(1)}L${xAt(0).toFixed(1)},${yEq(0).toFixed(1)}Z`
  const ddLine = pts.map((p, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${yDd(p.dd).toFixed(1)}`).join('')
  const ddArea = `${ddLine}L${xAt(pts.length - 1).toFixed(1)},${ddY0}L${xAt(0).toFixed(1)},${ddY0}Z`
  const totalH = PAD.t + H1 + GAP + H2 + FOOT

  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    const f = (e.clientX - box.left - PAD.l) / plotW
    setHi(Math.min(pts.length - 1, Math.max(1, Math.round(f * (pts.length - 1)))))
  }
  const cur = hi != null ? pts[hi] : null
  const tipW = 176
  const tipLeft = cur ? Math.min(Math.max(xAt(hi) - tipW / 2, 0), Math.max(0, w - tipW)) : 0
  const first = shown[0]
  const last = shown[n - 1]
  const pill = (id, label) => (
    <button key={id} type="button" aria-pressed={dir === id} onClick={() => { setDir(id); setHi(null) }} className="relative rounded-full px-2.5 py-0.5 text-[9.5px] font-bold" style={{ color: dir === id ? '#fffcf2' : 'var(--ta-ink)' }}>
      {dir === id && <motion.span layoutId="eq-dir" transition={{ type: 'spring', stiffness: 640, damping: 40 }} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)' }} />}
      <span className="relative">{label}</span>
    </button>
  )

  return (
    <div className="sda-in rounded-2xl border px-2 pb-1.5 pt-2 sm:px-3" style={GLASS}>
      <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>{[['all', 'All'], ['buy', 'Buy'], ['sell', 'Sell']].map(([id, l]) => pill(id, l))}</div>
        <div className="ml-auto flex flex-wrap gap-x-3 text-[10px] font-bold tabular-nums">
          <span>{n} trades</span>
          <span style={{ color: rColor(curve.final) }}>Net {fmtR(curve.final, 1)}</span>
          <span style={{ color: curve.maxDd < 0 ? RED : undefined }}>Max DD {fmtR(curve.maxDd, 1)}</span>
        </div>
      </div>

      <div ref={wrap} className="relative w-full select-none">
        {n === 0 ? (
          <p className="py-10 text-center text-[11px]" style={MUTED}>No {dir === 'all' ? '' : `${dir} `}trades to plot.</p>
        ) : (
          w > 0 && (
            <>
              <svg key={`${dir}-${n}-${curve.final}`} width={w} height={totalH} role="img" aria-label={`Cumulative R after ${n} trades, ending at ${fmtR(curve.final, 1)}. Largest drawdown ${fmtR(curve.maxDd, 1)}.`} className="block">
                <defs>
                  <linearGradient id={`${clipId}-g`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--ta-accent)" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="var(--ta-accent)" stopOpacity="0.02" />
                  </linearGradient>
                  <clipPath id={clipId}>
                    <motion.rect x={PAD.l - 4} y="0" height={totalH} initial={{ width: reduce ? plotW + 8 : 0 }} animate={{ width: plotW + 8 }} transition={{ duration: reduce ? 0 : 0.9, ease: EASE }} />
                  </clipPath>
                </defs>
                {/* grid + y labels */}
                {[up, 0, lo].map((v, i) => (
                  <g key={i}>
                    <line x1={PAD.l} x2={PAD.l + plotW} y1={yEq(v)} y2={yEq(v)} stroke="var(--ta-slate)" strokeOpacity={v === 0 ? 0.55 : 0.18} strokeDasharray={v === 0 ? '4 3' : '2 4'} />
                    <text x={PAD.l - 5} y={yEq(v) + 3} textAnchor="end" fontSize="8.5" fontWeight="700" fill="var(--ta-ink)" opacity="0.7">{v === 0 ? '0' : axisR(v)}</text>
                  </g>
                ))}
                <g clipPath={`url(#${clipId})`}>
                  <path d={area} fill={`url(#${clipId}-g)`} />
                  <path d={line} fill="none" stroke="var(--ta-accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                  {/* underwater drawdown */}
                  <line x1={PAD.l} x2={PAD.l + plotW} y1={ddY0} y2={ddY0} stroke="var(--ta-slate)" strokeOpacity="0.4" />
                  <path d={ddArea} fill={RED} fillOpacity="0.22" />
                  <path d={ddLine} fill="none" stroke={RED} strokeWidth="1.2" strokeOpacity="0.8" strokeLinejoin="round" />
                </g>
                <text x={PAD.l - 5} y={ddY0 + 3} textAnchor="end" fontSize="8" fontWeight="700" fill="var(--ta-ink)" opacity="0.55">0</text>
                <text x={PAD.l - 5} y={ddY0 + H2 + 3} textAnchor="end" fontSize="8" fontWeight="700" fill="var(--ta-ink)" opacity="0.55">{curve.maxDd < 0 ? axisR(curve.maxDd) : ''}</text>
                <text x={PAD.l} y={ddY0 - 5} fontSize="8" fontWeight="800" fill="var(--ta-ink)" opacity="0.5" letterSpacing="0.4">DRAWDOWN</text>
                {first && <text x={PAD.l} y={totalH - 3} fontSize="8.5" fontWeight="600" fill="var(--ta-ink)" opacity="0.65">{shortDate(first)}{first.y !== last.y ? ` ${first.y}` : ''}</text>}
                {last && <text x={PAD.l + plotW} y={totalH - 3} textAnchor="end" fontSize="8.5" fontWeight="600" fill="var(--ta-ink)" opacity="0.65">{shortDate(last)}{first.y !== last.y ? ` ${last.y}` : ''}</text>}
                {/* end-of-curve dot with a soft pulse */}
                {!cur && (
                  <g>
                    {!reduce && <circle cx={xAt(pts.length - 1)} cy={yEq(curve.final)} r="4" fill="var(--ta-accent)" opacity="0.35"><animate attributeName="r" values="3;9;3" dur="2.4s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.4;0;0.4" dur="2.4s" repeatCount="indefinite" /></circle>}
                    <circle cx={xAt(pts.length - 1)} cy={yEq(curve.final)} r="3" fill="var(--ta-accent)" />
                  </g>
                )}
                {cur && (
                  <g pointerEvents="none">
                    <line x1={xAt(hi)} x2={xAt(hi)} y1={PAD.t} y2={ddY0 + H2} stroke="var(--ta-ink)" strokeOpacity="0.35" strokeDasharray="3 3" />
                    <circle cx={xAt(hi)} cy={yEq(cur.cum)} r="4" fill="var(--ta-accent)" stroke="#fff" strokeWidth="1.5" />
                    <circle cx={xAt(hi)} cy={yDd(cur.dd)} r="3" fill={RED} stroke="#fff" strokeWidth="1" />
                  </g>
                )}
                <rect x={PAD.l} y="0" width={plotW} height={totalH} fill="transparent" style={{ touchAction: 'pan-y', cursor: 'crosshair' }} onPointerMove={pick} onPointerDown={pick} onPointerLeave={(e) => e.pointerType === 'mouse' && setHi(null)} />
              </svg>
              {cur?.t && (
                <div className="pointer-events-none absolute top-1 z-10 rounded-xl border px-2.5 py-1.5 text-[10px] shadow-lg" style={{ left: tipLeft, width: tipW, backgroundColor: 'var(--ta-surface)', borderColor: 'color-mix(in srgb, var(--ta-slate) 35%, transparent)', color: 'var(--ta-ink)' }}>
                  <div className="font-extrabold">{dateText(cur.t)}</div>
                  <div className="mt-0.5 flex items-center gap-1 font-bold">
                    <span>Trade {cur.t.seqKey === '#4+' ? `#${cur.t.seq}` : cur.t.seqKey}</span>
                    {cur.t.dir && <span className="rounded px-1 text-[8.5px] text-white" style={{ backgroundColor: cur.t.dir === 'buy' ? '#16a34a' : '#dc2626' }}>{cur.t.dir.toUpperCase()}</span>}
                    <span className="rounded px-1 text-[8.5px] text-white" style={{ backgroundColor: cur.t.res === 'win' ? '#16a34a' : '#dc2626' }}>{cur.t.res === 'win' ? 'TP' : 'SL'}</span>
                  </div>
                  <div className="mt-0.5 grid grid-cols-[1fr_auto] gap-x-2 tabular-nums">
                    <span className="opacity-70">{cur.t.r >= 0 ? 'R gained' : 'R lost'}</span>
                    <b style={{ color: rColor(cur.t.r) }}>{cur.t.unlogged ? '0R · no RRR' : fmtR(cur.t.r)}</b>
                    <span className="opacity-70">Cumulative</span>
                    <b style={{ color: rColor(cur.cum) }}>{fmtR(cur.cum)}</b>
                    {cur.dd < 0 && (
                      <>
                        <span className="opacity-70">Drawdown</span>
                        <b style={{ color: RED }}>{fmtR(cur.dd)}</b>
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
          )
        )}
      </div>
    </div>
  )
}

/* ───────────── Session × Direction heatmap + next-trade card ───────────── */

function cellBg(s) {
  if (!s.count) return 'color-mix(in srgb, var(--ta-slate) 8%, transparent)'
  const delta = Math.min(1, Math.abs(s.rate - 50) / 50)
  const weight = Math.min(1, 0.4 + s.count / 10) // thin samples stay pale
  const a = Math.round((0.1 + 0.55 * delta) * weight * 100)
  const base = s.rate === 50 ? '#64748b' : s.rate > 50 ? '#16a34a' : '#dc2626'
  return `color-mix(in srgb, ${base} ${a}%, transparent)`
}

export function HeatmapCard({ trades, hasSessionField }) {
  const { names, grid, tagged } = useMemo(() => sessionGrid(trades), [trades])
  if (!hasSessionField || tagged === 0) {
    return <p className="sda-in rounded-2xl border px-3 py-4 text-center text-[11px]" style={{ ...GLASS, ...MUTED }}>{hasSessionField ? 'No trades have a session yet.' : 'Add a Session select field (Tokyo, London, New York, Sydney) to see this map.'}</p>
  }
  return (
    <div className="sda-in rounded-2xl border px-2 py-2 sm:px-3" style={GLASS}>
      <div className="grid grid-cols-[minmax(52px,0.8fr)_1fr_1fr] gap-1 sm:gap-1.5">
        <span />
        {[['buy', 'Buy', '#16a34a'], ['sell', 'Sell', '#dc2626']].map(([k, l, c]) => (
          <span key={k} className="text-center text-[10px] font-extrabold" style={{ color: c }}>{l}</span>
        ))}
        {names.map((name, r) => (
          <FragmentRow key={name} name={name} r={r} cells={grid[name]} />
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2 text-[8.5px] font-bold opacity-70" style={MUTED}>
        <span>Win %</span>
        <span>low</span>
        <span className="h-1.5 w-24 rounded-full" style={{ background: 'linear-gradient(90deg, color-mix(in srgb,#dc2626 65%,transparent), color-mix(in srgb,#64748b 20%,transparent), color-mix(in srgb,#16a34a 65%,transparent))' }} />
        <span>high</span>
        <span className="ml-auto">cell: win % · net R · trades</span>
      </div>
    </div>
  )
}

function FragmentRow({ name, r, cells }) {
  return (
    <>
      <span className="flex items-center text-[10px] font-extrabold" style={MUTED}>{name}</span>
      {['buy', 'sell'].map((k, c) => {
        const s = cells[k]
        return (
          <div
            key={k}
            tabIndex={0}
            title={s.count ? `${name} · ${k}: ${s.count} trades, ${pct(s.rate)} win, ${fmtR(s.netR, 1)}, ${fmtR(s.exp)} per trade` : `${name} · ${k}: no trades`}
            className="sda-in sda-card rounded-xl px-1 py-1.5 text-center outline-none focus-visible:ring-2"
            style={{ backgroundColor: cellBg(s), animationDelay: `${80 + (r * 2 + c) * 45}ms` }}
          >
            {s.count ? (
              <>
                <div className="text-[13px] font-extrabold leading-none tabular-nums" style={{ color: rateColor(s.rate) }}>{pct(s.rate)}</div>
                <div className="mt-0.5 text-[10px] font-bold leading-none tabular-nums" style={{ color: rColor(s.netR) }}>{fmtR(s.netR, 1)}</div>
                <div className="mt-0.5 text-[8px] font-semibold leading-none opacity-60 tabular-nums" style={MUTED}>{s.count} trade{s.count === 1 ? '' : 's'}</div>
              </>
            ) : (
              <div className="py-2 text-[11px] font-bold opacity-40" style={MUTED}>–</div>
            )}
          </div>
        )
      })}
    </>
  )
}

export function PsychCard({ trades }) {
  const { afterSl, afterTp } = useMemo(() => afterResult(trades), [trades])
  let verdict = 'Needs at least 3 follow-up trades after both an SL and a Target (same day) for a verdict.'
  if (afterSl.count >= 3 && afterTp.count >= 3) {
    const diff = afterTp.rate - afterSl.rate
    if (diff >= 10) verdict = `After an SL you win ${pct(afterSl.rate)} of the time, after a Target ${pct(afterTp.rate)}. Watch for revenge trades after a loss.`
    else if (diff <= -10) verdict = `You do better right after an SL (${pct(afterSl.rate)} vs ${pct(afterTp.rate)}). Calm after a loss, but check for overconfidence after wins.`
    else verdict = `Little difference (${pct(afterSl.rate)} after SL, ${pct(afterTp.rate)} after Target). Results don't seem to carry over emotionally.`
  }
  const col = (label, s, color, delay) => (
    <div className="sda-in min-w-0 rounded-xl px-2 py-1.5" style={{ backgroundColor: `color-mix(in srgb, ${color} 10%, transparent)`, borderTop: `3px solid ${color}`, animationDelay: `${delay}ms` }}>
      <div className="text-[10px] font-extrabold">{label}</div>
      <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-2 gap-y-0.5 text-[10px] font-semibold tabular-nums">
        <dt className="opacity-70">Trades</dt><dd className="font-bold">{s.count}</dd>
        <dt className="opacity-70">Win %</dt><dd className="font-bold" style={{ color: rateColor(s.rate) }}>{pct(s.rate)}</dd>
        <dt className="opacity-70">Net R</dt><dd className="font-bold" style={{ color: rColor(s.netR) }}>{s.count ? fmtR(s.netR, 1) : '–'}</dd>
        <dt className="opacity-70">Expectancy</dt><dd className="font-bold" style={{ color: rColor(s.exp) }}>{fmtR(s.exp)}</dd>
      </dl>
      <div className="mt-1 h-[3px] overflow-hidden rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-slate) 20%, transparent)' }}>
        <div className="sda-bar h-full rounded-full" style={{ width: `${s.rate ?? 0}%`, backgroundColor: color }} />
      </div>
    </div>
  )
  return (
    <div className="sda-in rounded-2xl border px-2 py-2 sm:px-3" style={GLASS}>
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5">
        {col('Next trade after SL', afterSl, '#dc2626', 120)}
        {col('Next trade after TP', afterTp, '#16a34a', 180)}
      </div>
      <p className="mt-2 text-[10px] font-semibold leading-snug" style={MUTED}>{verdict}</p>
    </div>
  )
}
