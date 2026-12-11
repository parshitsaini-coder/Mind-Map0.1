import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, ChevronLeft, ChevronRight, Crosshair } from 'lucide-react'
import { daysInMonth, dateKey, MONTH_NAMES, WEEKDAY_SHORT } from '../../utils/strategyTesterFields'
import { dayTotals } from '../../utils/strategyBreakdown'
import { CountUp } from '../trade-analysis/analysis/primitives'
import { DayDetailPopup } from '../strategy-tester/StrategyCalendar'

const EASE = [0.23, 1, 0.32, 1]
const SL = '#dc2626'
const TP = '#16a34a'
// Deeper shades for the numbers printed inside the day boxes, so they stay readable on glass themes.
const SL_DARK = '#7f1d1d'
const TP_DARK = '#14532d'
const AMBER_DARK = '#78350f'
const SPAN = 4 // months shown at once

// Wrapper variants: month cards rise in one after another, then every day cell
// pops in with a tiny stagger. whileInView replays them each time it scrolls in.
const cardV = {
  hide: { opacity: 0, y: 26, scale: 0.96 },
  show: (i) => ({ opacity: 1, y: 0, scale: 1, transition: { duration: 0.5, delay: i * 0.1, ease: EASE, when: 'beforeChildren' } }),
}
const gridV = { hide: {}, show: { transition: { staggerChildren: 0.014, delayChildren: 0.15 } } }
const cellV = {
  hide: { opacity: 0, scale: 0.55, y: 6 },
  show: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 520, damping: 26 } },
}

const idxToYm = (idx) => [Math.floor(idx / 12), idx % 12]

// Tint of a day by what its entries ended as: more Target = green, more SL = red,
// level = amber, logged but no SL/Target picked = accent.
function tone(t) {
  if (!t.entries) return null
  if (t.hasSl && t.target > t.sl) return { fg: TP_DARK, bg: 'rgba(22,163,74,0.30)' }
  if (t.hasSl && t.sl > t.target) return { fg: SL_DARK, bg: 'rgba(220,38,38,0.28)' }
  if (t.hasSl && t.sl === t.target && t.sl > 0) return { fg: AMBER_DARK, bg: 'rgba(217,119,6,0.30)' }
  return { fg: 'var(--ta-accent)', bg: 'color-mix(in srgb, var(--ta-accent) 13%, transparent)' }
}

function buildMonth(strategy, strategyEntries, year, month) {
  const n = daysInMonth(year, month)
  const lead = new Date(year, month, 1).getDay()
  const cells = Array.from({ length: lead }, () => null)
  const sum = { entries: 0, sl: 0, target: 0, days: 0 }
  for (let day = 1; day <= n; day++) {
    const totals = dayTotals(strategy, strategyEntries, dateKey(year, month, day))
    sum.entries += totals.entries
    sum.sl += totals.sl
    sum.target += totals.target
    if (totals.entries) sum.days++
    cells.push({ day, totals })
  }
  return { cells, sum, hasSl: cells.some((c) => c?.totals.hasSl) }
}

