import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, FlaskConical, LayoutGrid, List, Plus } from 'lucide-react'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'
import { MONTH_NAMES } from '../../utils/strategyTesterFields'
import { EASE_OUT, useNavDirection } from './motionBits'
import NewStrategyPopup from './NewStrategyPopup'
import BrandLogo from '../toolbar/BrandLogo'

// Theme variables only: no new colours.
const CSS = `
.sth-pill{display:flex;flex-shrink:0;align-items:center;gap:2px;height:28px;padding:2px;border-radius:999px;background:var(--ta-bg);color:var(--ta-ink);border:1px solid color-mix(in srgb,var(--ta-ink) 12%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 4px 10px -7px rgba(0,0,0,.5);transition:box-shadow .2s ease}
.sth-btn{position:relative;display:flex;align-items:center;justify-content:center;gap:5px;height:22px;min-width:22px;border-radius:999px;font-size:10.5px;font-weight:800;white-space:nowrap;color:var(--ta-ink);transition:transform .14s cubic-bezier(.23,1,.32,1),background-color .18s ease,color .18s ease}
.sth-btn:active{transform:scale(.94)}
.sth-btn:focus-visible{outline:2px solid var(--ta-accent);outline-offset:1px}
.sth-btn svg,.sth-badge{transition:transform .2s cubic-bezier(.23,1,.32,1)}
.sth-badge{display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:999px;background:var(--ta-accent);color:#fffcf2}
@media (hover:hover) and (pointer:fine){
.sth-pill:hover{box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 8px 16px -8px rgba(0,0,0,.55)}
.sth-arrow:hover{background:var(--ta-accent);color:#fffcf2}
.sth-arrow:hover .sth-l,.sth-back:hover .sth-l{transform:translateX(-2px)}
.sth-arrow:hover .sth-r{transform:translateX(2px)}
.sth-tab:hover svg{transform:scale(1.18) rotate(-6deg)}
.sth-title:hover .sth-badge{transform:rotate(-14deg) scale(1.08)}
}
@media (prefers-reduced-motion:reduce){.sth-btn,.sth-btn svg,.sth-badge{transform:none!important}}
`
export function BackButton({ onClick }) {
  return (
    <div className="sth-pill">
      <style>{CSS}</style>
      <button type="button" onClick={onClick} className="sth-btn sth-back sth-arrow px-2.5">
        <ArrowLeft size={12} strokeWidth={2.8} className="sth-l" />
        Back
      </button>
    </div>
  )
}

export function StrategyTitle() {
  return <BrandLogo text="Strategy Tester" Icon={FlaskConical} label="Strategy Tester" hint="Strategy Tester" className="flex cursor-default" fogZ={61} />
}

export function MonthNav() {
  const year = useStrategyTesterStore((s) => s.year)
  const month = useStrategyTesterStore((s) => s.month)
  const dir = useNavDirection(year * 12 + month)
  const step = (n) => useStrategyTesterStore.getState().goToMonth(n)
  return (
    <div className="sth-pill ml-1">
      <button type="button" onClick={() => step(-1)} title="Previous month" aria-label="Previous month" className="sth-btn sth-arrow">
        <ChevronLeft size={13} strokeWidth={2.8} className="sth-l" />
      </button>
      <button type="button" onClick={() => useStrategyTesterStore.getState().goToToday()} title="Jump to current month" className="sth-btn sth-tab overflow-hidden px-1.5" style={{ minWidth: 118 }}>
        <CalendarDays size={12} strokeWidth={2.6} style={{ color: 'var(--ta-accent)' }} />
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.span
            key={`${year}-${month}`}
            custom={dir}
            variants={{
              enter: (d) => ({ opacity: 0, filter: 'blur(3px)', transform: `translateY(${d * 11}px)` }),
              center: { opacity: 1, filter: 'blur(0px)', transform: 'translateY(0px)' },
              exit: (d) => ({ opacity: 0, filter: 'blur(3px)', transform: `translateY(${d * -11}px)` }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className="block tabular-nums"
          >
            {MONTH_NAMES[month]} {year}
          </motion.span>
        </AnimatePresence>
      </button>
      <button type="button" onClick={() => step(1)} title="Next month" aria-label="Next month" className="sth-btn sth-arrow">
        <ChevronRight size={13} strokeWidth={2.8} className="sth-r" />
      </button>
    </div>
  )
}

export function EntriesViewSwitch({ view, onChange }) {
  return (
    <div className="sth-pill ml-1" role="group" aria-label="View">
      {[['list', 'List', List], ['cards', 'Cards', LayoutGrid]].map(([id, label, Icon]) => {
        const on = view === id
        return (
          <button key={id} type="button" aria-pressed={on} onClick={() => onChange(id)} className="sth-btn sth-tab px-2.5" style={{ color: on ? '#fffcf2' : 'var(--ta-ink)' }}>
            {on && <motion.span layoutId="st-entries-view-pill" transition={{ type: 'spring', duration: 0.38, bounce: 0.18 }} className="absolute inset-0 rounded-full" style={{ backgroundColor: 'var(--ta-accent)', boxShadow: '0 5px 12px -5px rgba(0,0,0,.55)' }} />}
            <motion.span key={String(on)} className="relative flex" initial={on ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', duration: 0.4, bounce: 0.3 }}>
              <Icon size={12} strokeWidth={2.6} />
            </motion.span>
            <span className="relative">{label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function AddStrategyButton() {
  const [root, setRoot] = useState(null)
  const [open, setOpen] = useState(false)
  return (
    <>
    <motion.button
      type="button"
      aria-haspopup="dialog"
      onClick={(e) => {
        setRoot(e.currentTarget.closest('[data-ta-theme]') || document.body)
        setOpen(true)
      }}
      title="Add another strategy to test"
      whileTap={{ scale: 0.94 }}
      transition={{ type: 'spring', duration: 0.3, bounce: 0.2 }}
      className="sth-pill sth-tab group cursor-pointer text-[10.5px] font-extrabold"
      style={{ paddingRight: 11, gap: 6 }}
    >
      <span className="sth-badge group-hover:rotate-90">
        <Plus size={13} strokeWidth={3} />
      </span>
      Strategy
    </motion.button>
    {root && <NewStrategyPopup open={open} root={root} onClose={() => setOpen(false)} />}
    </>
  )
}
