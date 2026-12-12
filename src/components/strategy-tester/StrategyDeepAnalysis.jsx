import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Microscope, X } from 'lucide-react'
import { CountUp } from '../trade-analysis/analysis/primitives'
import { categoriesOf, rowHasOption } from '../../utils/strategyBreakdown'
import { WEEKDAY_COLORS } from '../../utils/strategyTesterFields'
import { DOW_KEYS, SEQ_KEYS, buildTrades, computeStats, fmtR, parseRrr, sequenceInsight, splitByDirection } from '../../utils/strategyDeepStats'
import useMedia from '../terminal/useMedia'
import { CARD, EASE, GLASS, GREEN, MUTED, RED, rColor, rateColor as rateColorOf } from './deepKit'
import { EquityCard, HeatmapCard, KpiStrip, PsychCard } from './DeepAnalysisExtras'

// Same scrollbar space above and below, so the pinned columns line up.
const GUTTER = { scrollbarGutter: 'stable' }

// CSS only, transform + opacity only, so it stays smooth on phones.
const ANIM = `
@keyframes sda-in { from { opacity: 0; transform: translate3d(0, 14px, 0) } to { opacity: 1; transform: none } }
@keyframes sda-bar { from { transform: scaleX(0) } }
.sda-in { animation: sda-in .36s cubic-bezier(.16,1,.3,1) backwards }
.sda-bar { transform-origin: left; animation: sda-bar .6s cubic-bezier(.16,1,.3,1) .12s backwards }
/* Heading letters rise one by one, then a light passes over the underline. */
@keyframes sda-shine { from { transform: translateX(-100%) } to { transform: translateX(350%) } }
.sda-shine { animation: sda-shine 1.1s ease-in-out .55s 2 both }
.sda-card { transition: transform .2s ease }
@media (hover: hover) { .sda-card:hover { transform: translateY(-2px) } }
.sda-row { border-radius: 4px; transition: background-color .15s ease }
@media (hover: hover) { .sda-row:hover { background-color: color-mix(in srgb, var(--ta-slate) 14%, transparent) } }
@media (prefers-reduced-motion: reduce) { .sda-in, .sda-bar, .sda-shine { animation: none } }
`

const WORD = { hidden: {}, shown: { transition: { staggerChildren: 0.028 } } }
const LETTER = {
  hidden: { opacity: 0, y: 9, rotateX: -80 },
  shown: { opacity: 1, y: 0, rotateX: 0, transition: { type: 'spring', stiffness: 520, damping: 24 } },
}

// Animated heading; replays each time it scrolls back into view.
function Title({ text, className = '' }) {
  return (
    <motion.h3 aria-label={text} initial="hidden" whileInView="shown" viewport={{ amount: 0.8 }} className={`inline-flex items-stretch gap-1.5 font-extrabold ${className}`} style={{ color: 'var(--ta-ink)' }}>
      <motion.span aria-hidden variants={{ hidden: { scaleY: 0 }, shown: { scaleY: 1 } }} className="w-[3px] rounded-full" style={{ backgroundColor: 'var(--ta-accent)' }} />
      <span aria-hidden className="relative pb-[3px]">
        <motion.span variants={WORD} className="inline-block whitespace-pre" style={{ perspective: 300 }}>
          {Array.from(text).map((ch, i) => (
            <motion.span key={i} variants={LETTER} className="inline-block">{ch}</motion.span>
          ))}
        </motion.span>
        <motion.span variants={{ hidden: { scaleX: 0 }, shown: { scaleX: 1, transition: { delay: 0.15, duration: 0.45, ease: EASE } } }} className="absolute inset-x-0 bottom-0 h-[2px] origin-left overflow-hidden rounded-full" style={{ backgroundColor: 'var(--ta-ink)' }}>
          <span className="sda-shine block h-full w-1/3" style={{ background: 'linear-gradient(90deg, transparent, #fff, transparent)' }} />
        </motion.span>
      </span>
    </motion.h3>
  )
}

const rateText = (t) => (t.rate == null ? '–' : `${t.rate.toFixed(0)}%`)
const rateColor = (t) => rateColorOf(t.rate)

