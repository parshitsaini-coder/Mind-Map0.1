import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Trash2, AlertTriangle } from 'lucide-react'

// Animated "are you sure?" popup with Yes / No. Rendered into the themed
// Strategy Tester root ([data-ta-theme]) so it inherits the --ta-* colours.
// Esc / backdrop / No = cancel. Focus starts on "No" so Enter never deletes
// by accident.
export default function ConfirmDeleteDialog({ open, title, name, message, yesLabel = 'Yes, delete', noLabel = 'No, keep it', onYes, onNo }) {
  const noRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const noFn = useRef(onNo)
  useEffect(() => { noFn.current = onNo })
  // Portal into the SAME themed root the trigger lives in (not just the first
  // [data-ta-theme] on the page), so colours always match.
  const anchorRef = useRef(null)
  const [root, setRoot] = useState(null)
  useLayoutEffect(() => {
    if (!open) return
    setRoot(anchorRef.current?.closest('[data-ta-theme]') || document.body)
  }, [open])

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => noRef.current?.focus(), 60)
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); noFn.current?.() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey, true) }
  }, [open])

  const yes = () => {
    if (busy) return
    setBusy(true)
    // let the button's "deleting" squeeze play, then commit
    setTimeout(() => { onYes(); setBusy(false) }, 260)
  }

  const anchor = <span ref={anchorRef} hidden />
  if (!root) return anchor
  return <>{anchor}{createPortal(
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <motion.div
            key="cdd"
            className="fixed inset-0 z-[1000] flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            onMouseDown={(e) => e.target === e.currentTarget && onNo()}
            style={{ backgroundColor: 'rgba(10,12,20,0.45)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)' }}
          >
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="cdd-title"
              aria-describedby="cdd-msg"
              initial={{ opacity: 0, scale: 0.8, y: 24, rotate: -2 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 420, damping: 26 } }}
              exit={{ opacity: 0, scale: 0.9, y: 12, transition: { duration: 0.16, ease: 'easeIn' } }}
              className="relative w-full max-w-[340px] overflow-hidden rounded-2xl border px-5 pb-4 pt-6 text-center shadow-2xl"
              style={{
                borderColor: 'var(--ta-slate)',
                backgroundColor: 'var(--lg-pop, #ffffff)',
                backgroundImage: 'linear-gradient(var(--ta-surface), var(--ta-surface))',
                color: 'var(--ta-ink)',
              }}
            >
              {/* red glow behind the icon */}
              <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-28 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(239,68,68,0.28), transparent)' }} />

              {/* icon: pops in, pings, trash wobbles */}
              <div className="relative mx-auto mb-3 flex h-14 w-14 items-center justify-center">
                <motion.span
                  aria-hidden
                  className="absolute inset-0 rounded-full"
                  style={{ backgroundColor: '#ef4444' }}
                  initial={{ scale: 1, opacity: 0.45 }}
                  animate={{ scale: 1.9, opacity: 0 }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut', delay: 0.35 }}
                />
                <motion.div
                  className="relative flex h-14 w-14 items-center justify-center rounded-full text-white"
                  style={{ background: 'linear-gradient(145deg, #f87171, #dc2626)', boxShadow: '0 8px 18px -6px rgba(220,38,38,0.6), inset 0 1px 0 rgba(255,255,255,0.35)' }}
                  initial={{ scale: 0, rotate: -90 }}
                  animate={{ scale: 1, rotate: 0, transition: { type: 'spring', stiffness: 380, damping: 14, delay: 0.08 } }}
                >
                  <motion.span
                    animate={{ rotate: [0, -14, 12, -8, 6, 0] }}
                    transition={{ duration: 0.6, delay: 0.45, repeat: Infinity, repeatDelay: 1.8 }}
                    style={{ display: 'inline-flex', transformOrigin: '50% 20%' }}
                  >
                    <Trash2 size={24} strokeWidth={2.2} />
                  </motion.span>
                </motion.div>
              </div>

              <motion.h2
                id="cdd-title"
                className="text-[15px] font-extrabold"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }}
              >
                {title}
              </motion.h2>

              {name && (
                <motion.div
                  className="mx-auto mt-2 inline-block max-w-full truncate rounded-full px-3 py-1 text-[11px] font-bold"
                  style={{ backgroundColor: 'color-mix(in srgb, #ef4444 12%, transparent)', color: '#dc2626', boxShadow: 'inset 0 0 0 1px rgba(239,68,68,0.35)' }}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1, transition: { delay: 0.18, type: 'spring', stiffness: 400, damping: 20 } }}
                  title={name}
                >
                  {name}
                </motion.div>
              )}

              <motion.p
                id="cdd-msg"
                className="mx-auto mt-2.5 flex max-w-[270px] items-start justify-center gap-1.5 text-[11px] leading-snug"
                style={{ color: 'var(--ta-slate)' }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0, transition: { delay: 0.22 } }}
              >
                <AlertTriangle size={12} className="mt-px shrink-0" style={{ color: '#f59e0b' }} />
                <span>{message}</span>
              </motion.p>

              <motion.div
                className="mt-5 grid grid-cols-2 gap-2"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: { delay: 0.28 } }}
              >
                <motion.button
                  ref={noRef}
                  type="button"
                  onClick={onNo}
                  disabled={busy}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  className="rounded-xl border px-3 py-2 text-[12px] font-bold outline-none focus-visible:ring-2"
                  style={{ borderColor: 'var(--ta-slate)', backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)', '--tw-ring-color': 'var(--ta-accent)' }}
                >
                  {noLabel}
                </motion.button>
                <motion.button
                  type="button"
                  onClick={yes}
                  disabled={busy}
                  whileHover={{ y: -1, boxShadow: '0 10px 20px -8px rgba(220,38,38,0.7)' }}
                  whileTap={{ scale: 0.95 }}
                  animate={busy ? { scale: [1, 0.92, 1.04, 0], opacity: [1, 1, 1, 0] } : { scale: 1, opacity: 1 }}
                  transition={busy ? { duration: 0.26 } : undefined}
                  className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-bold text-white outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                  style={{ background: 'linear-gradient(145deg, #ef4444, #b91c1c)', boxShadow: '0 6px 14px -6px rgba(220,38,38,0.6)' }}
                >
                  <Trash2 size={13} /> {yesLabel}
                </motion.button>
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    root,
  )}</>
}
