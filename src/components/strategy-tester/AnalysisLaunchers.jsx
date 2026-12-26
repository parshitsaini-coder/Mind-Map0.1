import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { ChevronRight, Microscope, Orbit } from 'lucide-react'
import StrategyDeepAnalysis from './StrategyDeepAnalysis'
import StrategySimulation from './StrategySimulation'
import { MONTH_NAMES } from '../../utils/strategyTesterFields'
import { themeBackdropClass, hasThemedBackdrop } from '../../theme/tradeAnalysisThemes'

const ITEMS = [
  { id: 'deep', label: 'Deep Analysis', hint: 'Patterns & breakdowns', Icon: Microscope },
  { id: 'sim', label: 'Simulation', hint: 'Test what could happen', Icon: Orbit },
]

const CSS = `
.alx{position:relative;display:flex;align-items:center;gap:8px;overflow:hidden;border-radius:999px;padding:4px 10px 4px 4px;text-align:left;background:var(--ta-bg);color:var(--ta-ink);border:1px solid color-mix(in srgb,var(--ta-ink) 14%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 6px 14px -9px rgba(0,0,0,.6);transition:box-shadow .2s ease,background-color .2s ease,color .2s ease}
.alx:focus-visible{outline:2px solid var(--ta-accent);outline-offset:2px}
.alx-ic{display:flex;width:28px;height:28px;flex-shrink:0;align-items:center;justify-content:center;border-radius:999px;background:var(--ta-accent);color:#fffcf2;transition:transform .35s cubic-bezier(.23,1,.32,1),background-color .2s ease,color .2s ease}
.alx-go{transition:transform .2s cubic-bezier(.23,1,.32,1)}
.alx::after{content:'';position:absolute;top:0;bottom:0;width:36px;left:-50px;transform:skewX(-20deg);background:linear-gradient(90deg,transparent,rgba(255,255,255,.45),transparent);pointer-events:none}
@media (hover:hover) and (pointer:fine){
.alx:hover{background:var(--ta-accent);color:#fffcf2;box-shadow:0 12px 22px -10px rgba(0,0,0,.6)}
.alx:hover::after{left:calc(100% + 20px);transition:left .6s cubic-bezier(.23,1,.32,1)}
.alx:hover .alx-ic{background:#fffcf2;color:var(--ta-accent);transform:rotate(-12deg) scale(1.08)}
.alx:hover .alx-go{transform:translateX(3px)}
}
@media (prefers-reduced-motion:reduce){.alx::after{display:none}.alx-ic,.alx-go{transform:none!important;transition:none}}
`

export default function AnalysisLaunchers({ strategy, strategyEntries, year, month }) {
  const [open, setOpen] = useState(null)
  const [root, setRoot] = useState(null)
  const ref = useRef(null)

  // The panels portal into the themed tester root: full screen, same colours.
  useEffect(() => {
    setRoot(ref.current?.closest('[data-ta-theme]') || document.body)
  }, [])

  const theme = root?.dataset.taTheme
  const shared = {
    strategy,
    strategyEntries,
    year,
    month,
    onClose: () => setOpen(null),
    panelClass: themeBackdropClass(theme),
    panelStyle: hasThemedBackdrop(theme) ? undefined : { backgroundColor: '#ffffff' },
  }

  return (
    <MotionConfig reducedMotion="user">
      <div ref={ref} className="ml-auto flex flex-wrap justify-end gap-2">
        <style>{CSS}</style>
        {ITEMS.map(({ id, label, hint, Icon }, i) => (
          <motion.button
            key={id}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(id)}
            className="alx"
            initial={{ opacity: 0, x: 16, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: 'spring', duration: 0.45, bounce: 0.22, delay: i * 0.07 }}
          >
            <span className="alx-ic">
              <motion.span className="flex" initial={{ rotate: -90 }} animate={{ rotate: 0 }} transition={{ type: 'spring', duration: 0.7, bounce: 0.35, delay: 0.15 + i * 0.07 }}>
                <Icon size={15} strokeWidth={2.4} />
              </motion.span>
            </span>
            <span className="leading-tight">
              <span className="block text-[11px] font-extrabold">{label}</span>
              <span className="hidden text-[8.5px] font-semibold opacity-70 sm:block">{hint}</span>
            </span>
            <ChevronRight size={13} className="alx-go" />
          </motion.button>
        ))}
      </div>
      {root && createPortal(
        // data-st-popover: Esc closes the panel, not the whole tester.
        <div className="contents" {...(open ? { 'data-st-popover': true } : {})}>
          <AnimatePresence>
            {open === 'deep' && <StrategyDeepAnalysis key="deep" {...shared} monthLabel={`${MONTH_NAMES[month]} ${year}`} />}
          </AnimatePresence>
          <AnimatePresence>
            {open === 'sim' && <StrategySimulation key="sim" {...shared} />}
          </AnimatePresence>
        </div>,
        root,
      )}
    </MotionConfig>
  )
}