function SummaryCard({ col, total, hasResult, delay, pick, active }) {
  const t = col.total
  const Tag = pick ? 'button' : 'div'
  return (
    <Tag
      type={pick ? 'button' : undefined}
      onClick={pick}
      aria-pressed={pick ? active : undefined}
      className="sda-in min-w-0 rounded-2xl border px-2.5 py-2 text-left"
      style={{ ...GLASS, borderTop: `3px solid ${col.color}`, animationDelay: `${delay}ms`, ...(pick && active ? { outline: `2px solid ${col.color}`, outlineOffset: -2 } : null) }}
    >
      <div className="flex items-baseline justify-between gap-1">
        <span className="text-[13px] font-extrabold">{col.label}</span>
        <span className="text-[10px] font-bold tabular-nums" style={MUTED}>{total > 0 ? `${((t.count / total) * 100).toFixed(0)}%` : '–'}</span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
        <span className="text-[17px] font-extrabold leading-tight"><CountUp value={t.count} duration={0.6} /></span>
        {hasResult && (
          <span className="text-[10px] font-bold">
            <span style={{ color: GREEN }}>{t.wins} W</span> <span style={{ color: RED }}>{t.losses} L</span>{' '}
            <span style={{ color: rateColor(t) }}>{rateText(t)}</span>
          </span>
        )}
      </div>
      {hasResult && t.count > 0 && (
        <div className="text-[9.5px] font-bold tabular-nums">
          <span style={{ color: rColor(t.netR) }}>{fmtR(t.netR, 1)}</span>
          <span className="opacity-60"> · </span>
          <span style={{ color: rColor(t.exp) }}>{fmtR(t.exp)}</span>
          <span className="opacity-60">/trade</span>
        </div>
      )}
    </Tag>
  )
}

// One small widget: every option of one field, counted inside one column.
// `single` = only one column is on screen, so there is room for every number.
function FieldCard({ options, stats, total, showWL, showR, single }) {
  const wl = single ? 'hidden sm:block' : 'hidden xl:block'
  const head = showWL || showR
  return (
    <div className="sda-card min-w-0 rounded-2xl border px-1.5 py-2 sm:px-3" style={GLASS}>
      {head && (
        <div className="flex justify-end gap-1 text-[8.5px] font-extrabold" style={MUTED}>
          <span className="w-4 text-right sm:w-5">No.</span>
          {showWL && <span className={`${wl} w-5 text-right`}>W</span>}
          {showWL && <span className={`${wl} w-5 text-right`}>L</span>}
          {showWL && <span className="w-6 text-right sm:w-7">Win</span>}
          {showR && <span className="w-11 text-right">Net R</span>}
          {showR && <span className="w-11 text-right">Exp</span>}
        </div>
      )}
      {options.map((o) => {
        const t = stats[o.key]
        const share = total > 0 ? (t.count / total) * 100 : 0
        const color = o.color || 'var(--ta-accent)'
        return (
          <div key={o.key} className="sda-row relative py-[2px]" style={{ opacity: t.count ? 1 : 0.62 }}>
            <div className="flex items-center gap-0.5 text-[9px] font-semibold tabular-nums sm:gap-1 sm:text-[10.5px]">
              <span className="hidden h-1.5 w-1.5 shrink-0 rounded-full sm:block" style={{ backgroundColor: color }} />
              <span className="min-w-0 flex-1 truncate leading-tight" title={o.label}>{o.label}</span>
              <span className="w-4 text-right font-bold sm:w-5">{t.count}</span>
              {showWL && (
                <>
                  <span className={`${wl} w-5 text-right`} style={{ color: GREEN }}>{t.wins}</span>
                  <span className={`${wl} w-5 text-right`} style={{ color: RED }}>{t.losses}</span>
                  <span className="w-6 text-right font-bold sm:w-7" style={{ color: rateColor(t) }}>{rateText(t)}</span>
                </>
              )}
              {showR && (
                <>
                  <span className="w-11 text-right font-bold" style={{ color: rColor(t.netR) }}>{t.count ? fmtR(t.netR, 1) : '–'}</span>
                  <span className="w-11 text-right font-bold" style={{ color: rColor(t.exp) }}>{t.count ? fmtR(t.exp) : '–'}</span>
                </>
              )}
            </div>
            <div className="sda-bar h-[2px] rounded-full" style={{ width: `${share}%`, backgroundColor: color }} />
          </div>
        )
      })}
    </div>
  )
}

const SEQ_COLORS = ['#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444']

