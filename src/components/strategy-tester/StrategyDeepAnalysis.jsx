import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronDown, LayoutDashboard, Microscope, Percent, Scale, X } from 'lucide-react'
import { AnimatePresence } from 'framer-motion'
import ProfitSlPopup from './ProfitSlPopup'
import AdvancedDashboard from './AdvancedDashboard'
import MonthSelect from './MonthSelect'
import { CountUp } from '../trade-analysis/analysis/primitives'
import { categoriesOf, rowHasOption, rowHasValue, rowsForMonth } from '../../utils/strategyBreakdown'

const EASE = [0.16, 1, 0.3, 1]
// Mixed with the theme's ink, so they read dark on light themes and bright on dark ones.
const GREEN = 'color-mix(in srgb, #15803d 72%, var(--ta-ink))'
const RED = 'color-mix(in srgb, #b91c1c 72%, var(--ta-ink))'
const CARD = { backgroundColor: 'var(--ta-surface)', borderColor: 'color-mix(in srgb, var(--ta-slate) 30%, transparent)' }
const MUTED = { color: 'var(--ta-ink)' }
// Frosted-glass card, like the Trade Journal cards: light sheen, bright rim and
// a soft drop shadow. No backdrop blur, so scrolling stays smooth. Dark glass
// themes supply their own dimmer rim and sheen through the --lg-* variables.
const GLASS = {
  backgroundColor: 'var(--ta-surface)',
  backgroundImage: 'linear-gradient(150deg, var(--lg-sheen, rgba(255,255,255,0.5)) 0%, transparent 42%, transparent 64%, var(--lg-sheen, rgba(255,255,255,0.3)) 100%)',
  borderColor: 'var(--lg-rim, rgba(255,255,255,0.9))',
  boxShadow: 'inset 0 1px 0 var(--lg-spec, #fff), 0 14px 26px -16px rgba(20,30,50,0.55), 0 2px 6px -3px rgba(20,30,50,0.2)',
}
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

// Count, wins, losses and win % of a list of rows.
function tally(rows, result) {
  let wins = 0
  let losses = 0
  for (const row of rows) {
    const r = result(row)
    if (r === 'win') wins++
    else if (r === 'loss') losses++
  }
  return { count: rows.length, wins, losses, rate: wins + losses > 0 ? (wins / (wins + losses)) * 100 : null }
}

const rateText = (t) => (t.rate == null ? '–' : `${t.rate.toFixed(0)}%`)
const rateColor = (t) => (t.rate == null ? 'var(--ta-ink)' : t.rate >= 50 ? GREEN : RED)

// SL rate: the share of decided trades that hit the stop-loss (100 − win rate).
const slText = (t) => (t.rate == null ? '–' : `${(100 - Number(t.rate.toFixed(0))).toFixed(0)}%`)
const SL_IN = { initial: { opacity: 0, scale: 0.4 }, animate: { opacity: 1, scale: 1 }, transition: { type: 'spring', stiffness: 520, damping: 22 } }

function SummaryCard({ col, total, hasResult, showSl, delay }) {
  const t = col.total
  return (
    <div className="sda-in rounded-2xl border px-2.5 py-2" style={{ ...GLASS, borderTop: `3px solid ${col.color}`, animationDelay: `${delay}ms` }}>
      <div className="flex items-baseline justify-between gap-1">
        <span className="text-[13px] font-extrabold">{col.label}</span>
        <span className="text-[10px] font-bold tabular-nums" style={MUTED}>{total > 0 ? `${((t.count / total) * 100).toFixed(0)}%` : '–'}</span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
        <span className="text-[17px] font-extrabold leading-tight"><CountUp value={t.count} duration={0.6} /></span>
        {hasResult && (
          <span className="text-[10px] font-bold">
            <span style={{ color: GREEN }}>{t.wins} W</span> <span style={{ color: RED }}>{t.losses} L</span>{' '}
            <span style={{ color: rateColor(t) }}>{showSl ? 'Win ' : ''}{rateText(t)}</span>
            {showSl && <motion.span {...SL_IN} className="ml-1.5 inline-block" style={{ color: RED }}>SL {slText(t)}</motion.span>}
          </span>
        )}
      </div>
    </div>
  )
}

