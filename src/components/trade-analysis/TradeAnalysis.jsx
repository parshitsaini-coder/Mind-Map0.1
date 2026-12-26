import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion'
import BrandLogo from '../toolbar/BrandLogo'
import { CandlestickChart } from 'lucide-react'
import { ArrowLeft, SlidersHorizontal, Settings, ChevronLeft, ChevronRight, Table2, LineChart, Wallet, Target, List, LayoutGrid, FileDown, Loader2, Share2, ScanSearch, MessagesSquare } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { applyFilters } from '../../utils/tradeFilters'
import { useTradeAnalysisStore } from '../../store/tradeAnalysisStore'
import { useIsMobile } from '../../hooks/useIsMobile'
import { useScrollingFlag } from '../../hooks/useScrollingFlag'
import { useIsCompact } from '../../hooks/useIsCompact'
import { Plus as FabPlus, X as FabClose } from 'lucide-react'
import ThemePortal from './ThemePortal'
import TradeForm from './TradeForm'
import TradesTable from './TradesTable'
import TradeCards from './TradeCards'
import ValidationSettingsPanel from './ValidationSettingsPanel'
import EditTradeModal from './EditTradeModal'
import FiltersPopover, { countActiveFilters } from './FiltersPopover'
import ReportFiltersModal from './ReportFiltersModal'
import TradeShareModal from './TradeShareModal'
import ThemePicker from './ThemePicker'
import ToolbarIconButton, { ToolbarIconSwitch } from './ToolbarIconButton'
import AnalysisTab from './analysis/AnalysisTab'
import DeepAnalysis from './DeepAnalysis'
import { tradeThemeCssVars, isGlassTheme, isLiquidTheme, themeBackdropClass, hasThemedBackdrop } from '../../theme/tradeAnalysisThemes'
import { getKpis } from '../../utils/tradeAnalytics'
import { splitTradesByCurrency } from '../../utils/currency'
import { generateTradeReport } from '../../utils/generateTradeReport'
import { useUiStore } from '../../store/uiStore'

const SIDEBAR_WIDTH = 230
const SIDEBAR_SPRING = { type: 'spring', stiffness: 340, damping: 32 }
const SHEET_SPRING = { type: 'spring', stiffness: 520, damping: 44, mass: 0.8 }

// Step 1 of trade-analysis-analytics-master-prompt.md — Table/Analysis
// segmented toggle for the top bar. Sits between the title and the
// Filters button/Add Validation Rule group ("Add Validation Rule" still
// only makes sense in Table view, since it edits rows the Analysis tab
// doesn't show — Filters itself applies in both views now).
function ViewSwitch({ activeView, onChange }) {
  const tabs = [
    { id: 'table', label: 'Table', icon: Table2 },
    { id: 'analysis', label: 'Analysis', icon: LineChart },
  ]
  return (
    <div
      className="ml-1 flex shrink-0 items-center gap-0.5 rounded-full p-0.5"
      style={{ backgroundColor: 'var(--ta-bg)' }}
    >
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
                layoutId="ta-view-switch-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                className="absolute inset-0 rounded-full"
                style={{ backgroundColor: 'var(--ta-accent)' }}
              />
            )}
            <motion.span
              className="relative flex"
              animate={active ? { rotate: [0, -12, 0] } : { rotate: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            >
              <tab.icon size={10} />
            </motion.span>
            <span className="relative">{tab.label}</span>
          </motion.button>
        )
      })}
    </div>
  )
}

// Table view only — small List/Cards segmented switch so entries can
// render as the classic row table or a responsive card grid (3-up on a
// wide screen). Sits right before the Filters/Add Validation Rule group,
// same pill-segment styling as ViewSwitch above.
function EntriesViewSwitch({ activeEntriesView, onChange }) {
  const options = [
    { id: 'list', label: 'List view', hint: 'Compact row table', icon: List },
    { id: 'cards', label: 'Card view', hint: 'Visual card grid', icon: LayoutGrid },
  ]
  return (
    <ToolbarIconSwitch
      options={options}
      value={activeEntriesView}
      onChange={onChange}
      layoutId="ta-entries-view-switch-pill"
    />
  )
}

