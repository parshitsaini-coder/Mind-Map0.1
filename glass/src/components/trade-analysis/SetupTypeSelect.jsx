import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronDown, Plus, X } from 'lucide-react'

// Closes right after a pick (or after adding a new option) — reopen to add
// more. Spring open, staggered rows, popping tick, themed via the --ta-* /
// --lg-* tokens so it matches every Trade Analysis theme.
// Multi-select dropdown for a trade's strategy / setup type. Selected
// values show as removable chips inside the trigger; the popover lists every
// option with a checkbox (menu stays open across picks), and has an inline
// "add your own" row at the bottom. Options can be deleted with the small x
// that appears on hover.
export default function SetupTypeSelect({ values = [], options = [], onToggle, onAdd, onRemoveOption }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const rootRef = useRef(null)
  const reduce = useReducedMotion()

  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const submit = () => {
    const n = draft.trim()
    if (!n) return
    onAdd(n)
    setDraft('')
    setOpen(false)
  }

  return (
    <div ref={rootRef} className="relative">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o) } }}
        className="sts-trigger flex min-h-[28px] w-full cursor-pointer items-center gap-1 rounded-md border bg-white/70 px-1.5 py-1 text-left text-[10px] transition-shadow"
        style={{
          borderColor: open ? 'var(--ta-accent)' : 'var(--ta-slate)',
          color: 'var(--ta-ink)',
          boxShadow: open ? '0 0 0 3px color-mix(in srgb, var(--ta-accent) 22%, transparent), 0 6px 18px -8px var(--ta-accent)' : 'none',
        }}
      >
        <div className="flex flex-1 flex-wrap items-center gap-1">
          {values.length === 0 ? (
            <span style={{ color: 'var(--ta-slate)' }}>Select…</span>
          ) : (
            <AnimatePresence initial={false}>
              {values.map((v) => (
                <motion.span
                  key={v}
                  layout
                  initial={{ opacity: 0, scale: 0.4, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.5 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 26 }}
                  className="flex items-center gap-0.5 rounded-full py-0.5 pl-1.5 pr-0.5 text-[9px] font-semibold"
                  style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}
                >
                  {v}
                  <button
                    type="button"
                    aria-label={`Remove ${v}`}
                    onClick={(e) => { e.stopPropagation(); onToggle(v) }}
                    className="flex h-3 w-3 items-center justify-center rounded-full hover:bg-black/20"
                  >
                    <X size={8} />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>
          )}
        </div>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ type: 'spring', stiffness: 420, damping: 24 }} className="flex shrink-0">
          <ChevronDown size={13} style={{ color: 'var(--ta-slate)' }} />
        </motion.span>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
            className="sts-pop ta-glass-popover absolute right-0 top-full z-30 mt-1.5 flex w-[calc(200%+0.5rem)] flex-col overflow-hidden rounded-xl border"
            style={{ backgroundColor: 'var(--lg-pop, var(--ta-surface))', borderColor: 'color-mix(in srgb, var(--ta-accent) 35%, var(--ta-slate))', transformOrigin: 'top right' }}
          >
            <ul className="flex max-h-48 flex-col gap-0.5 overflow-y-auto p-1.5">
              {options.length === 0 && (
                <li className="px-2 py-1 text-[9px]" style={{ color: 'var(--ta-slate)' }}>No options — add one below</li>
              )}
              {options.map((name, idx) => {
                const active = values.includes(name)
                return (
                  <motion.li
                    key={name}
                    className="group relative"
                    initial={reduce ? false : { opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0, transition: { delay: 0.03 + Math.min(idx, 9) * 0.03, type: 'spring', stiffness: 520, damping: 30 } }}
                  >
                    <motion.button
                      type="button"
                      onClick={() => { onToggle(name); setOpen(false) }}
                      whileHover={reduce ? undefined : { x: 3 }}
                      whileTap={reduce ? undefined : { scale: 0.97 }}
                      className="sts-opt flex w-full items-center gap-2 rounded-lg px-2 py-1.5 pr-6 text-left text-[10px] font-medium"
                      data-on={active ? '1' : undefined}
                      style={{ color: active ? 'var(--ta-accent)' : 'var(--ta-ink)' }}
                    >
                      <span
                        className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors"
                        style={active ? { backgroundColor: 'var(--ta-accent)', borderColor: 'var(--ta-accent)' } : { borderColor: 'color-mix(in srgb, var(--ta-ink) 45%, transparent)', backgroundColor: 'color-mix(in srgb, #fff 55%, transparent)' }}
                      >
                        {active && (
                          <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }} className="flex">
                            <Check size={10} color="#fffcf2" strokeWidth={3} />
                          </motion.span>
                        )}
                      </span>
                      <span className="truncate">{name}</span>
                    </motion.button>
                    <button
                      type="button"
                      aria-label={`Delete option ${name}`}
                      title="Delete this option"
                      onClick={() => onRemoveOption(name)}
                      className="absolute right-1.5 top-1/2 hidden -translate-y-1/2 rounded p-0.5 text-red-500 hover:bg-red-500/10 group-hover:block"
                    >
                      <X size={10} />
                    </button>
                  </motion.li>
                )
              })}
            </ul>
            <div className="flex items-center gap-1 border-t p-1.5" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 55%, transparent)' }}>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); submit() } }}
                placeholder="Add new (e.g. Order Flow)…"
                className="w-full rounded-md border bg-white/70 px-1.5 py-1 text-[10px] outline-none"
                style={{ borderColor: 'var(--ta-slate)', color: 'var(--ta-ink)' }}
              />
              <motion.button
                type="button"
                onClick={submit}
                aria-label="Add setup type"
                whileHover={reduce ? undefined : { scale: 1.1, rotate: 90 }}
                whileTap={reduce ? undefined : { scale: 0.86 }}
                transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                className="flex shrink-0 items-center justify-center rounded-md px-1.5 py-1"
                style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}
              >
                <Plus size={12} />
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