function Pill({ color, children }) {
  return (
    <span className="rounded-full px-1.5 py-[2px] text-[9px] font-bold tabular-nums leading-none" style={{ backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
      {children}
    </span>
  )
}

function MonthCard({ i, strategy, strategyEntries, idx, selected, onOpen }) {
  const [year, month] = idxToYm(idx)
  const { cells, sum, hasSl } = useMemo(() => buildMonth(strategy, strategyEntries, year, month), [strategy, strategyEntries, year, month])
  const today = new Date()
  const isThisMonth = today.getFullYear() === year && today.getMonth() === month
  const decided = sum.sl + sum.target
  const tpPct = decided ? (sum.target / decided) * 100 : 0
  const slPct = decided ? 100 - tpPct : 0

  return (
    <motion.div
      custom={i}
      variants={cardV}
      initial="hide"
      whileInView="show"
      viewport={{ once: false, amount: 0.15 }}
      whileHover={{ y: -3, transition: { duration: 0.2 } }}
      className="flex snap-start flex-col gap-2 rounded-2xl border p-3 shadow-sm"
      style={{
        backgroundColor: 'var(--ta-surface)',
        borderColor: selected ? 'var(--ta-accent)' : 'var(--ta-slate)',
        boxShadow: selected ? '0 0 0 3px color-mix(in srgb, var(--ta-accent) 14%, transparent)' : undefined,
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wide">
          {MONTH_NAMES[month]} {year}
        </span>
        {isThisMonth && <Pill color="#2563eb">now</Pill>}
        <span className="ml-auto flex flex-wrap items-center gap-1">
          <Pill color="var(--ta-accent)">
            <CountUp value={sum.entries} duration={0.9} /> entries
          </Pill>
          {hasSl && (
            <>
              <Pill color={SL}>
                SL <CountUp value={sum.sl} duration={0.9} />
              </Pill>
              <Pill color={TP}>
                Target <CountUp value={sum.target} duration={0.9} />
              </Pill>
            </>
          )}
        </span>
      </div>

      {hasSl && (
        <div>
          <div className="flex h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-slate) 22%, transparent)' }}>
            <motion.div initial={{ width: 0 }} whileInView={{ width: `${slPct}%` }} viewport={{ once: false }} transition={{ duration: 0.9, delay: 0.2 + i * 0.1, ease: EASE }} style={{ backgroundColor: SL }} />
            <motion.div initial={{ width: 0 }} whileInView={{ width: `${tpPct}%` }} viewport={{ once: false }} transition={{ duration: 0.9, delay: 0.3 + i * 0.1, ease: EASE }} style={{ backgroundColor: TP }} />
          </div>
          <p className="mt-0.5 text-right text-[8.5px]" style={{ color: 'var(--ta-slate)' }}>
            {decided ? (
              <>
                Target hit <b style={{ color: TP }}><CountUp value={tpPct} duration={0.9} suffix="%" /></b> · {sum.days} day{sum.days === 1 ? '' : 's'} logged
              </>
            ) : (
              `${sum.days} day${sum.days === 1 ? '' : 's'} logged`
            )}
          </p>
        </div>
      )}

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAY_SHORT.map((d) => (
          <div key={d} className="text-center text-[8px] font-bold uppercase" style={{ color: 'var(--ta-slate)', opacity: 0.75 }}>
            {d.slice(0, 2)}
          </div>
        ))}
      </div>

      <motion.div variants={gridV} className="grid grid-cols-7 gap-1">
        {cells.map((cell, k) => {
          if (!cell) return <div key={`b${k}`} className="aspect-square 2xl:aspect-[5/4]" />
          const { totals, day } = cell
          const t = tone(totals)
          const isToday = isThisMonth && today.getDate() === day
          return (
            <motion.button
              key={day}
              type="button"
              variants={cellV}
              whileHover={{ scale: 1.14, zIndex: 3, transition: { type: 'spring', stiffness: 500, damping: 18 } }}
              whileTap={{ scale: 0.92 }}
              onClick={() => onOpen({ n: day, ymd: [year, month] }, totals)}
              title={
                totals.entries
                  ? `${day} ${MONTH_NAMES[month]} — ${totals.entries} entr${totals.entries === 1 ? 'y' : 'ies'}${totals.hasSl ? ` · SL ${totals.sl} · Target ${totals.target}` : ''}`
                  : `${day} ${MONTH_NAMES[month]}`
              }
              className="relative flex aspect-square min-h-[34px] flex-col 2xl:aspect-[5/4] items-center justify-center gap-[2px] rounded-lg"
              style={{ backgroundColor: t ? t.bg : 'color-mix(in srgb, var(--ta-slate) 7%, transparent)', outline: isToday ? '1.5px solid var(--ta-accent)' : 'none', outlineOffset: -1 }}
            >
              {isToday && (
                <motion.span
                  className="pointer-events-none absolute inset-0 rounded-lg"
                  style={{ border: '1.5px solid var(--ta-accent)' }}
                  animate={{ scale: [1, 1.22], opacity: [0.7, 0] }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
                />
              )}
              <span className="text-[10px] font-extrabold leading-none 2xl:text-[12px]" style={{ color: t ? t.fg : 'var(--ta-ink)', opacity: t ? 1 : 0.5 }}>
                {day}
              </span>
              {totals.entries > 0 && (
                <span className="absolute right-[3px] top-[2px] text-[8px] font-extrabold leading-none tabular-nums" style={{ color: '#1f1f1f' }}>
                  {totals.entries}
                </span>
              )}
              {totals.hasSl && (totals.sl > 0 || totals.target > 0) && (
                <span className="flex items-center gap-[5px] text-[11px] font-black 2xl:text-[14px] leading-none tabular-nums">
                  {totals.sl > 0 && <span style={{ color: SL_DARK }}>{totals.sl}</span>}
                  {totals.target > 0 && <span style={{ color: TP_DARK }}>{totals.target}</span>}
                </span>
              )}
            </motion.button>
          )
        })}
      </motion.div>
    </motion.div>
  )
}

// Analysis → "Calendar · 4 months": four month calendars at once. Each day shows
// how many entries were logged and how many hit SL (red) and Target (green);
// each month carries its own totals and a SL-vs-Target bar. Tap a day for its
// details. Arrows page 4 months back / forward.
export default function ShareMonthsCalendar({ strategy, entries, year, month }) {
  const [shift, setShift] = useState(0) // months back from the selected month
  const [dir, setDir] = useState(1)
  const [open, setOpen] = useState(null) // { day, totals }
  const selectedIdx = year * 12 + month
  const endIdx = selectedIdx - shift
  const idxs = Array.from({ length: SPAN }, (_, k) => endIdx - (SPAN - 1 - k))
  const [fy, fm] = idxToYm(idxs[0])
  const [ly, lm] = idxToYm(idxs[SPAN - 1])
  const page = (d) => {
    setDir(d)
    setShift((s) => s - d * SPAN)
  }

  const total = useMemo(() => {
    let e = 0
    let sl = 0
    let tp = 0
    for (const idx of idxs) {
      const [y, m] = idxToYm(idx)
      const b = buildMonth(strategy, entries, y, m).sum
      e += b.entries
      sl += b.sl
      tp += b.target
    }
    return { e, sl, tp }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strategy, entries, endIdx])
  const hasSl = strategy.fields.some((f) => f.type === 'sltarget')

  return (
    <section className="mt-5">
      <motion.div className="mb-2 flex flex-wrap items-center gap-1.5" initial={{ opacity: 0, x: -10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: false, amount: 0.8 }} transition={{ duration: 0.35, ease: EASE }}>
        <CalendarDays size={12} style={{ color: 'var(--ta-accent)' }} />
        <span className="text-[10.5px] font-bold uppercase tracking-wide">Calendar · {SPAN} months</span>
        <span className="flex items-center gap-1 text-[9px]" style={{ color: 'var(--ta-slate)' }}>
          {MONTH_NAMES[fm].slice(0, 3)} {fy} – {MONTH_NAMES[lm].slice(0, 3)} {ly}
        </span>
        <span className="ml-auto flex items-center gap-1">
          {hasSl && (
            <>
              <Pill color={SL}>SL <CountUp value={total.sl} duration={0.9} /></Pill>
              <Pill color={TP}>Target <CountUp value={total.tp} duration={0.9} /></Pill>
            </>
          )}
          <Pill color="var(--ta-accent)"><CountUp value={total.e} duration={0.9} /> entries</Pill>
          {[-1, 1].map((d) => (
            <motion.button
              key={d}
              type="button"
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.88 }}
              onClick={() => page(d)}
              title={d < 0 ? 'Previous 4 months' : 'Next 4 months'}
              className="flex h-5 w-5 items-center justify-center rounded-full"
              style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}
            >
              {d < 0 ? <ChevronLeft size={12} /> : <ChevronRight size={12} />}
            </motion.button>
          ))}
        </span>
      </motion.div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={endIdx}
          initial={{ opacity: 0, x: 40 * dir }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 * dir, transition: { duration: 0.14 } }}
          transition={{ duration: 0.28, ease: EASE }}
          className="ta-scroll grid snap-x snap-mandatory auto-cols-[minmax(285px,1fr)] grid-flow-col gap-2 overflow-x-auto pb-2"
        >
          {idxs.map((idx, i) => (
            <MonthCard key={idx} i={i} strategy={strategy} strategyEntries={entries} idx={idx} selected={idx === selectedIdx} onOpen={(day, totals) => setOpen({ day, totals })} />
          ))}
        </motion.div>
      </AnimatePresence>

      {!hasSl && (
        <p className="mt-2 flex items-center gap-1 text-[9px]" style={{ color: 'var(--ta-slate)' }}>
          <Crosshair size={10} /> SL / Target column isn’t part of this view, so only entry counts are shown.
        </p>
      )}

      <p className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[8.5px]" style={{ color: 'var(--ta-slate)' }}>
        <span><b style={{ color: SL_DARK }}>n</b> SL</span>
        <span><b style={{ color: TP_DARK }}>n</b> Target</span>
        <span>small number top-right = entries that day</span>
        <span>tap a day for details</span>
      </p>

      <AnimatePresence>
        {open && <DayDetailPopup strategy={strategy} day={open.day} totals={open.totals} onClose={() => setOpen(null)} />}
      </AnimatePresence>
    </section>
  )
}
