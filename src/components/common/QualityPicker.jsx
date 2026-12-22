import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Gauge, X } from 'lucide-react'
import { QUALITY_LEVELS, canResize } from '../../lib/imageQuality'

const hostOf = (url) => {
  try { return new URL(url).hostname } catch { return 'is host' }
}

// Popup asked before the first image opens (and from the viewer's Quality button).
export default function QualityPicker({ open, url, current, onPick, onCancel }) {
  const resizable = canResize(url)
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onCancel()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onCancel])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="quality"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[230] flex items-center justify-center bg-black/60 p-4"
          onClick={onCancel}
        >
          <motion.div
            role="dialog"
            aria-label="Image loading quality"
            initial={{ scale: 0.85, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[300px] rounded-2xl border border-white/15 bg-neutral-900 p-3 text-white shadow-2xl"
          >
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <Gauge size={16} className="text-sky-300" />
              Image quality
              <button type="button" onClick={onCancel} aria-label="Close" className="ml-auto rounded-full p-1 hover:bg-white/15">
                <X size={14} />
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              {QUALITY_LEVELS.map((q, i) => {
                const off = !resizable && q.id !== 'full'
                return (
                  <motion.button
                    key={q.id}
                    type="button"
                    disabled={off}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: off ? 0.35 : 1, x: 0 }}
                    transition={{ delay: 0.06 + i * 0.06 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onPick(q.id)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left ${current === q.id ? 'border-sky-300 bg-sky-400/15' : 'border-white/10 bg-white/5 enabled:hover:bg-white/15'}`}
                  >
                    <span>
                      <span className="block text-xs font-bold">{q.label}</span>
                      <span className="block text-[11px] text-white/60">{q.hint}</span>
                    </span>
                    {current === q.id && <Check size={14} className="ml-auto text-sky-300" />}
                  </motion.button>
                )
              })}
            </div>
            <p className="mt-2 text-[11px] leading-snug text-white/55">
              {resizable
                ? 'Aapki pasand yaad rahegi. Image khulne ke baad Quality button se badal sakte hain.'
                : `Ye image ${hostOf(url)} par hai, jahan sirf Original milti hai.`}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
