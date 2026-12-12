import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { ArrowLeft, ChevronLeft, ChevronRight, LayoutGrid, LineChart, List, PanelRightClose, PanelRightOpen, Share2, Table2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'
import { useScrollingFlag } from '../../hooks/useScrollingFlag'
import { tradeThemeCssVars, tradeHeaderCssVars, themeBackdropClass, hasThemedBackdrop } from '../../theme/tradeAnalysisThemes'
import { MONTH_NAMES } from '../../utils/strategyTesterFields'
import StrategyTesterThemePicker from './StrategyTesterThemePicker'
import StrategyTesterTable from './StrategyTesterTable'
import StrategyTesterCards from './StrategyTesterCards'
import StrategyTesterAnalysis from './StrategyTesterAnalysis'
import StrategyShareModal from './StrategyShareModal'
import { useStrategyShareSync } from '../../hooks/useStrategyShareSync'
import { EASE_OUT, useNavDirection } from './motionBits'
import { LITE } from '../../lib/perfMode'

// Body cross-slide between Table and Analysis (direction follows the tab order).
// (x / y / scale shorthands on purpose: they render `transform: none` at rest,
// so fixed-position popups inside the grid keep the viewport as their
// containing block. A leftover `translate(0)` string would break that.)
const bodyVariants = {
  enter: (d) => ({ opacity: 0, x: d * 18 }),
  center: { opacity: 1, x: 0 },
  exit: (d) => ({ opacity: 0, x: d * -18 }),
}

function ViewSwitch({ activeView, onChange }) {
  const tabs = [
    { id: 'table', label: 'Table', icon: Table2 },
    { id: 'analysis', label: 'Analysis', icon: LineChart },
  ]
  return (
    <div className="ml-1 flex shrink-0 items-center gap-0.5 rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
      {tabs.map((tab) => {
        const active = activeView === tab.id
        return (
          <motion.button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 500, damping: 24 }}
            className="relative flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{ color: active ? '#fffcf2' : 'var(--ta-ink)' }}
          >
            {active && (
              <motion.span
                layoutId="st-view-switch-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-full"
                style={{ backgroundColor: 'var(--ta-accent)' }}
              />
            )}
            <span className="relative flex">
              <tab.icon size={10} />
            </span>
            <span className="relative">{tab.label}</span>
          </motion.button>
        )
      })}
    </div>
  )
}

// List | Cards switch for the Table tab — same idea as Trade Analysis's
// List/Cards toggle. 'list' is the spreadsheet grid, 'cards' one card per day.
function EntriesViewSwitch({ view, onChange }) {
  const tabs = [
    { id: 'list', label: 'List', icon: List },
    { id: 'cards', label: 'Cards', icon: LayoutGrid },
  ]
  return (
    <div className="ml-1 flex shrink-0 items-center gap-0.5 rounded-full p-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
      {tabs.map((tab) => {
        const active = view === tab.id
        return (
          <motion.button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 500, damping: 24 }}
            className="relative flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{ color: active ? '#fffcf2' : 'var(--ta-ink)' }}
          >
            {active && (
              <motion.span
                layoutId="st-entries-view-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-full"
                style={{ backgroundColor: 'var(--ta-accent)' }}
              />
            )}
            <span className="relative flex">
              <tab.icon size={10} />
            </span>
            <span className="relative">{tab.label}</span>
          </motion.button>
        )
      })}
    </div>
  )
}

