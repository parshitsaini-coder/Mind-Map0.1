import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SPRING = { type: 'spring', stiffness: 520, damping: 30 }

// Left-click on the DATE header → pick the month (and year) the table shows.
// Picking a month applies it and closes the popup.
export default function MonthPickerPopup({ x, y, onClose }) {
  const curYear = useStrategyTesterStore((s) => s.year)
  const curMonth = useStrategyTesterStore((s) => s.month)
  const [year, setYear] = useState(curYear)
  const [pos, setPos] = useState(null)
  const popRef = useRef(null)
  const rootRef = useRef(document.querySelector('[data-ta-theme]') || document.body)
  const now = new Date()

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
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1, transition: { ...SPRING, delay: m * 0.015 } }}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              className="rounded-lg px-1 py-1.5 text-[10px] font-semibold"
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
    </motion.div>,
    rootRef.current
  )
}
