import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { rowHasValue, rowsForMonth } from '../../utils/strategyBreakdown'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SPRING = { type: 'spring', stiffness: 520, damping: 32 }
const SOFT = 'color-mix(in srgb, var(--ta-ink) 7%, transparent)'

// Month + year picker for the Deep analysis window. It works from the props,
// so it also runs on the share link, where there is no owner store.
export default function MonthSelect({ anchor, strategy, strategyEntries, year, month, onPick, onClose }) {
  const [shownYear, setShownYear] = useState(year)
  const selectedRef = useRef(null)
  // A long press opens this under the finger; lifting it must not close it, so
  // the backdrop only closes on a press that started on the backdrop.
  const armed = useRef(false)
  const now = new Date()
  const counts = useMemo(
    () => MONTHS.map((_, m) => rowsForMonth(strategyEntries, shownYear, m).filter((r) => rowHasValue(strategy, r.row)).length),
    [strategy, strategyEntries, shownYear],
  )

  useEffect(() => {
    selectedRef.current?.focus({ preventScroll: true })
    // Capture phase: Escape closes only this popup, not the whole window.
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onClose)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  const width = 240
  const left = Math.max(8, Math.min(anchor.right - width, window.innerWidth - width - 8))

  const arrow = (by, Icon, label) => (
    <motion.button type="button" whileTap={{ scale: 0.85 }} onClick={() => setShownYear((y) => y + by)} aria-label={label} className="flex h-8 w-8 items-center justify-center rounded-full">
      <Icon size={15} />
    </motion.button>
  )

  return (
    <>
      <div
        className="absolute inset-0 z-[264]"
        onPointerDown={() => { armed.current = true }}
        onClick={() => armed.current && onClose()}
        onContextMenu={(e) => { e.preventDefault(); if (armed.current) onClose() }}
      />
      <motion.div
        role="dialog"
        aria-label="Select month"
        initial={{ opacity: 0, scale: 0.92, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -4, transition: { duration: 0.12 } }}
        transition={SPRING}
        onContextMenu={(e) => e.preventDefault()}
        className="absolute z-[265] select-none rounded-2xl border p-2.5"
        style={{
          left,
          top: anchor.bottom + 8,
          width,
          transformOrigin: 'top right',
          backgroundColor: 'var(--lg-base, var(--ssv-solid, #fff))',
          backgroundImage: 'linear-gradient(var(--ta-surface), var(--ta-surface))',
          borderColor: 'color-mix(in srgb, var(--ta-slate) 35%, transparent)',
          boxShadow: '0 22px 48px -18px rgba(20,30,50,0.55), 0 4px 12px -6px rgba(20,30,50,0.3)',
          color: 'var(--ta-ink)',
        }}
      >
        <p className="flex items-center gap-1 px-1 text-[9px] font-bold uppercase tracking-wide">
          <CalendarDays size={11} style={{ color: 'var(--ta-accent)' }} /> Month chunein
        </p>

        <div className="mt-1.5 flex items-center justify-between rounded-full" style={{ backgroundColor: SOFT }}>
          {arrow(-1, ChevronLeft, 'Previous year')}
          <motion.span key={shownYear} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="text-[13px] font-extrabold tabular-nums">
            {shownYear}
          </motion.span>
          {arrow(1, ChevronRight, 'Next year')}
        </div>

        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {MONTHS.map((name, m) => {
            const selected = shownYear === year && m === month
            const isNow = shownYear === now.getFullYear() && m === now.getMonth()
            return (
              <motion.button
                key={`${shownYear}-${name}`}
                ref={selected ? selectedRef : undefined}
                type="button"
                aria-pressed={selected}
                onClick={() => onPick(shownYear, m)}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1, transition: { ...SPRING, delay: m * 0.015 } }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.93 }}
                className="flex flex-col items-center rounded-xl py-1.5 leading-tight"
                style={{
                  backgroundColor: selected ? 'var(--ta-accent)' : SOFT,
                  color: selected ? '#fffcf2' : 'var(--ta-ink)',
                  boxShadow: isNow && !selected ? 'inset 0 0 0 1.5px var(--ta-accent)' : 'none',
                }}
              >
                <span className="text-[11px] font-bold">{name}</span>
                <span className="text-[8.5px] font-semibold tabular-nums" style={{ opacity: counts[m] ? 0.9 : 0.4 }}>
                  {counts[m] ? `${counts[m]} ${counts[m] === 1 ? 'entry' : 'entries'}` : '–'}
                </span>
              </motion.button>
            )
          })}
        </div>

        <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => onPick(now.getFullYear(), now.getMonth())} className="mt-2 w-full rounded-xl py-1.5 text-[10px] font-bold" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-accent) 16%, transparent)' }}>
          This month
        </motion.button>
      </motion.div>
    </>
  )
}