// One currency-scoped "Total P&L" pill — used twice below (Equity ₹,
// Forex+Commodity $) instead of a single pill that summed both
// currencies into one meaningless number. Hidden entirely when the
// person hasn't logged any trade of that instrument group yet, so an
// equity-only trader never sees an empty "$0" pill.
function PnlPill({ label, symbol, groupTrades, delay = 0 }) {
  const { totalPnl, tradesWithPnl } = getKpis(groupTrades)
  const pnlPositive = tradesWithPnl > 0 && totalPnl > 0
  const pnlNegative = tradesWithPnl > 0 && totalPnl < 0

  if (groupTrades.length === 0) return null

  return (
    <motion.div
      key={`pnl-${label}-${totalPnl}-${tradesWithPnl}`}
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileHover={{ scale: 1.06, y: -1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 20, delay }}
      title={tradesWithPnl ? `${label} P&L across ${tradesWithPnl} logged trade${tradesWithPnl === 1 ? '' : 's'}` : `No ${label} P&L logged yet`}
      data-tone={pnlPositive ? 'up' : pnlNegative ? 'down' : 'flat'}
      className="ta-pnl-pill flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm"
      style={
        pnlPositive
          ? { backgroundColor: 'rgba(22,163,74,0.14)', color: '#16a34a' }
          : pnlNegative
            ? { backgroundColor: 'rgba(220,38,38,0.14)', color: '#dc2626' }
            : { backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }
      }
    >
      <motion.span
        className="flex"
        animate={pnlPositive ? { y: [0, -2, 0] } : pnlNegative ? { y: [0, 2, 0] } : {}}
        transition={{ duration: 0.5, ease: 'easeOut' }}
      >
        <Wallet size={11} />
      </motion.span>
      {label} P&L
      <span>{tradesWithPnl ? `${totalPnl > 0 ? '+' : ''}${symbol}${Math.abs(totalPnl).toLocaleString('en-IN')}` : '—'}</span>
    </motion.div>
  )
}

// "Pow" pass — Total P&L (now split by currency — Equity trades in ₹
// can never be added to Forex/Commodity trades in $) and Win Rate
// summary pills, sitting between the Table/Analysis toggle and the
// Filters / Add Validation Rule group so they're visible in both views.
// Purely derived from `trades` via getKpis; re-pop with a little spring
// whenever the underlying number changes (new trade, edited P&L, status
// flip).
function StatsPills({ trades }) {
  const { INR: equityTrades, USD: fxTrades } = splitTradesByCurrency(trades)
  const { winRatePct } = getKpis(trades)

  return (
    <div className="ml-2 flex shrink-0 items-center gap-1.5">
      <PnlPill label="Equity" symbol="₹" groupTrades={equityTrades} />
      <PnlPill label="Forex/Comm." symbol="$" groupTrades={fxTrades} delay={0.03} />

      <motion.div
        key={`wr-${winRatePct}`}
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.06, y: -1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 0.03 }}
        title="Win rate across resolved trades (Target Hit vs SL Hit)"
        data-tone="flat"
        className="ta-pnl-pill flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm"
        style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}
      >
        <motion.span
          initial={{ rotate: -90, opacity: 0 }}
          animate={{ rotate: 0, opacity: 1 }}
          whileHover={{ rotate: 20 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          className="flex"
          style={{ color: 'var(--ta-accent)' }}
        >
          <Target size={11} />
        </motion.span>
        Win Rate
        <span>{winRatePct == null ? '—' : `${winRatePct.toFixed(0)}%`}</span>
      </motion.div>
    </div>
  )
}


