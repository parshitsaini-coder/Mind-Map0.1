import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Eye, EyeOff, Search, X, Columns3 } from 'lucide-react'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'
import { FIELD_TYPE_MAP, FIELD_HEADER_COLORS } from '../../utils/strategyTesterFields'

const SPRING = { type: 'spring', stiffness: 520, damping: 34 }
const POP = { type: 'spring', stiffness: 620, damping: 28 }

// Eye button in the strategy header → popup where every column can be shown / hidden.
// Purely a view preference (kept on this device): data, Cards, Analysis and sharing are untouched.
export default function ColumnVisibilityButton({ strategy }) {
  const all = strategy.allFields || strategy.fields
  const hiddenIds = useStrategyTesterStore((s) => s.hiddenFields?.[strategy.id])
  const hidden = useMemo(() => new Set((hiddenIds || []).filter((id) => all.some((f) => f.id === id))), [hiddenIds, all])
  const [open, setOpen] = useState(false)
  const btnRef = useRef(null)
  const reduce = useReducedMotion()
  const hiddenCount = hidden.size

  if (all.length === 0) return null
  return (
    <>
      <motion.button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        whileHover={reduce ? undefined : { scale: 1.12 }}
        whileTap={reduce ? undefined : { scale: 0.88 }}
        transition={POP}
        title="Show / hide columns"
        aria-label="Show or hide columns"
        aria-expanded={open}
        className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
        style={{
          borderColor: open ? 'var(--ta-accent)' : 'var(--tad-border)',
          backgroundColor: open ? 'color-mix(in srgb, var(--ta-accent) 16%, transparent)' : 'var(--ta-surface)',
          color: open || hiddenCount ? 'var(--ta-accent)' : 'var(--ta-ink)',
          transition: 'background-color 160ms ease-out, border-color 160ms ease-out, color 160ms ease-out',
        }}
      >
        {/* soft ping ring while columns are hidden, so it's obvious the table is filtered */}
        {hiddenCount > 0 && !reduce && (
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full"
            style={{ border: '1px solid var(--ta-accent)' }}
            animate={{ scale: [1, 1.7], opacity: [0.55, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut', repeatDelay: 1.2 }}
          />
        )}
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={open ? 'open' : 'closed'}
            initial={reduce ? false : { rotate: -25, scale: 0.6, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { rotate: 25, scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="flex"
          >
            {/* the eye blinks now and then */}
            <motion.span
              className="flex"
              animate={reduce ? undefined : { scaleY: [1, 1, 0.12, 1, 1] }}
              transition={{ duration: 0.38, repeat: Infinity, repeatDelay: 4.6, times: [0, 0.4, 0.55, 0.7, 1] }}
            >
              {hiddenCount > 0 && !open ? <EyeOff size={12} strokeWidth={2.3} /> : <Eye size={12} strokeWidth={2.3} />}
            </motion.span>
          </motion.span>
        </AnimatePresence>

        <AnimatePresence>
          {hiddenCount > 0 && (
            <motion.span
              key="count"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              transition={POP}
              className="absolute -right-1.5 -top-1.5 flex h-[14px] min-w-[14px] items-center justify-center rounded-full px-[3px] text-[8px] font-bold tabular-nums"
              style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}
            >
              {hiddenCount}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {open && <ColumnsPopup anchor={btnRef} strategy={strategy} all={all} hidden={hidden} onClose={() => setOpen(false)} reduce={reduce} />}
      </AnimatePresence>
    </>
  )
}

function ColumnsPopup({ anchor, strategy, all, hidden, onClose, reduce }) {
  const popRef = useRef(null)
  const rootRef = useRef(document.querySelector('[data-ta-theme]') || document.body)
  const [pos, setPos] = useState(null)
  const [q, setQ] = useState('')
  const st = useStrategyTesterStore.getState
  const shown = all.length - hidden.size

  useLayoutEffect(() => {
    const root = rootRef.current.getBoundingClientRect()
    const r = anchor.current.getBoundingClientRect()
    const W = 296
    const left = Math.max(8, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 8))
    const top = Math.min(r.bottom + 8, window.innerHeight - 120)
    setPos({ left: left - root.left, top: top - root.top, ox: r.left + r.width / 2 - left })
  }, [anchor])

  useEffect(() => {
    const onDown = (e) => {
      if (popRef.current?.contains(e.target) || anchor.current?.contains(e.target)) return
      onClose()
    }
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose, anchor])

  const list = q.trim() ? all.filter((f) => f.label.toLowerCase().includes(q.trim().toLowerCase())) : all
  const pill = 'rounded-full px-2.5 py-1 text-[10px] font-semibold'

  return createPortal(
    <motion.div
      ref={popRef}
      data-st-popover
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -4, transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] } }}
      transition={SPRING}
      className="ta-glass-popover fixed z-[100] flex w-[296px] flex-col overflow-hidden rounded-2xl border"
      style={{
        left: pos?.left ?? -9999,
        top: pos?.top ?? -9999,
        transformOrigin: `${pos?.ox ?? 148}px 0px`,
        backgroundColor: 'color-mix(in srgb, var(--ta-surface) 82%, transparent)',
        backdropFilter: 'blur(22px) saturate(170%)',
        WebkitBackdropFilter: 'blur(22px) saturate(170%)',
        borderColor: 'color-mix(in srgb, var(--ta-slate) 55%, transparent)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.45), 0 18px 48px rgba(0,0,0,0.28)',
        color: 'var(--ta-ink)',
      }}
    >
      <div className="flex items-center gap-2 px-3.5 pb-2 pt-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-accent) 16%, transparent)', color: 'var(--ta-accent)' }}>
          <Columns3 size={15} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-bold leading-tight">Table columns</p>
          <p className="truncate text-[10px]" style={{ color: 'var(--ta-slate)' }}>
            <span className="tabular-nums font-semibold" style={{ color: 'var(--ta-ink)' }}>{shown}</span> of {all.length} shown · {strategy.name}
          </p>
        </div>
        <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={onClose} aria-label="Close" className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/10" style={{ color: 'var(--ta-slate)' }}>
          <X size={13} />
        </motion.button>
      </div>

      {/* progress of visible columns */}
      <div className="mx-3.5 h-1 overflow-hidden rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-slate) 22%, transparent)' }}>
        <motion.div className="h-full rounded-full" style={{ backgroundColor: 'var(--ta-accent)' }} initial={false} animate={{ width: `${(shown / Math.max(1, all.length)) * 100}%` }} transition={SPRING} />
      </div>

      <div className="flex items-center gap-1.5 px-3.5 pb-1 pt-2.5">
        <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={() => st().setHiddenFields(strategy.id, [])} disabled={hidden.size === 0} className={`${pill} disabled:opacity-40`} style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}>
          Show all
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => st().setHiddenFields(strategy.id, all.slice(1).map((f) => f.id))}
          disabled={shown <= 1}
          className={`${pill} disabled:opacity-40`}
          style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}
          title="Keep only the first column"
        >
          Hide all
        </motion.button>
        {all.length > 7 && (
          <label className="ml-auto flex min-w-0 flex-1 items-center gap-1 rounded-full px-2 py-1" style={{ backgroundColor: 'var(--ta-bg)' }}>
            <Search size={10} style={{ color: 'var(--ta-slate)' }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find…" className="w-full min-w-0 bg-transparent text-[10px] outline-none" style={{ color: 'var(--ta-ink)' }} />
          </label>
        )}
      </div>

      <ul className="ta-scroll flex max-h-[min(340px,52vh)] flex-col gap-0.5 overflow-y-auto px-2 pb-2 pt-1">
        {list.length === 0 && <li className="px-2 py-4 text-center text-[11px]" style={{ color: 'var(--ta-slate)' }}>No column matches “{q}”</li>}
        {list.map((f, i) => {
          const off = hidden.has(f.id)
          const meta = FIELD_TYPE_MAP[f.type]
          const [c1, c2] = FIELD_HEADER_COLORS[f.type] || ['#64748b', '#334155']
          const lastOn = !off && shown <= 1
          return (
            <motion.li
              key={f.id}
              initial={reduce ? false : { opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ ...SPRING, delay: reduce ? 0 : Math.min(i, 12) * 0.024 }}
            >
              <motion.button
                type="button"
                role="switch"
                aria-checked={!off}
                aria-label={`${f.label} column`}
                onClick={() => st().toggleFieldHidden(strategy.id, f.id)}
                whileTap={reduce || lastOn ? undefined : { scale: 0.97 }}
                title={lastOn ? 'At least one column stays visible' : off ? 'Show column' : 'Hide column'}
                className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-black/[0.06]"
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[9px] font-bold text-white"
                  style={{ background: `linear-gradient(135deg, ${c1}, ${c2})`, opacity: off ? 0.35 : 1, transition: 'opacity 160ms ease-out' }}
                >
                  {(f.label || '?').trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1" style={{ opacity: off ? 0.5 : 1, transition: 'opacity 160ms ease-out' }}>
                  <span className="block truncate text-[11.5px] font-semibold leading-tight" style={{ textDecoration: off ? 'line-through' : 'none' }}>{f.label}</span>
                  <span className="block truncate text-[9px]" style={{ color: 'var(--ta-slate)' }}>{meta?.label || f.type}</span>
                </span>
                {/* switch */}
                <span
                  className="relative flex h-[20px] w-[36px] shrink-0 items-center rounded-full px-[2px]"
                  style={{ backgroundColor: off ? 'color-mix(in srgb, var(--ta-slate) 35%, transparent)' : 'var(--ta-accent)', justifyContent: off ? 'flex-start' : 'flex-end', transition: 'background-color 180ms ease-out' }}
                >
                  <motion.span layout transition={POP} className="flex h-4 w-4 items-center justify-center rounded-full bg-white shadow" style={{ color: off ? '#94a3b8' : 'var(--ta-accent)' }}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={off ? 'off' : 'on'} initial={reduce ? false : { scale: 0.3, rotate: -40, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.3, opacity: 0 }} transition={{ duration: 0.14 }} className="flex">
                        {off ? <EyeOff size={9} strokeWidth={2.6} /> : <Eye size={9} strokeWidth={2.6} />}
                      </motion.span>
                    </AnimatePresence>
                  </motion.span>
                </span>
              </motion.button>
            </motion.li>
          )
        })}
      </ul>

      <p className="border-t px-3.5 py-2 text-[9.5px] leading-snug" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 25%, transparent)', color: 'var(--ta-slate)' }}>
        Only hides the column in this table. Your data stays safe, and Cards / Analysis still use every column.
      </p>
    </motion.div>,
    rootRef.current
  )
}