// One small widget: every option of one field, counted inside one column.
function FieldCard({ options, stats, total, hasResult, showSl }) {
  return (
    <div className="sda-card min-w-0 rounded-2xl border px-1.5 py-2 sm:px-3" style={GLASS}>
      {hasResult && (
        <div className="flex justify-end gap-1 text-[8.5px] font-extrabold" style={MUTED}>
          <span className="w-4 text-right sm:w-5">No.</span>
          <span className="hidden w-5 text-right sm:block">W</span>
          <span className="hidden w-5 text-right sm:block">L</span>
          <span className="w-6 text-right sm:w-7">Win</span>
          {showSl && <motion.span {...SL_IN} className="w-6 text-right sm:w-7" style={{ color: RED }}>SL</motion.span>}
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
              {hasResult && (
                <>
                  <span className="hidden w-5 text-right sm:block" style={{ color: GREEN }}>{t.wins}</span>
                  <span className="hidden w-5 text-right sm:block" style={{ color: RED }}>{t.losses}</span>
                  <span className="w-6 text-right sm:w-7 font-bold" style={{ color: rateColor(t) }}>{rateText(t)}</span>
                  {showSl && <motion.span {...SL_IN} className="w-6 text-right font-bold sm:w-7" style={{ color: t.rate == null ? 'var(--ta-ink)' : RED }}>{slText(t)}</motion.span>}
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

// "Deep analysis" window: every field's options split into All | Buy | Sell.
export default function StrategyDeepAnalysis({ strategy, strategyEntries, year: startYear, month: startMonth, onClose, panelClass = '', panelStyle }) {
  // Starts on the calendar's month; the dashboard arrows move it from there.
  const [viewDate, setViewDate] = useState(() => new Date(startYear, startMonth, 1))
  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const monthLabel = viewDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })
  const stepMonth = (by) => setViewDate((d) => new Date(d.getFullYear(), d.getMonth() + by, 1))
  const [scope, setScope] = useState('month')
  const [showSl, setShowSl] = useState(false)
  const [psOpen, setPsOpen] = useState(false)
  const [dashOpen, setDashOpen] = useState(false)
  // Month picker: right-click or long-press the month button, or click it again.
  const [pickAt, setPickAt] = useState(null)
  const monthBtn = useRef(null)
  const press = useRef({ timer: 0, long: false })
  const openPicker = () => setPickAt(monthBtn.current.getBoundingClientRect())
  const closePicker = useCallback(() => {
    setPickAt(null)
    monthBtn.current?.focus({ preventScroll: true })
  }, [])
  const pickMonth = (y, m) => {
    setViewDate(new Date(y, m, 1))
    setScope('month')
    closePicker()
  }
  const endPress = () => clearTimeout(press.current.timer)
  useEffect(() => () => clearTimeout(press.current.timer), [])
  const monthProps = {
    ref: monthBtn,
    title: 'Month badalne ke liye right-click karein',
    'aria-haspopup': 'dialog',
    onClick: () => {
      if (press.current.long) press.current.long = false
      else if (scope === 'month') openPicker()
      else setScope('month')
    },
    onContextMenu: (e) => {
      e.preventDefault()
      endPress()
      openPicker()
    },
    onPointerDown: (e) => {
      press.current.long = false
      if (e.pointerType === 'mouse') return
      press.current.timer = setTimeout(() => {
        press.current.long = true
        openPicker()
      }, 450)
    },
    onPointerUp: endPress,
    onPointerLeave: endPress,
    onPointerCancel: endPress,
  }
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
    const rows = (scope === 'month' ? rowsForMonth(strategyEntries, year, month).map((r) => r.row) : Object.values(strategyEntries || {}))
      .filter((row) => rowHasValue(strategy, row))
    const bs = all.find((c) => c.type === 'buysell')
    const sl = all.find((c) => c.type === 'sltarget')
    const oc = all.find((c) => c.type === 'outcome')
    // Same rule as the header's win rate: SL/Target first, else the Result field.
    const useSl = !!sl && rows.some((r) => rowHasOption(r, sl, 'sl') || rowHasOption(r, sl, 'target'))
    const result = (row) => {
      if (useSl) return rowHasOption(row, sl, 'target') ? 'win' : rowHasOption(row, sl, 'sl') ? 'loss' : null
      return oc ? row[oc.fieldId] : null
    }
    const columns = [{ id: 'all', label: 'All', color: 'var(--ta-ink)', rows }]
    if (bs) {
      columns.push({ id: 'buy', label: 'Buy', color: '#16a34a', rows: rows.filter((r) => rowHasOption(r, bs, 'buy')) })
      columns.push({ id: 'sell', label: 'Sell', color: '#dc2626', rows: rows.filter((r) => rowHasOption(r, bs, 'sell')) })
    }
    for (const col of columns) col.total = tally(col.rows, result)

    // Buy/Sell is already the columns, so it is not repeated as a row.
    const fields = all.filter((c) => c !== bs).map((cat) => {
      const stats = columns.map((col) =>
        Object.fromEntries(cat.options.map((o) => [o.key, tally(col.rows.filter((r) => rowHasOption(r, cat, o.key)), result)])),
      )
      // Busiest first, in the same order across the three columns.
      const options = [...cat.options].sort((a, b) => stats[0][b.key].count - stats[0][a.key].count)
      return { ...cat, options, stats }
    })
    // The field that decides win/loss would only ever read 0% / 100% against itself.
    const resultField = useSl ? sl.fieldId : oc?.fieldId
    // The dashboard has its own Month / All months switch, so it gets both row sets and one result rule built on the larger set.
    const rowsAll = Object.values(strategyEntries || {}).filter((row) => rowHasValue(strategy, row))
    const rowsMonth = rowsForMonth(strategyEntries, year, month).map((r) => r.row).filter((row) => rowHasValue(strategy, row))
    const useSlAll = !!sl && rowsAll.some((r) => rowHasOption(r, sl, 'sl') || rowHasOption(r, sl, 'target'))
    const resultAll = (row) => (useSlAll ? (rowHasOption(row, sl, 'target') ? 'win' : rowHasOption(row, sl, 'sl') ? 'loss' : null) : oc ? row[oc.fieldId] : null)
    return { columns, fields, total: rows.length, hasResult: useSl || !!oc, resultField, rows, result, rowsAll, rowsMonth, resultAll }
  }, [strategy, strategyEntries, year, month, scope])

  const grid = { gridTemplateColumns: `repeat(${data.columns.length}, minmax(0, 1fr))` }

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
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b px-2 py-2 sm:gap-2 sm:px-3" style={CARD}>
        <Microscope size={14} className="hidden shrink-0 sm:block" style={{ color: 'var(--ta-accent)' }} />
        <Title text="Deep analysis" className="text-[12px] sm:text-[14px]" />
        {data.hasResult && (
          <button type="button" onClick={() => setPsOpen(true)} className="flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-bold sm:px-2.5 sm:text-[10px]" style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}>
            <Scale size={11} style={{ color: 'var(--ta-accent)' }} /> Profit vs SL
          </button>
        )}
        {data.total > 0 && (
          <button type="button" onClick={() => setDashOpen(true)} className="flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-bold sm:px-2.5 sm:text-[10px]" style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}>
            <LayoutDashboard size={11} style={{ color: 'var(--ta-accent)' }} /> Dashboard
          </button>
        )}
        {data.hasResult && (
          <motion.button type="button" whileTap={{ scale: 0.9 }} aria-pressed={showSl} onClick={() => setShowSl((v) => !v)} title="SL rate dikhayein / chhupayein" className="ml-auto flex items-center gap-0.5 whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-bold sm:px-2.5 sm:text-[10px]" style={{ backgroundColor: showSl ? '#b91c1c' : 'var(--ta-bg)', color: showSl ? '#fffcf2' : 'var(--ta-ink)', transition: 'background-color .18s ease, color .18s ease' }}>
            SL <Percent size={10} />
          </motion.button>
        )}
        <div className={`${data.hasResult ? '' : 'ml-auto '}flex rounded-full p-0.5`} style={{ backgroundColor: 'var(--ta-bg)' }}>
          {[['month', monthLabel], ['all', 'All months']].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={scope === id}
              onClick={() => setScope(id)}
              {...(id === 'month' ? monthProps : null)}
              className="relative select-none whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-bold sm:px-2.5 sm:text-[10px]"
              style={{ color: scope === id ? '#fffcf2' : 'var(--ta-ink)', transition: 'color .15s ease', WebkitTouchCallout: 'none' }}
            >
              {scope === id && <motion.span layoutId="sda-scope" transition={{ type: 'spring', stiffness: 640, damping: 40 }} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)' }} />}
              <span className="relative flex items-center gap-0.5">
                {label}
                {id === 'month' && <ChevronDown size={10} style={{ transform: pickAt ? 'rotate(180deg)' : 'none', transition: 'transform .18s ease' }} />}
              </span>
            </button>
          ))}
        </div>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 transition-transform hover:bg-black/10 active:scale-90">
          <X size={14} />
        </button>
      </div>

      {/* All | Buy | Sell stays put; only the fields below scroll. */}
      {data.total > 0 && (
        <div className="shrink-0 overflow-hidden border-b px-2.5 pb-3.5 pt-2.5" style={{ ...GUTTER, borderColor: CARD.borderColor }}>
          <div className="grid gap-1.5 sm:gap-2.5" style={grid}>
            {data.columns.map((col, i) => (
              <SummaryCard key={col.id} col={col} total={data.total} hasResult={data.hasResult} showSl={showSl} delay={60 + i * 50} />
            ))}
          </div>
        </div>
      )}

      <div key={scope} className="ta-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-6" style={GUTTER}>
        {data.total === 0 ? (
          <p className="sda-in py-8 text-center text-[11px]" style={MUTED}>Nothing logged here yet. Try “All months”.</p>
        ) : (
          data.fields.map((cat, n) => (
            <section key={cat.fieldId} className="sda-in pt-3" style={{ animationDelay: `${120 + Math.min(n, 6) * 55}ms` }}>
              <Title text={cat.label} className="mb-1.5 text-[13px]" />
              <div className="grid items-start gap-1.5 sm:gap-2.5" style={grid}>
                {data.columns.map((col, i) => (
                  <FieldCard key={col.id} options={cat.options} stats={cat.stats[i]} total={col.total.count} hasResult={data.hasResult && cat.fieldId !== data.resultField} showSl={showSl} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
      <AnimatePresence>
        {pickAt && <MonthSelect key="month" anchor={pickAt} strategy={strategy} strategyEntries={strategyEntries} year={year} month={month} onPick={pickMonth} onClose={closePicker} />}
        {psOpen && <ProfitSlPopup strategy={strategy} rows={data.rows} result={data.result} scopeLabel={scope === 'month' ? monthLabel : 'All months'} onClose={() => setPsOpen(false)} />}
        {dashOpen && <AdvancedDashboard strategy={strategy} rowsMonth={data.rowsMonth} rowsAll={data.rowsAll} result={data.resultAll} monthLabel={monthLabel} onStepMonth={stepMonth} initialScope={scope} onClose={() => setDashOpen(false)} />}
      </AnimatePresence>
    </motion.div>
  )
}
