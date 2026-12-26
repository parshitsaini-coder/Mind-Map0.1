import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { CalendarDays, Rows3, X } from 'lucide-react'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'

const EASE = [0.23, 1, 0.32, 1]
const MODES = [
  ['date', CalendarDays, 'With dates', 'One row for every day of the month'],
  ['rows', Rows3, 'Without dates', 'Just numbered rows'],
]

function Panel({ onClose }) {
  const [mode, setMode] = useState('date')
  const [rows, setRows] = useState('25')
  const count = Math.min(500, Math.max(0, Math.floor(Number(rows) || 0)))
  const ok = mode === 'date' || count > 0
  const create = () => {
    if (!ok) return
    useStrategyTesterStore.getState().addStrategy(mode === 'rows' ? count : 0)
    onClose()
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <motion.div data-st-popover className="fixed inset-0 z-[270] flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(10,12,20,.45)', backdropFilter: 'blur(5px)' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.form role="dialog" aria-modal="true" aria-label="New strategy" onSubmit={(e) => { e.preventDefault(); create() }} className="w-full max-w-sm rounded-3xl border p-4 shadow-2xl" style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)', borderColor: 'rgba(255,255,255,.6)' }} initial={{ opacity: 0, scale: 0.95, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ type: 'spring', duration: 0.4, bounce: 0.15 }}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[14px] font-extrabold">New strategy</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-1 hover:bg-black/10"><X size={15} /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {MODES.map(([id, Icon, title, hint]) => {
            const on = mode === id
            return (
              <motion.button key={id} type="button" aria-pressed={on} onClick={() => setMode(id)} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className="flex flex-col items-center gap-1 rounded-2xl border-2 p-3 text-center transition-colors" style={{ borderColor: on ? 'var(--ta-accent)' : 'rgba(127,127,127,.3)', backgroundColor: on ? 'var(--ta-accent)' : 'var(--ta-surface)', color: on ? '#fffcf2' : 'var(--ta-ink)' }}>
                <motion.span key={String(on)} initial={{ scale: 0.6, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', duration: 0.5, bounce: 0.35 }}>
                  <Icon size={22} />
                </motion.span>
                <span className="text-[12px] font-extrabold">{title}</span>
                <span className="text-[9.5px] font-semibold opacity-75">{hint}</span>
              </motion.button>
            )
          })}
        </div>
        <AnimatePresence initial={false}>
          {mode === 'rows' && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: EASE }} className="overflow-hidden">
              <label className="mt-3 block text-[11px] font-bold">
                How many rows? (1–500)
                <input type="number" min="1" max="500" autoFocus value={rows} onChange={(e) => setRows(e.target.value)} className="mt-1 w-full rounded-xl border px-3 py-1.5 text-[13px] outline-none" style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-accent)' }} />
              </label>
              <div className="mt-1.5 flex gap-1.5">
                {[10, 25, 50, 100].map((n) => (
                  <button key={n} type="button" onClick={() => setRows(String(n))} className="flex-1 rounded-full border py-1 text-[10.5px] font-bold active:scale-95" style={{ borderColor: 'var(--ta-accent)', backgroundColor: count === n ? 'var(--ta-accent)' : 'transparent', color: count === n ? '#fffcf2' : 'var(--ta-ink)' }}>{n}</button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <motion.button type="submit" disabled={!ok} whileTap={{ scale: 0.97 }} className="mt-3 w-full rounded-full py-2 text-[12px] font-extrabold disabled:opacity-40" style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}>Create strategy</motion.button>
      </motion.form>
    </motion.div>
  )
}

export default function NewStrategyPopup({ open, root, onClose }) {
  return createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>{open && <Panel onClose={onClose} />}</AnimatePresence>
    </MotionConfig>,
    root,
  )
}