function MonthNav() {
  const year = useStrategyTesterStore((s) => s.year)
  const month = useStrategyTesterStore((s) => s.month)
  const dir = useNavDirection(year * 12 + month)
  return (
    <div className="ml-1 flex shrink-0 items-center gap-0.5 rounded-full px-1 py-0.5" style={{ backgroundColor: 'var(--ta-bg)' }}>
      <motion.button
        whileHover={{ scale: 1.15, x: -1 }}
        whileTap={{ scale: 0.88 }}
        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
        onClick={() => useStrategyTesterStore.getState().goToMonth(-1)}
        title="Previous month"
        className="flex items-center justify-center rounded-full p-0.5"
        style={{ color: 'var(--ta-ink)' }}
      >
        <ChevronLeft size={12} />
      </motion.button>
      <motion.button
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        onClick={() => useStrategyTesterStore.getState().goToToday()}
        title="Jump to current month"
        className="relative flex items-center overflow-hidden whitespace-nowrap px-1 text-[10px] font-semibold"
        style={{ color: 'var(--ta-ink)' }}
      >
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.span
            key={`${year}-${month}`}
            custom={dir}
            variants={{
              enter: (d) => ({ opacity: 0, transform: `translateY(${d * 9}px)` }),
              center: { opacity: 1, transform: 'translateY(0px)' },
              exit: (d) => ({ opacity: 0, transform: `translateY(${d * -9}px)` }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="block"
          >
            {MONTH_NAMES[month]} {year}
          </motion.span>
        </AnimatePresence>
      </motion.button>
      <motion.button
        whileHover={{ scale: 1.15, x: 1 }}
        whileTap={{ scale: 0.88 }}
        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
        onClick={() => useStrategyTesterStore.getState().goToMonth(1)}
        title="Next month"
        className="flex items-center justify-center rounded-full p-0.5"
        style={{ color: 'var(--ta-ink)' }}
      >
        <ChevronRight size={12} />
      </motion.button>
    </div>
  )
}

// Step 1 shell — toolbar entry point (see TopToolbar.jsx), overlay
// open/close, top bar with Back / Theme / Table·Analysis switch / month
// nav, and the two view bodies. Mirrors TradeAnalysis.jsx's overlay
// conventions (own --ta-* themed root, Esc to close, spring open/close)
// so it feels like part of the same family of features rather than a
// bolted-on tool.
export default function StrategyTester() {
  const isOpen = useStrategyTesterStore((s) => s.isOpen)
  // Freezes hover/transitions/looping animations while a finger or wheel is
  // scrolling (same flag Trade Analysis uses; the root carries data-ta-theme).
  // Phone / tablet: hover and transitions are already off in the mobile CSS
  // block, and toggling the flag restyles every cell (`.st-scroller *`) on the
  // first frame of each swipe — exactly the frame that must not drop. So the
  // flag only runs on desktop.
  useScrollingFlag(isOpen && !LITE)
  // Phone / tablet: once the overlay has faded in, park the mind-map canvas
  // underneath it (hidden + its looping edge / node animations paused, see
  // `html[data-st-open]` in index.css). It is fully covered anyway, but it was
  // still being animated and painted every frame behind the table.
  useEffect(() => {
    if (!LITE || !isOpen) return undefined
    const root = document.documentElement
    const t = setTimeout(() => { root.dataset.stOpen = '1' }, 320)
    return () => {
      clearTimeout(t)
      delete root.dataset.stOpen
    }
  }, [isOpen])
  const theme = useStrategyTesterStore((s) => s.theme)
  const activeView = useStrategyTesterStore((s) => s.activeView)
  const entriesView = useStrategyTesterStore((s) => s.entriesView) || 'list'
  const showAddStrategy = useStrategyTesterStore((s) => s.showAddStrategy)
  const tableStrategyId = useStrategyTesterStore((s) => s.tableStrategyId)
  const analysisStrategyId = useStrategyTesterStore((s) => s.analysisStrategyId)
  const strategies = useStrategyTesterStore((s) => s.strategies)
  const [shareOpen, setShareOpen] = useState(false)
  // The strategy the person is looking at right now — what Share targets.
  const visible = strategies.filter((st) => !st.hidden)
  const pickedId = activeView === 'analysis' ? analysisStrategyId : tableStrategyId
  const shareStrategyId = (visible.find((st) => st.id === pickedId) || visible[0])?.id
  useStrategyShareSync(isOpen)
  const viewDir = activeView === 'analysis' ? 1 : -1

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        // An open select popover handles Esc itself (closes just the popover).
        if (document.querySelector('[data-st-popover]')) return
        e.stopPropagation()
        useStrategyTesterStore.getState().close()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [isOpen])

  return (
    <MotionConfig reducedMotion="user">
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.985, transition: { duration: 0.14, ease: EASE_OUT } }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
          data-ta-theme={theme}
          data-ta-density="dense"
          className={`fixed inset-0 z-[60] flex flex-col ${themeBackdropClass(theme)}`}
          style={hasThemedBackdrop(theme) ? { ...tradeThemeCssVars(theme), ...tradeHeaderCssVars(theme) } : { backgroundColor: '#ffffff', ...tradeThemeCssVars(theme), ...tradeHeaderCssVars(theme) }}
        >
          {/* Top bar */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.05, ease: EASE_OUT }}
            className="st-topbar ta-scroll flex h-8 shrink-0 items-center gap-1.5 overflow-x-auto overflow-y-hidden border-b px-2"
            style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-slate)' }}
          >
            <motion.button
              whileHover={{ x: -2 }}
              whileTap={{ scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              onClick={() => useStrategyTesterStore.getState().close()}
              title="Back to mind map (Esc)"
              className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors hover:bg-black/5"
              style={{ color: 'var(--ta-ink)' }}
            >
              <ArrowLeft size={11} />
              Back
            </motion.button>

            <div className="mx-0.5 h-4 w-px shrink-0" style={{ backgroundColor: 'var(--ta-slate)', opacity: 0.25 }} />

            <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-semibold" style={{ color: 'var(--ta-ink)' }}>
              <motion.span
                initial={{ rotate: 0 }}
                animate={{ rotate: [0, -16, 12, -7, 0] }}
                transition={{ duration: 0.75, delay: 0.35, ease: 'easeInOut' }}
                className="inline-block origin-bottom"
              >
                🧪
              </motion.span>
              Strategy Tester
            </span>

            <StrategyTesterThemePicker />

            <ViewSwitch activeView={activeView} onChange={(v) => useStrategyTesterStore.getState().setActiveView(v)} />

            {activeView === 'table' && <MonthNav />}

            {activeView === 'table' && (
              <EntriesViewSwitch view={entriesView} onChange={(v) => useStrategyTesterStore.getState().setEntriesView(v)} />
            )}

            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {shareStrategyId && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.93 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                  onClick={() => setShareOpen(true)}
                  title="Share this strategy as a link"
                  className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[9.5px] font-bold"
                  style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}
                >
                  <Share2 size={11} />
                  Share
                </motion.button>
              )}
              {activeView === 'table' && entriesView === 'list' && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.12 }}
                  whileTap={{ scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                  onClick={() => useStrategyTesterStore.getState().toggleAddStrategyPanel()}
                  title={showAddStrategy ? 'Hide "+ Strategy" panel' : 'Show "+ Strategy" panel'}
                  aria-pressed={showAddStrategy}
                  className="flex shrink-0 items-center justify-center rounded-full p-1"
                  style={{
                    backgroundColor: showAddStrategy ? 'var(--ta-accent)' : 'var(--ta-bg)',
                    color: showAddStrategy ? '#fffcf2' : 'var(--ta-ink)',
                  }}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={showAddStrategy ? 'close' : 'open'}
                      initial={{ opacity: 0, transform: 'rotate(-60deg) scale(0.6)' }}
                      animate={{ opacity: 1, transform: 'rotate(0deg) scale(1)' }}
                      exit={{ opacity: 0, transform: 'rotate(60deg) scale(0.6)' }}
                      transition={{ duration: 0.14, ease: EASE_OUT }}
                      className="flex"
                    >
                      {showAddStrategy ? <PanelRightClose size={12} /> : <PanelRightOpen size={12} />}
                    </motion.span>
                  </AnimatePresence>
                </motion.button>
              )}
              <div className="hidden text-[9px] sm:block" style={{ color: 'var(--ta-slate)' }}>
                One row per day — click a strategy's <span style={{ color: 'var(--ta-accent)', fontWeight: 700 }}>+</span> to add
                a field
              </div>
            </div>
          </motion.div>

          {/* Body */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.09, ease: EASE_OUT }}
            className="min-h-0 flex-1 overflow-hidden p-2"
          >
            <AnimatePresence mode="wait" initial={false} custom={viewDir}>
              <motion.div
                key={activeView}
                custom={viewDir}
                variants={bodyVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="h-full"
              >
                {activeView === 'table' ? (
                  entriesView === 'cards' ? <StrategyTesterCards /> : <StrategyTesterTable />
                ) : (
                  <StrategyTesterAnalysis />
                )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
          <StrategyShareModal open={shareOpen} strategyId={shareStrategyId} onClose={() => setShareOpen(false)} />
        </motion.div>
      )}
    </AnimatePresence>
    </MotionConfig>
  )
}
