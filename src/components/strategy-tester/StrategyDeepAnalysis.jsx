import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Microscope, X } from 'lucide-react'
import { categoriesOf, rowHasOption, rowHasValue, rowsForMonth } from '../../utils/strategyBreakdown'

const EASE = [0.16, 1, 0.3, 1]
const GREEN = '#15803d'
const RED = '#b91c1c'
const CARD = { backgroundColor: 'var(--ta-surface)', borderColor: 'color-mix(in srgb, var(--ta-slate) 30%, transparent)' }
const MUTED = { color: 'var(--ta-slate)' }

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
const rateColor = (t) => (t.rate == null ? 'var(--ta-slate)' : t.rate >= 50 ? GREEN : RED)

function SummaryCard({ col, total, hasResult }) {
  const t = col.total
  return (
    <div className="rounded-xl border px-2 py-1.5" style={{ ...CARD, borderTop: `3px solid ${col.color}` }}>
      <div className="flex items-baseline justify-between gap-1">
        <span className="text-[11px] font-bold">{col.label}</span>
        <span className="text-[8.5px] tabular-nums" style={MUTED}>{total > 0 ? `${((t.count / total) * 100).toFixed(0)}%` : '–'}</span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
        <span className="text-[17px] font-extrabold leading-tight">{t.count}</span>
        {hasResult && (
          <span className="text-[9px] font-semibold">
            <span style={{ color: GREEN }}>{t.wins} W</span> <span style={{ color: RED }}>{t.losses} L</span>{' '}
            <span style={{ color: rateColor(t) }}>{rateText(t)}</span>
          </span>
        )}
      </div>
    </div>
  )
}

// One small widget: every option of one field, counted inside one column.
function FieldCard({ options, stats, total, hasResult }) {
  return (
    <div className="min-w-0 rounded-xl border px-1.5 py-1 sm:px-2" style={CARD}>
      {hasResult && (
        <div className="flex justify-end gap-1 text-[7.5px] font-bold" style={MUTED}>
          <span className="w-4 text-right sm:w-5">No.</span>
          <span className="hidden w-5 text-right sm:block">W</span>
          <span className="hidden w-5 text-right sm:block">L</span>
          <span className="w-6 text-right sm:w-7">Win</span>
        </div>
      )}
      {options.map((o) => {
        const t = stats[o.key]
        const share = total > 0 ? (t.count / total) * 100 : 0
        const color = o.color || 'var(--ta-accent)'
        return (
          <div key={o.key} className="relative py-[2px]" style={{ opacity: t.count ? 1 : 0.45 }}>
            <div className="flex items-center gap-1 text-[9px] tabular-nums">
              <span className="hidden h-1.5 w-1.5 shrink-0 rounded-full sm:block" style={{ backgroundColor: color }} />
              <span className="min-w-0 flex-1 truncate font-medium leading-tight" title={o.label}>{o.label}</span>
              <span className="w-4 text-right font-bold sm:w-5">{t.count}</span>
              {hasResult && (
                <>
                  <span className="hidden w-5 text-right sm:block" style={{ color: GREEN }}>{t.wins}</span>
                  <span className="hidden w-5 text-right sm:block" style={{ color: RED }}>{t.losses}</span>
                  <span className="w-6 text-right sm:w-7 font-bold" style={{ color: rateColor(t) }}>{rateText(t)}</span>
                </>
              )}
            </div>
            <div className="h-[2px] rounded-full" style={{ width: `${share}%`, backgroundColor: color }} />
          </div>
        )
      })}
    </div>
  )
}

// "Deep analysis" window: every field's options split into All | Buy | Sell.
export default function StrategyDeepAnalysis({ strategy, strategyEntries, year, month, monthLabel, onClose, panelClass = '', panelStyle }) {
  const [scope, setScope] = useState('month')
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
    return { columns, fields, total: rows.length, hasResult: useSl || !!oc, resultField }
  }, [strategy, strategyEntries, year, month, scope])

  const grid = { gridTemplateColumns: `repeat(${data.columns.length}, minmax(0, 1fr))` }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-[250] flex items-center justify-center p-2 sm:p-5"
      style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 14, scale: 0.98 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 8 }}
        transition={{ duration: 0.22, ease: EASE }}
        role="dialog"
        aria-modal="true"
        aria-label="Deep analysis"
        className={`flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl shadow-2xl ${panelClass}`}
        style={{ ...panelStyle, color: 'var(--ta-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2" style={CARD}>
          <Microscope size={14} style={{ color: 'var(--ta-accent)' }} />
          <span className="text-[12px] font-bold">Deep analysis</span>
          <div className="ml-auto flex rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
            {[['month', monthLabel], ['all', 'All months']].map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={scope === id}
                onClick={() => setScope(id)}
                className="rounded-full px-2.5 py-1 text-[9.5px] font-semibold"
                style={scope === id ? { backgroundColor: 'var(--ta-accent)', color: '#fffcf2' } : undefined}
              >
                {label}
              </button>
            ))}
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-black/10">
            <X size={14} />
          </button>
        </div>

        <div className="ta-scroll min-h-0 flex-1 overflow-y-auto p-2.5">
          {data.total === 0 ? (
            <p className="py-8 text-center text-[11px]" style={MUTED}>Nothing logged here yet. Try “All months”.</p>
          ) : (
            <>
              <div className="grid gap-1.5" style={grid}>
                {data.columns.map((col) => (
                  <SummaryCard key={col.id} col={col} total={data.total} hasResult={data.hasResult} />
                ))}
              </div>
              {data.fields.map((cat) => (
                <section key={cat.fieldId} className="mt-3">
                  <h3 className="mb-1 text-[10.5px] font-bold">{cat.label}</h3>
                  <div className="grid items-start gap-1.5" style={grid}>
                    {data.columns.map((col, i) => (
                      <FieldCard key={col.id} options={cat.options} stats={cat.stats[i]} total={col.total.count} hasResult={data.hasResult && cat.fieldId !== data.resultField} />
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
