import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Filter, Plus, Scale, X } from 'lucide-react'
import { rowHasOption } from '../../utils/strategyBreakdown'
import { filterCats, passesFilters } from '../../utils/strategySimulation'

const EASE = [0.16, 1, 0.3, 1]
const GREEN = 'color-mix(in srgb, #15803d 72%, var(--ta-ink))'
const RED = 'color-mix(in srgb, #b91c1c 72%, var(--ta-ink))'
const LINE = 'color-mix(in srgb, var(--ta-slate) 30%, transparent)'
const GLASS = {
  backgroundColor: 'var(--ta-surface)',
  backgroundImage: 'linear-gradient(150deg, var(--lg-sheen, rgba(255,255,255,0.5)) 0%, transparent 42%, transparent 64%, var(--lg-sheen, rgba(255,255,255,0.3)) 100%)',
  borderColor: 'var(--lg-rim, rgba(255,255,255,0.9))',
  boxShadow: 'inset 0 1px 0 var(--lg-spec, #fff), 0 14px 26px -16px rgba(20,30,50,0.55), 0 2px 6px -3px rgba(20,30,50,0.2)',
}

// One side (Profit or SL): every category, its options ranked by share of this side's trades, biggest first.
function Side({ title, color, rows, cats }) {
  const total = rows.length
  const sections = cats.map((cat) => {
    const opts = cat.options
      .map((o) => {
        const count = rows.filter((r) => rowHasOption(r, cat, o.key)).length
        return { ...o, count, share: total ? (count / total) * 100 : 0 }
      })
      .sort((a, b) => b.share - a.share || a.label.localeCompare(b.label))
    return { cat, opts }
  })
  return (
    <div className="flex min-h-0 min-w-0 flex-col">
      <div className="mb-1.5 flex items-baseline justify-between rounded-2xl border px-3 py-2" style={{ ...GLASS, borderTop: `3px solid ${color}` }}>
        <span className="text-[14px] font-extrabold" style={{ color }}>{title}</span>
        <span className="text-[11px] font-bold tabular-nums">{total} trade{total === 1 ? '' : 's'}</span>
      </div>
      <div className="ta-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6" style={{ scrollbarGutter: 'stable' }}>
        {total === 0 ? (
          <p className="py-6 text-center text-[11px] opacity-70">No {title.toLowerCase()} trades{' '}in this view.</p>
        ) : (
          sections.map(({ cat, opts }) => (
            <section key={cat.fieldId} className="mb-2 rounded-2xl border px-2 py-1.5 sm:px-3" style={GLASS}>
              <div className="mb-1 text-[11px] font-extrabold" style={{ borderBottom: `1px solid ${LINE}` }}>{cat.label}</div>
              {opts.map((o, i) => (
                <div key={o.key} className="py-[3px]" style={{ opacity: o.count ? 1 : 0.5 }}>
                  <div className="flex items-center gap-1 text-[10px] font-semibold tabular-nums sm:text-[11px]">
                    <span className="w-3 shrink-0 text-right text-[9px] opacity-60">{i + 1}</span>
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: o.color || color }} />
                    <span className="min-w-0 flex-1 truncate" title={o.label}>{o.label}</span>
                    <span className="opacity-70">{o.count}</span>
                    <span className="w-9 text-right font-extrabold" style={{ color: i === 0 && o.count ? color : undefined }}>{o.share.toFixed(0)}%</span>
                  </div>
                  <div className="ml-[18px] h-[3px] overflow-hidden rounded-full" style={{ backgroundColor: LINE }}>
                    <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${o.share}%` }} transition={{ duration: 0.5, ease: EASE }} style={{ backgroundColor: o.color || color }} />
                  </div>
                </div>
              ))}
            </section>
          ))
        )}
      </div>
    </div>
  )
}

// Full-screen popup: winning trades on one side, SL trades on the other, options ranked by % with your own filters.
export default function ProfitSlPopup({ strategy, rows, result, scopeLabel, onClose }) {
  const [filters, setFilters] = useState({})
  const [panel, setPanel] = useState(false)
  const closeRef = useRef(null)
  const closeFn = useRef(onClose)
  useEffect(() => {
    closeFn.current = onClose
  })
  useEffect(() => {
    closeRef.current?.focus()
    // Capture phase: Esc closes only this popup, not the Deep analysis window underneath.
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      closeFn.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const cats = useMemo(() => filterCats(strategy), [strategy])
  const filtered = useMemo(() => rows.filter((r) => passesFilters(r, cats, filters)), [rows, cats, filters])
  const profit = useMemo(() => filtered.filter((r) => result(r) === 'win'), [filtered, result])
  const sl = useMemo(() => filtered.filter((r) => result(r) === 'loss'), [filtered, result])
  const active = cats.flatMap((c) => (filters[c.fieldId] || []).map((k) => ({ cat: c, opt: c.options.find((o) => o.key === k) }))).filter((a) => a.opt)
  const toggle = (fieldId, key) =>
    setFilters((f) => {
      const cur = f[fieldId] || []
      return { ...f, [fieldId]: cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key] }
    })

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.24, ease: EASE }}
      role="dialog"
      aria-modal="true"
      aria-label="Profit and SL breakdown"
      className="fixed inset-0 z-[260] flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2" style={{ backgroundColor: 'var(--ta-surface)', borderColor: LINE }}>
        <Scale size={14} style={{ color: 'var(--ta-accent)' }} />
        <h3 className="text-[13px] font-extrabold sm:text-[14px]">Profit vs SL</h3>
        <span className="text-[10px] font-bold opacity-70">{scopeLabel}</span>
        <button type="button" aria-pressed={panel} onClick={() => setPanel((p) => !p)} className="ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold" style={{ backgroundColor: panel || active.length ? 'var(--ta-accent)' : 'var(--ta-bg)', color: panel || active.length ? '#fffcf2' : 'var(--ta-ink)' }}>
          <Filter size={11} /> Filter{active.length ? ` (${active.length})` : ''}
        </button>
        <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-black/10 active:scale-90"><X size={14} /></button>
      </div>

      {(panel || active.length > 0) && (
        <div className="shrink-0 border-b px-3 py-2" style={{ borderColor: LINE }}>
          {active.length > 0 && (
            <div className="mb-1.5 flex flex-wrap items-center gap-1">
              {active.map(({ cat, opt }) => (
                <button key={cat.fieldId + opt.key} type="button" onClick={() => toggle(cat.fieldId, opt.key)} className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: opt.color || 'var(--ta-accent)', color: '#fff' }}>
                  {cat.label}: {opt.label} <X size={9} />
                </button>
              ))}
              <button type="button" onClick={() => setFilters({})} className="rounded-full px-2 py-0.5 text-[10px] font-bold underline">Clear all</button>
              <span className="ml-auto text-[10px] font-semibold opacity-70">{filtered.length} of {rows.length} trades used</span>
            </div>
          )}
          {panel && (
            <div className="ta-scroll flex max-h-[38vh] flex-col gap-2 overflow-y-auto">
              {cats.length === 0 && <p className="text-[11px] opacity-70">No select / checkbox columns to filter by yet.</p>}
              {cats.map((cat) => (
                <div key={cat.fieldId}>
                  <div className="mb-0.5 text-[10px] font-extrabold opacity-80">{cat.label}</div>
                  <div className="flex flex-wrap gap-1">
                    {cat.options.map((o) => {
                      const on = (filters[cat.fieldId] || []).includes(o.key)
                      return (
                        <button key={o.key} type="button" aria-pressed={on} onClick={() => toggle(cat.fieldId, o.key)} className="flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10px] font-bold" style={{ borderColor: o.color || LINE, backgroundColor: on ? o.color || 'var(--ta-accent)' : 'transparent', color: on ? '#fff' : 'var(--ta-ink)' }}>
                          {!on && <Plus size={9} />}{o.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
              <p className="text-[9.5px] opacity-60">Options in one category are OR-ed, different categories are AND-ed. Both sides use the same filter.</p>
            </div>
          )}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 px-2.5 pt-2.5 sm:gap-3">
        <Side title="Profit" color={GREEN} rows={profit} cats={cats} />
        <Side title="SL" color={RED} rows={sl} cats={cats} />
      </div>
    </motion.div>
  )
}