// underneath. Step 1 of trade-analysis-master-prompt.md: this file is just
// the shell — toolbar entry point, overlay open/close, and the top bar with
// Back / Filters / Add Validation Rule. Steps 2+ fill in the sidebar form,
// the entries table, the filters popover, and the validation-rules popup.
//
// This feature intentionally uses its own --ta-* CSS palette (see
// index.css) instead of the mind-map's --color-* tokens, so it reads as a
// distinct themed module — the one exception is Buy/Sell badges later on,
// which keep standard green/red trading semantics.
export default function TradeAnalysis() {
  const isOpen = useTradeAnalysisStore((s) => s.isOpen)
  useScrollingFlag(isOpen)
  // Park the mind-map canvas while it is fully covered (see index.css).
  useEffect(() => {
    if (!isOpen) return undefined
    const root = document.documentElement
    const t = setTimeout(() => { root.dataset.taOpen = '1' }, 50)
    return () => {
      clearTimeout(t)
      delete root.dataset.taOpen
    }
  }, [isOpen])
  const sidebarOpen = useTradeAnalysisStore((s) => s.sidebarOpen)
  const filters = useTradeAnalysisStore((s) => s.filters)
  const theme = useTradeAnalysisStore((s) => s.theme)
  const activeView = useTradeAnalysisStore((s) => s.activeView)
  const entriesView = useTradeAnalysisStore((s) => s.entriesView)
  const trades = useTradeAnalysisStore((s) => s.trades)
  const validationRules = useTradeAnalysisStore((s) => s.validationRules)
  const validationCategories = useTradeAnalysisStore((s) => s.validationCategories)
  // Header stat pills follow the active Filters popover selection.
  const filteredForStats = useMemo(() => applyFilters(trades, filters), [trades, filters])
  const [rulesModalOpen, setRulesModalOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [reportBusy, setReportBusy] = useState(false)
  const [reportModalOpen, setReportModalOpen] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [opinionModalOpen, setOpinionModalOpen] = useState(false)
  const activeFilterCount = countActiveFilters(filters)
  const isGlass = isGlassTheme(theme)
  const isLiquid = isLiquidTheme(theme)
  const isMobile = useIsMobile()
  const isCompact = useIsCompact()
  const [formOpen, setFormOpen] = useState(false)
  const sheetDrag = useDragControls()
  const reduceMotion = useReducedMotion()
  useEffect(() => {
    if (!isCompact) setFormOpen(false)
  }, [isCompact])
  useEffect(() => {
    if (!formOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setFormOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [formOpen])
  const hasAutoCollapsed = useRef(false)
  // Where Deep Analysis's Back button returns to (Table or Analysis).
  const prevViewRef = useRef('table')
  const isDeep = activeView === 'deep'
  const openDeep = () => {
    if (activeView !== 'deep') prevViewRef.current = activeView
    setFiltersOpen(false)
    useTradeAnalysisStore.getState().setActiveView('deep')
  }
  const leaveDeep = () => {
    setFiltersOpen(false)
    useTradeAnalysisStore.getState().setActiveView(prevViewRef.current || 'table')
  }

  // "Download Report" no longer generates immediately — it opens
  // ReportFiltersModal so the person can scope the PDF to a date range
  // (quick preset or custom) and/or instrument type first. The modal
  // hands back the already-filtered trade list.
  const handleDownloadReport = async (filteredTrades, reportMeta, quality) => {
    if (reportBusy || filteredTrades.length === 0) return
    setReportBusy(true)
    try {
      await generateTradeReport(filteredTrades, validationRules, validationCategories, reportMeta, quality)
      setReportModalOpen(false)
    } catch (err) {
      console.error('Report generation failed:', err)
      useUiStore.getState().showToast('Could not build the report — please try again.')
    } finally {
      setReportBusy(false)
    }
  }

  // Step 10 (responsive pass) — auto-collapse the left form on narrow
  // viewports the first time we detect one, same "don't fight the user"
  // convention as elsewhere: once someone reopens it manually, we leave
  // it alone even if they resize again.
  useEffect(() => {
    if (isMobile && !hasAutoCollapsed.current && sidebarOpen) {
      hasAutoCollapsed.current = true
      useTradeAnalysisStore.getState().toggleSidebar()
    }
  }, [isMobile, sidebarOpen])

  // isOpen is persisted, so after a refresh the overlay comes back open
  // without going through open() — run the same seed/migration it would.
  useEffect(() => {
    if (useTradeAnalysisStore.getState().isOpen) useTradeAnalysisStore.getState().ensureValidationSeeded()
  }, [])

  // Esc closes the overlay, same convention as the Whiteboard.
  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        // A Deep Analysis dropdown menu is open — let it close itself first.
        if (document.querySelector('[data-ta-popover]')) return
        e.stopPropagation()
        // Esc closes whichever is "on top" first: the filters popover,
        // then the overlay itself — same layered convention as the
        // validation-rules modal closing independently of the overlay.
        setFiltersOpen((open) => {
          if (open) return false
          const st = useTradeAnalysisStore.getState()
          // Deep Analysis is a sub-view: Esc steps back out of it first.
          if (st.activeView === 'deep') st.setActiveView(prevViewRef.current || 'table')
          else st.close()
          return open
        })
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [isOpen])

  // Filters applies to every view (Table, Analysis, Deep Analysis).
  const filtersControl = (
    <div className="relative">
      <ToolbarIconButton
        icon={SlidersHorizontal}
        iconAnim="filter"
        size={isDeep ? 20 : 26}
        iconSize={isDeep ? 11 : 14}
        tone={filtersOpen || activeFilterCount > 0 ? 'accent' : 'neutral'}
        label="Filters"
        hint={activeFilterCount > 0 ? `${activeFilterCount} active` : 'Narrow down your trades'}
        badge={activeFilterCount}
        suppressTooltip={filtersOpen}
        onClick={() => setFiltersOpen((o) => !o)}
      />
      <FiltersPopover open={filtersOpen} onClose={() => setFiltersOpen(false)} />
    </div>
  )

  return (
    <>
      <AnimatePresence>
        {isOpen && (
        <motion.div
          // No enter animation: it froze half-way while the table mounted.
          initial={false}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12, ease: 'easeOut' }}
          data-ta-theme={theme}
          className={`fixed inset-0 z-[60] flex flex-col ${themeBackdropClass(theme)}`}
          style={hasThemedBackdrop(theme) ? { ...tradeThemeCssVars(theme) } : { backgroundColor: '#ffffff', ...tradeThemeCssVars(theme) }}
        >
          {/* Top bar */}
          {isDeep ? (
            // Deep Analysis — the top row carries only Back and Filters.
            <div
              className="flex h-6 shrink-0 items-center gap-1.5 border-b px-2"
              style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-slate)' }}
            >
              <motion.button
                whileHover={{ x: -2 }}
                whileTap={{ scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                onClick={leaveDeep}
                className="flex shrink-0 items-center gap-1 rounded px-1 py-0 text-[10px] font-medium transition-colors hover:bg-black/5"
                style={{ color: 'var(--ta-ink)' }}
              >
                <ArrowLeft size={10} />
                Back
              </motion.button>
              <div className="ml-auto flex shrink-0 items-center">{filtersControl}</div>
            </div>
          ) : (
          <div
            className="no-scrollbar flex h-8 shrink-0 items-center gap-1.5 border-b px-2 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:[&>*]:shrink-0"
            style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-slate)' }}
          >
            <motion.button
              whileHover={{ x: -2 }}
              whileTap={{ scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              onClick={() => useTradeAnalysisStore.getState().close()}
              title="Back to mind map (Esc)"
              className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors hover:bg-black/5"
              style={{ color: 'var(--ta-ink)' }}
            >
              <ArrowLeft size={11} />
              Back
            </motion.button>

            <div className="mx-0.5 h-4 w-px shrink-0" style={{ backgroundColor: 'var(--ta-slate)', opacity: 0.25 }} />

            <BrandLogo text="Trade Journal" Icon={CandlestickChart} label="Trade Journal" hint="Trade Journal" className="flex cursor-default" height={24} fogZ={61} />

            <ThemePicker />

            <ViewSwitch
              activeView={activeView}
              onChange={(v) => useTradeAnalysisStore.getState().setActiveView(v)}
            />

            <StatsPills trades={filteredForStats} />

            {/* Report button lives outside the table-only group below so
                it's reachable from both Table and Analysis view — it acts
                on all logged trades, not just the ones currently visible
                in the table. Filters now renders in both views too (right
                below); only "Add Validation Rule" stays Table-only. */}
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <ToolbarIconButton
                icon={MessagesSquare}
                iconAnim="pop"
                label="Public Opinion"
                hint={trades.length === 0 ? 'Log at least one trade first' : 'Share a link where people comment on each trade'}
                disabled={trades.length === 0}
                onClick={() => setOpinionModalOpen(true)}
              />

              <ToolbarIconButton
                icon={ScanSearch}
                iconAnim="pop"
                label="Deep Analysis"
                hint="All entries with validation checklist"
                disabled={trades.length === 0}
                onClick={openDeep}
              />

              {/* Icon-only controls — the name shows in an animated
                  tooltip when the pointer rests on an icon. */}
              <ToolbarIconButton
                icon={Share2}
                iconAnim="share"
                label="Share"
                hint={trades.length === 0 ? 'Log at least one trade first' : 'Create a view-only link'}
                disabled={trades.length === 0}
                onClick={() => setShareModalOpen(true)}
              />

              <ToolbarIconButton
                icon={reportBusy ? Loader2 : FileDown}
                iconAnim="download"
                tone="dark"
                beam={!reportBusy}
                spin={reportBusy}
                label={reportBusy ? 'Building report…' : 'Download Report'}
                hint={trades.length === 0 ? 'Log at least one trade first' : 'Pick a date range, get a PDF'}
                disabled={reportBusy || trades.length === 0}
                onClick={() => setReportModalOpen(true)}
              />

              {filtersControl}

              {activeView === 'table' && (
                <>
                  <EntriesViewSwitch
                    activeEntriesView={entriesView}
                    onChange={(v) => useTradeAnalysisStore.getState().setEntriesView(v)}
                  />
                  <ToolbarIconButton
                    icon={Settings}
                    iconAnim="gear"
                    tone="accent"
                    align="end"
                    label="Validation Settings"
                    hint="Manage categories & rules"
                    onClick={() => setRulesModalOpen(true)}
                  />
                </>
              )}
            </div>
          </div>
          )}

          {/* Body — panels sit in a padded gap now so every border has
              room to curve at its corners instead of meeting the
              viewport edge (or each other) as a hard right angle.
              Analysis view (Step 2 of the analytics master prompt)
              replaces the form+table layout entirely with the read-only
              dashboard — it has no left form, so it just fills the row. */}
          {isDeep ? (
            <div className="relative flex min-h-0 flex-1 p-2" style={isGlass || isLiquid ? undefined : { backgroundColor: '#ffffff' }}>
              <div
                className="min-w-0 flex-1 overflow-hidden rounded-2xl border shadow-sm"
                style={{ borderColor: 'var(--ta-slate)', backgroundColor: 'var(--ta-surface)' }}
              >
                <DeepAnalysis />
              </div>
            </div>
          ) : activeView === 'analysis' ? (
            <div className="relative min-h-0 flex-1 overflow-hidden">
              <AnalysisTab />
            </div>
          ) : (
          <div className="relative flex min-h-0 flex-1 gap-2 p-2" style={isGlass || isLiquid ? undefined : { backgroundColor: '#ffffff' }}>
            {!isCompact && (<>
{/* Left panel — "New Trade" form (Step 3). Collapsible shell
                from Step 2; TradeForm.jsx owns the actual fields. */}
            <motion.aside
              animate={{ width: sidebarOpen ? SIDEBAR_WIDTH : 0, marginRight: sidebarOpen ? 0 : -8 }}
              whileHover={{ borderColor: 'var(--ta-accent)' }}
              transition={SIDEBAR_SPRING}
              className="ta-card-glow h-full shrink-0 overflow-hidden rounded-2xl border"
              style={{
                background: 'linear-gradient(165deg, var(--ta-surface), color-mix(in srgb, var(--ta-surface) 88%, var(--ta-accent) 12%))',
                borderColor: 'var(--ta-slate)',
              }}
            >
              <motion.div
                animate={{ opacity: sidebarOpen ? 1 : 0 }}
                transition={{ duration: 0.15, delay: sidebarOpen ? 0.12 : 0 }}
                style={{ width: SIDEBAR_WIDTH }}
                className="h-full overflow-y-auto p-2"
              >
                <TradeForm />
              </motion.div>
            </motion.aside>

            {/* Sidebar collapse/expand tab — stays put on the panel's
                trailing edge regardless of open/closed state. Hovering
                nudges it into a fuller, glowing curve (bigger scale +
                accent-colored border) instead of sitting flat. */}
            <motion.button
              onClick={() => useTradeAnalysisStore.getState().toggleSidebar()}
              animate={{ left: sidebarOpen ? SIDEBAR_WIDTH + 8 - 12 : 8 }}
              transition={SIDEBAR_SPRING}
              whileHover={{ scale: 1.12, borderColor: '#eb5e28', boxShadow: '0 2px 10px rgba(235,94,40,0.35)' }}
              whileTap={{ scale: 0.88 }}
              title={sidebarOpen ? 'Hide panel' : 'Show panel'}
              className="absolute top-1/2 z-10 flex h-7 w-6 -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition-colors"
              style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-slate)', color: 'var(--ta-ink)' }}
            >
              {sidebarOpen ? <ChevronLeft size={13} /> : <ChevronRight size={13} />}
            </motion.button>

            </>)}
            {/* Right panel — entries table (Step 6). */}
            <motion.div
              whileHover={{ borderColor: '#eb5e28' }}
              transition={{ duration: 0.2 }}
              className="min-w-0 flex-1 overflow-hidden rounded-2xl border shadow-sm"
              style={{ borderColor: 'var(--ta-slate)', backgroundColor: 'var(--ta-surface)' }}
            >
              {entriesView === 'cards' ? <TradeCards /> : <TradesTable />}
            </motion.div>
            {isCompact && (
              <ThemePortal>
                <AnimatePresence>
                  {!formOpen && (
                    <motion.button
                      key="ta-fab"
                      type="button"
                      onClick={() => setFormOpen(true)}
                      initial={{ scale: 0.5, opacity: 0, y: 24 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      whileTap={{ scale: 0.9 }}
                      transition={SHEET_SPRING}
                      aria-label="New trade"
                      className="ta-fab fixed right-4 z-[60] flex items-center gap-1.5 rounded-full px-4 py-3 text-sm font-semibold shadow-xl"
                      style={{
                        bottom: 'max(16px, env(safe-area-inset-bottom))',
                        backgroundColor: 'var(--ta-accent)',
                        color: '#fff',
                        border: '1px solid rgba(255,255,255,0.35)',
                      }}
                    >
                      <motion.span
                        className="flex"
                        animate={reduceMotion ? undefined : { rotate: [0, 90, 90, 0] }}
                        transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 2.4, ease: 'easeInOut', times: [0, 0.2, 0.8, 1] }}
                      >
                        <FabPlus size={18} />
                      </motion.span>
                      New Trade
                    </motion.button>
                  )}
                </AnimatePresence>
                <AnimatePresence>
                  {formOpen && (
                    <motion.div
                      key="ta-form-sheet"
                      initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
                      animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
                      exit={reduceMotion ? { opacity: 0 } : { y: '100%' }}
                      transition={SHEET_SPRING}
                      drag={reduceMotion ? false : 'y'}
                      dragControls={sheetDrag}
                      dragListener={false}
                      dragConstraints={{ top: 0, bottom: 0 }}
                      dragElastic={{ top: 0, bottom: 0.7 }}
                      onDragEnd={(_, info) => {
                        if (info.offset.y > 140 || info.velocity.y > 700) setFormOpen(false)
                      }}
                      className={`ta-sheet fixed inset-0 z-[70] flex flex-col ${hasThemedBackdrop(theme) ? themeBackdropClass(theme) : ''}`}
                      style={{
                        width: '100vw',
                        height: '100dvh',
                        background: hasThemedBackdrop(theme) ? undefined : 'var(--ta-bg)',
                        paddingTop: 'env(safe-area-inset-top)',
                        paddingBottom: 'env(safe-area-inset-bottom)',
                        willChange: 'transform',
                      }}
                    >
                      <div
                        className="flex shrink-0 cursor-grab touch-none items-center justify-between px-4 pb-2 pt-2.5"
                        onPointerDown={(e) => sheetDrag.start(e)}
                        style={{ borderBottom: '1px solid color-mix(in srgb, var(--ta-ink) 12%, transparent)' }}
                      >
                        <div className="flex items-center gap-2.5">
                          <motion.span
                            initial={{ scale: 0.4, rotate: -90, opacity: 0 }}
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            transition={{ ...SHEET_SPRING, delay: 0.1 }}
                            className="flex h-8 w-8 items-center justify-center rounded-xl"
                            style={{ backgroundColor: 'var(--ta-accent)', color: '#fff' }}
                          >
                            <FabPlus size={16} />
                          </motion.span>
                          <motion.div
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ ...SHEET_SPRING, delay: 0.14 }}
                          >
                            <p className="text-sm font-bold leading-tight" style={{ color: 'var(--ta-ink)' }}>New Trade</p>
                            <p className="text-[10px] leading-tight" style={{ color: 'var(--ta-slate)' }}>Fill the details, then tap Add</p>
                          </motion.div>
                        </div>
                        <motion.button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => setFormOpen(false)}
                          aria-label="Close"
                          whileHover={{ rotate: 90 }}
                          whileTap={{ scale: 0.86 }}
                          transition={SHEET_SPRING}
                          className="flex h-9 w-9 items-center justify-center rounded-full border"
                          style={{ borderColor: 'color-mix(in srgb, var(--ta-ink) 25%, transparent)', color: 'var(--ta-ink)' }}
                        >
                          <FabClose size={18} />
                        </motion.button>
                      </div>
                      <motion.div
                        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 pt-3"
                        initial={{ opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ ...SHEET_SPRING, delay: 0.08 }}
                        style={{ WebkitOverflowScrolling: 'touch' }}
                      >
                        <div className="mx-auto w-full max-w-[640px]">
                          <TradeForm onAdded={() => setFormOpen(false)} />
                        </div>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </ThemePortal>
            )}

          </div>
          )}
        </motion.div>
        )}
      </AnimatePresence>
      <ValidationSettingsPanel open={rulesModalOpen} onClose={() => setRulesModalOpen(false)} />
      <EditTradeModal />
      <TradeShareModal open={shareModalOpen} onClose={() => setShareModalOpen(false)} />
      <TradeShareModal mode="opinion" open={opinionModalOpen} onClose={() => setOpinionModalOpen(false)} />
      <ReportFiltersModal
        open={reportModalOpen}
        onClose={() => (reportBusy ? null : setReportModalOpen(false))}
        trades={trades}
        busy={reportBusy}
        onGenerate={handleDownloadReport}
        validationRules={validationRules}
        validationCategories={validationCategories}
      />
    </>
  )
}
