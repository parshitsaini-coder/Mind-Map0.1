import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Plus, X, LayoutGrid, Waypoints } from 'lucide-react'
import { useProjectsStore } from '../../store/projectsStore'
import { useMapStore } from '../../store/mapStore'

// Browser-style tab strip for open mind-map projects. Sits just under the
// main toolbar. Clicking a tab switches the canvas to that project;
// clicking "+" (or the grid icon) opens the Projects dashboard to create a
// new one or pick from all saved projects.
export default function TabsBar() {
  const projects = useProjectsStore((s) => s.projects)
  const openTabs = useProjectsStore((s) => s.openTabs)
  const activeProjectId = useProjectsStore((s) => s.activeProjectId)
  const switchTab = useProjectsStore((s) => s.switchTab)
  const closeTab = useProjectsStore((s) => s.closeTab)
  const openDashboard = useProjectsStore((s) => s.openDashboard)

  const byId = Object.fromEntries(projects.map((p) => [p.id, p]))

  const handleSwitch = (id) => {
    if (id === activeProjectId) return
    // Save the outgoing project before swapping the canvas over.
    if (activeProjectId) useMapStore.getState().saveProject(activeProjectId)
    switchTab(id)
    useMapStore.getState().loadProject(id)
  }

  const handleClose = (e, id) => {
    e.stopPropagation()
    if (activeProjectId) useMapStore.getState().saveProject(activeProjectId)
    closeTab(id)
    const nextActive = useProjectsStore.getState().activeProjectId
    if (nextActive && nextActive !== id) useMapStore.getState().loadProject(nextActive)
  }

  if (openTabs.length === 0) return null

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="no-scrollbar flex h-6 shrink-0 items-center gap-1.5 overflow-x-auto border-b px-2"
        style={{ backgroundColor: 'var(--color-sage)', borderColor: '#b8c4bd' }}
      >
        <motion.button
          onClick={openDashboard}
          data-tip="All projects"
          aria-label="All projects"
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.92 }}
          className="group flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--color-cream)] text-[var(--color-ink)] shadow-sm transition-colors hover:bg-[var(--color-ink)] hover:text-[var(--color-cream)]"
        >
          <LayoutGrid size={12} className="transition-transform duration-200 group-hover:rotate-90" />
        </motion.button>
        <AnimatePresence initial={false}>
          {openTabs.map((id) => {
            const project = byId[id]
            if (!project) return null
            const active = id === activeProjectId
            return (
              <motion.button
                key={id}
                layout
                initial={{ opacity: 0, scale: 0.9, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.14 } }}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                transition={{ type: 'spring', duration: 0.35, bounce: 0.18 }}
                onClick={() => handleSwitch(id)}
                data-tip={project.name}
                aria-current={active ? 'page' : undefined}
                className={`group relative flex h-5 shrink-0 items-center gap-1 rounded-full pl-0.5 pr-1 text-[10px] font-semibold text-[var(--color-ink)] transition-colors ${active ? '' : 'hover:bg-[var(--color-cream)]/70'}`}
              >
                {active && (
                  <motion.span
                    layoutId="project-tab-pill"
                    transition={{ type: 'spring', duration: 0.4, bounce: 0.18 }}
                    className="absolute inset-0 rounded-full bg-[var(--color-cream)] shadow-sm"
                  />
                )}
                <span
                  className={`relative flex h-4 w-4 items-center justify-center rounded-full transition-transform duration-200 group-hover:-rotate-12 ${active ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-cream)]/80'}`}
                >
                  <Waypoints size={10} strokeWidth={2.5} />
                </span>
                <span className={`relative max-w-[140px] truncate ${active ? '' : 'opacity-70 group-hover:opacity-100'}`}>{project.name}</span>
                <span
                  role="button"
                  tabIndex={-1}
                  onClick={(e) => handleClose(e, id)}
                  className={`relative rounded-full p-0.5 transition duration-200 hover:rotate-90 hover:bg-[var(--color-ink)] hover:text-[var(--color-cream)] group-hover:opacity-100 ${active ? 'opacity-60' : 'opacity-0'}`}
                  data-tip="Close tab"
                >
                  <X size={11} />
                </span>
              </motion.button>
            )
          })}
        </AnimatePresence>
        <motion.button
          layout
          onClick={openDashboard}
          data-tip="New project"
          aria-label="New project"
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.92 }}
          className="group flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--color-slate)] text-[var(--color-ink)] transition-colors hover:border-solid hover:bg-[var(--color-accent)]"
        >
          <Plus size={12} className="transition-transform duration-200 group-hover:rotate-90" />
        </motion.button>
      </div>
    </MotionConfig>
  )
}
