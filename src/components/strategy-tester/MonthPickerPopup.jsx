import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { AnimatedNumber } from '../trade-analysis/motionKit'
import { isValueFilled, daysInMonth } from '../../utils/strategyTesterFields'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SPRING = { type: 'spring', stiffness: 520, damping: 30 }
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

// Entries logged in one month, per strategy. An "entry" is one row (a date,
// or an extra entry on a date) that has at least one filled field.
function countMonth(strategies, entries, year, m) {
  const prefix = `${year}-${String(m + 1).padStart(2, '0')}-`
  const per = strategies.map((st) => {
    const own = entries?.[st.id] || {}
    let n = 0
    const days = new Set()
    for (const key of Object.keys(own)) {
      if (key.startsWith('__') || !key.startsWith(prefix)) continue
      const row = own[key]
      if (!row) continue
      if (st.fields.some((f) => isValueFilled(f.type, row[f.id]))) {
        n++
        days.add(key.slice(0, 10))
      }
    }
    return { id: st.id, name: st.name, entries: n, days: days.size }
  })
  return {
    total: per.reduce((a, r) => a + r.entries, 0),
    per,
  }
}

// Left-click on the DATE header → pick the month (and year) the table shows.
// Picking a month applies it and closes the popup.
export default function MonthPickerPopup({ x, y, onClose }) {
  const curYear = useStrategyTesterStore((s) => s.year)
  const curMonth = useStrategyTesterStore((s) => s.month)
  const strategies = useStrategyTesterStore((s) => s.strategies)
  const entries = useStrategyTesterStore((s) => s.entries)
  const tableStrategyId = useStrategyTesterStore((s) => s.tableStrategyId)
  const [hover, setHover] = useState(null) // { m, side, top, left }
  const [year, setYear] = useState(curYear)
  const [pos, setPos] = useState(null)
  const popRef = useRef(null)
  const rootRef = useRef(document.querySelector('[data-ta-theme]') || document.body)
  const now = new Date()
  const counts = useMemo(() => {
    // The table shows one strategy at a time, so the badges count only that one.
    const shown = strategies.filter((st) => !st.hidden)
    const active = shown.find((st) => st.id === tableStrategyId) || shown[0]
    return Array.from({ length: 12 }, (_, m) => countMonth(active ? [active] : [], entries, year, m))
  }, [strategies, entries, year, tableStrategyId])

  useLayoutEffect(() => {
    const root = rootRef.current.getBoundingClientRect()
    const W = 224
    const H = popRef.current?.offsetHeight || 230
    const left = Math.max(8, Math.min(x, window.innerWidth - W - 8))
    const top = Math.max(8, Math.min(y, window.innerHeight - H - 8))
    setPos({ left: left - root.left, top: top - root.top })
  }, [x, y])

  useEffect(() => {
    const onDown = (e) => {
      if (!popRef.current?.contains(e.target)) onClose()
    }
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const showTip = (e, m) => {
    const pr = popRef.current?.getBoundingClientRect()
    const br = e.currentTarget.getBoundingClientRect()
    if (!pr) return
    const TW = 168
    let side = 'right'
    if (pr.right + TW + 12 > window.innerWidth) side = pr.left - TW - 12 >= 0 ? 'left' : 'below'
    setHover({ m, side, top: br.top - pr.top + br.height / 2, left: br.left - pr.left + br.width / 2 })
  }

  const pick = (m) => {
    useStrategyTesterStore.setState({ year, month: m })
    onClose()
  }
  const goToday = () => {
    useStrategyTesterStore.setState({ year: now.getFullYear(), month: now.getMonth() })
    onClose()
  }

  return createPortal(
    <motion.div
      ref={popRef}
      data-st-popover
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation() }}
      initial={{ opacity: 0, scale: 0.92, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
      transition={SPRING}
      className="ta-glass-popover fixed z-[100] flex w-56 flex-col gap-2 rounded-xl border p-2.5 shadow-xl"
      style={{
        left: pos?.left ?? -9999,
        top: pos?.top ?? -9999,
        transformOrigin: 'top left',
        backgroundColor: 'var(--lg-pop, var(--ta-surface))',
        borderColor: 'var(--ta-slate)',
        color: 'var(--ta-ink)',
      }}
    >
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide" style={{ color: 'var(--ta-slate)' }}>
          <CalendarDays size={10} /> Select month
        </p>
        <button type="button" onClick={onClose} aria-label="Close" style={{ color: 'var(--ta-slate)' }}>
          <X size={10} />
        </button>
      </div>

      <div className="flex items-center justify-between rounded-full px-1 py-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
        <motion.button type="button" whileTap={{ scale: 0.85 }} whileHover={{ x: -1 }} onClick={() => setYear((v) => v - 1)} aria-label="Previous year" className="flex rounded-full p-1">
          <ChevronLeft size={13} />
        </motion.button>
        <motion.span key={year} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="text-xs font-bold tabular-nums">
          {year}
        </motion.span>
        <motion.button type="button" whileTap={{ scale: 0.85 }} whileHover={{ x: 1 }} onClick={() => setYear((v) => v + 1)} aria-label="Next year" className="flex rounded-full p-1">
          <ChevronRight size={13} />
        </motion.button>
      </div>

      <div className="grid grid-cols-4 gap-1">
        {MONTHS.map((name, m) => {
          const selected = year === curYear && m === curMonth
          const isNow = year === now.getFullYear() && m === now.getMonth()
          return (
            <motion.button
              key={name}
              type="button"
              data-month={m}
              onClick={() => pick(m)}
              onMouseEnter={(e) => showTip(e, m)}
              onMouseLeave={() => setHover((h) => (h && h.m === m ? null : h))}
              onFocus={(e) => showTip(e, m)}
              onBlur={() => setHover(null)}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1, transition: { ...SPRING, delay: m * 0.015 } }}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              className="relative rounded-lg px-1 py-1.5 text-[10px] font-semibold"
              style={
                selected
                  ? { backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }
                  : {
                      backgroundColor: 'color-mix(in srgb, var(--ta-ink) 6%, transparent)',
                      color: 'var(--ta-ink)',
                      boxShadow: isNow ? 'inset 0 0 0 1.5px var(--ta-accent)' : 'none',
                    }
              }
            >
              {name}
              {counts[m].total > 0 && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ ...SPRING, delay: 0.15 + m * 0.015 }}
                  className="absolute -right-1 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-0.5 text-[7.5px] font-bold leading-none"
                  style={{ backgroundColor: selected ? '#fffcf2' : 'var(--ta-accent)', color: selected ? 'var(--ta-accent)' : '#fffcf2' }}
                >
                  {counts[m].total}
                </motion.span>
              )}
            </motion.button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={goToday}
        className="rounded-lg py-1 text-[10px] font-semibold"
        style={{ backgroundColor: 'color-mix(in srgb, var(--ta-accent) 14%, transparent)', color: 'var(--ta-ink)' }}
      >
        This month
      </button>

      <AnimatePresence>
        {hover && (() => {
          const c = counts[hover.m]
          const dim = daysInMonth(year, hover.m)
          const style =
            hover.side === 'right'
              ? { left: 'calc(100% + 8px)', top: hover.top, transform: 'translateY(-50%)', transformOrigin: 'left center' }
              : hover.side === 'left'
                ? { right: 'calc(100% + 8px)', top: hover.top, transform: 'translateY(-50%)', transformOrigin: 'right center' }
                : { left: Math.max(0, Math.min(hover.left - 84, 56 * 4 - 168)), top: '100%', marginTop: 8, transformOrigin: 'top center' }
          return (
            <motion.div
              key={hover.m}
              role="tooltip"
              initial={{ opacity: 0, scale: 0.85, x: hover.side === 'right' ? -8 : hover.side === 'left' ? 8 : 0, y: hover.side === 'below' ? -6 : 0 }}
              animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.1 } }}
              transition={SPRING}
              className="pointer-events-none absolute z-10 w-[168px] rounded-xl border p-2 shadow-xl"
              style={{
                ...style,
                backgroundColor: 'var(--lg-pop, var(--ta-surface))',
                borderColor: 'color-mix(in srgb, var(--ta-accent) 40%, var(--ta-slate))',
                color: 'var(--ta-ink)',
              }}
            >
              <p className="text-[9px] font-bold uppercase tracking-wide" style={{ color: 'var(--ta-slate)' }}>
                {FULL_MONTHS[hover.m]} {year}
              </p>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className="text-[22px] font-extrabold leading-none tabular-nums" style={{ color: c.total ? 'var(--ta-accent)' : 'var(--ta-slate)' }}>
                  <AnimatedNumber value={c.total} />
                </span>
                <span className="text-[10px] font-semibold">{c.total === 1 ? 'entry' : 'entries'}</span>
              </div>
              <div className="mt-1.5 flex flex-col gap-1">
                {c.per.map((r, i) => (
                  <div key={r.id} className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2 text-[9px]">
                      <span className="min-w-0 truncate font-semibold">{r.name}</span>
                      <span className="shrink-0 tabular-nums" style={{ color: 'var(--ta-slate)' }}>
                        {r.entries} · {r.days}/{dim}d
                      </span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-ink) 10%, transparent)' }}>
                      <motion.div
                        className="h-full rounded-full"
                        style={{ backgroundColor: 'var(--ta-accent)', transformOrigin: 'left' }}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: Math.min(1, r.days / dim) }}
                        transition={{ type: 'spring', stiffness: 160, damping: 20, delay: 0.05 + i * 0.05 }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {c.total === 0 && (
                <p className="mt-1 text-[9px]" style={{ color: 'var(--ta-slate)' }}>
                  Nothing logged yet.
                </p>
              )}
            </motion.div>
          )
        })()}
      </AnimatePresence>
    </motion.div>,
    rootRef.current
  )
}