// "Deep analysis" window: KPIs, equity curve, then every field's options split into All | Buy | Sell.
export default function StrategyDeepAnalysis({ strategy, strategyEntries, extraRows, year, month, monthLabel, onClose, panelClass = '', panelStyle }) {
  const [scope, setScope] = useState('month')
  const [colIdx, setColIdx] = useState(0)
  // Under 900px three side-by-side columns get cramped: show one at a time and let the top cards pick it.
  const single = useMedia('(max-width: 899px)')
  const closeRef = useRef(null)
  const closeFn = useRef(onClose)
  useEffect(() => {
    closeFn.current = onClose
  })

  useEffect(() => {
    const before = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && closeFn.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      before?.focus?.()
    }
  }, [])

  const data = useMemo(() => {
    const all = categoriesOf(strategy)
    const built = buildTrades(strategy, strategyEntries, { year, month, scope, extraRows })
    const { trades, hasResult, useSl, fields: F } = built
    const bs = all.find((c) => c.type === 'buysell')
    const split = splitByDirection(trades)
    const columns = [{ id: 'all', label: 'All', color: 'var(--ta-ink)', trades: split.all }]
    if (bs) {
      columns.push({ id: 'buy', label: 'Buy', color: '#16a34a', trades: split.buy })
      columns.push({ id: 'sell', label: 'Sell', color: '#dc2626', trades: split.sell })
    }
    for (const col of columns) col.total = computeStats(col.trades)

    // options x columns -> stats. `pred(trade, optionKey)` says whether a trade belongs to the option.
    const table = (options, pred) => columns.map((col) => Object.fromEntries(options.map((o) => [o.key, computeStats(col.trades.filter((t) => pred(t, o.key)))])))

    // Buy/Sell is already the columns, so it is not repeated as a row.
    const fields = all.filter((c) => c !== bs).map((cat) => {
      let options = cat.options
      let pred = (t, k) => rowHasOption(t.row, cat, k)
      const isRrr = !!F.rrr && cat.fieldId === F.rrr.id
      if (cat.type === 'rrr') {
        // Values that aren't in the preset list (e.g. 1:15, 1:20 +) still get their own row.
        const known = new Set(options.map((o) => o.key))
        const extra = [...new Set(trades.map((t) => t.row[cat.fieldId]).filter((v) => typeof v === 'string' && v && !known.has(v)))]
        options = [...options, ...extra.map((v) => ({ key: v, label: v }))]
      }
      if (isRrr) {
        // Targets with no RRR are 0R: shown on their own row so they don't blur the real buckets.
        options = [...options].sort((x, y) => (parseRrr(x.label) ?? 1e9) - (parseRrr(y.label) ?? 1e9))
        options.push({ key: '__unlogged', label: 'Unlogged', color: '#64748b' })
        pred = (t, k) => (k === '__unlogged' ? t.unlogged : rowHasOption(t.row, cat, k))
      }
      const stats = table(options, pred)
      // Busiest first, in the same order across the three columns (RRR stays low -> high).
      if (!isRrr) options = [...options].sort((x, y) => stats[0][y.key].count - stats[0][x.key].count)
      return { ...cat, options, stats }
    })

    const dowKeys = DOW_KEYS.filter((k) => ['MON', 'TUE', 'WED', 'THU', 'FRI'].includes(k) || trades.some((t) => t.dowKey === k))
    const dowOrder = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].filter((k) => dowKeys.includes(k))
    const dowOptions = dowOrder.map((k) => ({ key: k, label: k, color: WEEKDAY_COLORS[DOW_KEYS.indexOf(k)] }))
    const seqOptions = SEQ_KEYS.map((k, i) => ({ key: k, label: k, color: SEQ_COLORS[i] }))

    // The field that decides win/loss would only ever read 0% / 100% against itself.
    const resultField = useSl ? F.sl.id : F.oc?.id
    const zero = computeStats([])
    return {
      columns,
      fields,
      trades,
      hasResult,
      resultField,
      total: trades.length,
      stats: { all: columns[0].total, buy: columns[1]?.total ?? zero, sell: columns[2]?.total ?? zero },
      hasDir: !!bs,
      dow: { options: dowOptions, stats: table(dowOptions, (t, k) => t.dowKey === k) },
      seq: { options: seqOptions, stats: table(seqOptions, (t, k) => t.seqKey === k) },
      insight: hasResult ? sequenceInsight(trades) : null,
      unresulted: built.unresulted,
      unlogged: built.unlogged,
      hasSession: !!F.session,
    }
  }, [strategy, strategyEntries, extraRows, year, month, scope])

  const shownIdx = single ? [Math.min(colIdx, data.columns.length - 1)] : data.columns.map((_, i) => i)
  const grid = { gridTemplateColumns: `repeat(${shownIdx.length}, minmax(0, 1fr))` }
  const tables = (options, stats, { showWL = data.hasResult, showR = data.hasResult } = {}) => (
    <div className="grid items-start gap-1.5 sm:gap-2.5" style={grid}>
      {shownIdx.map((i) => (
        <FieldCard key={data.columns[i].id} options={options} stats={stats[i]} total={data.columns[i].total.count} showWL={showWL} showR={showR} single={single} />
      ))}
    </div>
  )
  const section = (key, title, body, delay) => (
    <section key={key} className="sda-in pt-3" style={{ animationDelay: `${delay}ms` }}>
      <Title text={title} className="mb-1.5 text-[13px]" />
      {body}
    </section>
  )

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.24, ease: EASE }}
      role="dialog"
      aria-modal="true"
      aria-label="Deep analysis"
      className={`fixed inset-0 z-[250] flex flex-col overflow-hidden ${panelClass}`}
      style={{ ...panelStyle, color: 'var(--ta-ink)' }}
    >
      <style>{ANIM}</style>
      <div className="flex shrink-0 items-center gap-1.5 border-b px-2 py-2 sm:gap-2 sm:px-3" style={CARD}>
        <Microscope size={14} className="hidden shrink-0 sm:block" style={{ color: 'var(--ta-accent)' }} />
        <Title text="Deep analysis" className="text-[12px] sm:text-[14px]" />
        <div className="ml-auto flex rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
          {[['month', monthLabel], ['all', 'All months']].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={scope === id}
              onClick={() => setScope(id)}
              className="relative whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-bold sm:px-2.5 sm:text-[10px]"
              style={{ color: scope === id ? '#fffcf2' : 'var(--ta-ink)', transition: 'color .15s ease' }}
            >
              {scope === id && <motion.span layoutId="sda-scope" transition={{ type: 'spring', stiffness: 640, damping: 40 }} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)' }} />}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 transition-transform hover:bg-black/10 active:scale-90">
          <X size={14} />
        </button>
      </div>

      {/* All | Buy | Sell stays put; only the sections below scroll. On narrow screens these cards pick the column. */}
      {data.total > 0 && (
        <div className="shrink-0 overflow-hidden border-b px-2.5 pb-3.5 pt-2.5" style={{ ...GUTTER, borderColor: CARD.borderColor }}>
          <div className="grid gap-1.5 sm:gap-2.5" style={{ gridTemplateColumns: `repeat(${data.columns.length}, minmax(0, 1fr))` }}>
            {data.columns.map((col, i) => (
              <SummaryCard key={col.id} col={col} total={data.total} hasResult={data.hasResult} delay={60 + i * 50} pick={single && data.columns.length > 1 ? () => setColIdx(i) : undefined} active={shownIdx[0] === i} />
            ))}
          </div>
        </div>
      )}

      <div key={scope} className="ta-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-6" style={GUTTER}>
        {data.total === 0 ? (
          <p className="sda-in py-8 text-center text-[11px]" style={MUTED}>
            Nothing logged here yet. Try “All months”.
            {data.unresulted > 0 && ` ${data.unresulted} row${data.unresulted === 1 ? ' has' : 's have'} a direction but no SL / Target yet.`}
          </p>
        ) : (
          <>
            {data.hasResult && (
              <div className="pt-3">
                <KpiStrip stats={data.stats} hasDir={data.hasDir} />
                {(data.unresulted > 0 || data.unlogged > 0) && (
                  <p className="mt-1.5 px-1 text-[9.5px] font-semibold leading-snug opacity-75" style={MUTED}>
                    {data.unresulted > 0 && `${data.unresulted} row${data.unresulted === 1 ? '' : 's'} with a direction but no SL / Target ${data.unresulted === 1 ? 'is' : 'are'} not counted. `}
                    {data.unlogged > 0 && `${data.unlogged} Target${data.unlogged === 1 ? '' : 's'} without an RRR count as 0R.`}
                  </p>
                )}
              </div>
            )}
            {data.hasResult && section('equity', 'Equity curve & drawdown', <EquityCard trades={data.trades} />, 90)}
            {data.hasResult && section('dow', 'Day of week', tables(data.dow.options, data.dow.stats), 130)}
            {data.hasResult &&
              section(
                'seq',
                'Trade sequence of the day',
                <>
                  {tables(data.seq.options, data.seq.stats)}
                  {data.insight && <p className="mt-1.5 px-1 text-[10px] font-semibold leading-snug" style={MUTED}>{data.insight}</p>}
                </>,
                170,
              )}
            {data.hasResult && (
              <div className="grid gap-x-2.5 md:grid-cols-2">
                {section('heat', 'Session × Direction', <HeatmapCard trades={data.trades} hasSessionField={data.hasSession} />, 210)}
                {section('psy', 'Next-trade psychology', <PsychCard trades={data.trades} />, 250)}
              </div>
            )}
            {single && data.columns.length > 1 && (
              <p className="px-1 pt-3 text-[9.5px] font-semibold opacity-70" style={MUTED}>Tables show {data.columns[shownIdx[0]].label}. Tap All, Buy or Sell above to switch.</p>
            )}
            {data.fields.map((cat, n) =>
              section(
                cat.fieldId,
                cat.label,
                tables(cat.options, cat.stats, { showWL: data.hasResult && cat.fieldId !== data.resultField, showR: data.hasResult }),
                290 + Math.min(n, 6) * 55,
              ),
            )}
          </>
        )}
      </div>
    </motion.div>
  )
}
