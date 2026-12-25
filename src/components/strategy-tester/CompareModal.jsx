import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { ChevronRight, GitCompare, X } from 'lucide-react'

const EASE = [0.23, 1, 0.32, 1]

// "Compare options" card; clicking it opens the picker in a popup.
export default function CompareModal({ total, selected, onClear, children }) {
  const [open, setOpen] = useState(false)
  const [root, setRoot] = useState(null)
  const triggerRef = useRef(null)
  const closeRef = useRef(null)

  // Portal into the themed root so the --ta-* colours apply.
  useLayoutEffect(() => {
    setRoot(triggerRef.current?.closest('[data-ta-theme]') || document.body)
  }, [])

  useEffect(() => {
    if (!open) return
    const trigger = triggerRef.current
    closeRef.current?.focus()
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      setOpen(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      trigger?.focus({ preventScroll: true })
    }
  }, [open])

  return (
    <MotionConfig reducedMotion="user">
      <motion.button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.985 }}
        transition={{ duration: 0.16, ease: EASE }}
        className="group my-2 flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left shadow-sm hover:shadow-lg"
        style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--lg-rim, rgba(127,127,127,.25))', color: 'var(--ta-ink)' }}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110" style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}>
          <GitCompare size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-extrabold uppercase">Compare options</span>
          <span className="block text-[10px] font-semibold opacity-70">{total} entries this month · click to pick</span>
        </span>
        {selected > 0 && <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}>{selected} selected</span>}
        <ChevronRight size={16} className="shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
      </motion.button>

      {root && createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              data-st-popover
              className="fixed inset-0 z-[270] flex items-end justify-center sm:items-center sm:p-4"
              style={{ backgroundColor: 'rgba(10,12,20,.48)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={{ duration: 0.2 }}
              onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Compare options"
                className="flex max-h-[92vh] w-full max-w-[1200px] flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-3xl"
                style={{ backgroundColor: 'var(--ta-bg)', borderColor: 'var(--lg-rim, rgba(255,255,255,.6))', color: 'var(--ta-ink)' }}
                initial={{ opacity: 0, scale: 0.95, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.15 } }}
                transition={{ type: 'spring', duration: 0.4, bounce: 0.12 }}
              >
                <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2.5" style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'rgba(127,127,127,.2)' }}>
                  <GitCompare size={15} style={{ color: 'var(--ta-accent)' }} />
                  <h3 className="text-[13px] font-extrabold">Compare options</h3>
                  <span className="text-[10px] font-bold opacity-60">{selected} selected · {total} entries</span>
                  {selected > 0 && (
                    <button type="button" onClick={onClear} className="ml-auto rounded-full border px-2.5 py-1 text-[10px] font-bold active:scale-95" style={{ borderColor: 'var(--ta-accent)' }}>Clear all</button>
                  )}
                  <button ref={closeRef} type="button" aria-label="Close" onClick={() => setOpen(false)} className={`rounded-full p-1.5 hover:rotate-90 hover:bg-black/10 active:scale-90 ${selected > 0 ? '' : 'ml-auto'}`} style={{ transition: 'transform .2s ease-out, background-color .2s ease' }}><X size={15} /></button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">{children}</div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        root,
      )}
    </MotionConfig>
  )
}
