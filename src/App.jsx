import { lazy, Suspense, useEffect, useRef } from 'react'
import TopToolbar from './components/toolbar/TopToolbar'
import TabsBar from './components/toolbar/TabsBar'
import Sidebar from './components/panels/Sidebar'
import ConnectorStylesPanel from './components/panels/ConnectorStylesPanel'
import ProjectsDashboard from './components/panels/ProjectsDashboard'
import StyleLibraryPanel from './components/panels/StyleLibraryPanel'
import NodeLibraryPanel from './components/panels/NodeLibraryPanel'
import ChecklistPanel from './components/panels/ChecklistPanel'
import AuthPanel from './components/auth/AuthPanel'
import ShareModal from './components/toolbar/ShareModal'
import BuddyPlayground from './components/buddies/BuddyPlayground'
import BackupModal from './components/toolbar/BackupModal'
import ImageLightbox from './components/common/ImageLightbox'
import Whiteboard from './components/whiteboard/Whiteboard'
import TradeAnalysis from './components/trade-analysis/TradeAnalysis'
import TradeLinkPickerModal from './components/trade-analysis/TradeLinkPickerModal'
import TradeDetailModal from './components/trade-analysis/TradeDetailModal'
import StrategyTester from './components/strategy-tester/StrategyTester'
import { useTerminalStore } from './store/terminalStore'
import { startTerminalCloud, stopTerminalCloud } from './lib/terminal/terminalCloud'
import MindMapCanvas from './components/canvas/MindMapCanvas'
import { useUiStore } from './store/uiStore'
import { useMapStore } from './store/mapStore'
import { useProjectsStore, readProjectData } from './store/projectsStore'
import { useAuthStore } from './store/authStore'
import { useTradeAnalysisStore } from './store/tradeAnalysisStore'
import { useTradeShareStore } from './store/tradeShareStore'
import { useStrategyTesterStore } from './store/strategyTesterStore'
import { useLiveShareStore } from './store/liveShareStore'
import { applyThemeVars } from './theme/tokens'
import { isSupabaseConfigured } from './lib/supabaseClient'
import { upsertProjectCloud, deleteProjectCloud } from './lib/projectCloudSync'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import LaunchScreen from './components/launcher/LaunchScreen'

const TerminalScreen = lazy(() => import('./components/terminal/TerminalScreen'))

export default function App() {
  const terminalOpen = useTerminalStore((s) => s.isOpen)
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)
  const themeName = useUiStore((s) => s.themeName)
  const toastMessage = useUiStore((s) => s.toastMessage)
  const user = useAuthStore((s) => s.user)
  const authInitialized = useAuthStore((s) => s.initialized)
  const tradeSaveTimeout = useRef(null)
  const tradeShareSyncTimeout = useRef(null)
  const hasLoadedTradesForUser = useRef(null)
  const strategyTesterSaveTimeout = useRef(null)
  const hasLoadedStrategyTesterForUser = useRef(null)
  const projectSaveTimeout = useRef(null)
  const liveShareSaveTimeout = useRef(null)
  const projectCloudSaveTimeout = useRef(null)
  const hasMergedProjectsForUser = useRef(null)
  const prevProjectsRef = useRef(null)
  useKeyboardShortcuts()

  // Restore an existing Supabase session (if any) once on app start.
  useEffect(() => {
    useAuthStore.getState().init()
  }, [])

  // Section — nudge signed-out visitors to log in, once per visit. Without
  // an account the map lives only in this browser's localStorage — clearing
  // site data or opening on another device loses it — so as soon as we know
  // for sure no one's signed in, prompt once rather than relying on someone
  // noticing the small account icon in the toolbar.
  const hasPromptedLogin = useRef(false)
  useEffect(() => {
    if (!authInitialized || user || !isSupabaseConfigured || hasPromptedLogin.current) return
    hasPromptedLogin.current = true
    useUiStore.getState().toggleAuthModal()
  }, [authInitialized, user])

  // Section — multi-project support. Sets up (or migrates) the projects
  // list once, then loads whichever project was last active straight onto
  // the canvas so returning users land back where they left off.
  //
  // This has to wait for the projects store's persisted state to actually
  // finish rehydrating from localStorage first. zustand's persist middleware
  // always restores saved state asynchronously (a microtask hop), even for
  // plain localStorage — so on a fresh page load, `projects` briefly reads
  // back as `[]` (its default) before the real saved list lands a moment
  // later. init() below treats an empty list as "brand-new user" and creates
  // a blank project — if it ran during that gap, it would create a fresh
  // blank project and switch to it, stomping over whichever real project
  // (and activeProjectId) was actually saved, right as it's about to load in
  // underneath. Most visible right after any flow that does a hard page
  // reload straight after creating/switching a project (e.g. "Save a copy to
  // my Mind Maps" on a live-shared map) — the new project could lose the
  // race and get replaced by an empty one showing just the default "Central
  // Idea" starter node instead of the real imported map.
  useEffect(() => {
    const runInitAndLoad = () => {
      useProjectsStore.getState().init()
      prevProjectsRef.current = useProjectsStore.getState().projects
      const id = useProjectsStore.getState().activeProjectId
      if (id) useMapStore.getState().loadProject(id)
    }
    if (useProjectsStore.persist.hasHydrated()) {
      runInitAndLoad()
    } else {
      const unsubscribe = useProjectsStore.persist.onFinishHydration(() => {
        runInitAndLoad()
        unsubscribe()
      })
      return unsubscribe
    }
  }, [])

  // Autosave the live canvas into the *current* project's local storage
  // slot (debounced, same 1.2s pattern as the cloud sync below) whenever
  // nodes/edges/groups change, and bump that project's "last edited" date
  // so the dashboard sorts it to the top.
  useEffect(() => {
    const unsubscribe = useMapStore.subscribe(() => {
      const projectId = useMapStore.getState().activeProjectId
      if (!projectId) return
      clearTimeout(projectSaveTimeout.current)
      projectSaveTimeout.current = setTimeout(() => {
        useMapStore.getState().saveProject(projectId)
        useProjectsStore.getState().touchActiveProject()
      }, 1200)
    })
    return () => {
      clearTimeout(projectSaveTimeout.current)
      unsubscribe()
    }
  }, [])

  // Section — per-project cloud backup (data). Piggybacks on the same
  // "canvas changed" signal as the local autosave above, but on its own
  // debounce/timer and gated on being signed in, so this is the fix for the
  // bug that caused real data loss: every project's full nodes/edges now
  // gets backed up to its own cloud row, not just whichever one is open —
  // clearing site data (or moving devices) no longer loses anything that
  // ever synced once while signed in.
  useEffect(() => {
    const unsubscribe = useMapStore.subscribe(() => {
      if (!user) return
      const projectId = useMapStore.getState().activeProjectId
      if (!projectId) return
      clearTimeout(projectCloudSaveTimeout.current)
      projectCloudSaveTimeout.current = setTimeout(() => {
        const { nodes, edges, groups, activityLog } = useMapStore.getState()
        const project = useProjectsStore.getState().projects.find((p) => p.id === projectId)
        upsertProjectCloud(user.id, {
          id: projectId,
          name: project?.name,
          nodes,
          edges,
          groups,
          activityLog,
          updatedAt: Date.now(),
        })
      }, 1200)
    })
    return () => {
      clearTimeout(projectCloudSaveTimeout.current)
      unsubscribe()
    }
  }, [user])

  // Section — per-project cloud backup (metadata: create/rename/delete).
  // Diffs the projects list against its previous snapshot so a brand-new
  // project gets its first cloud row immediately (not just at the 1.2s data
  // debounce above), a rename pushes the new name, and — importantly — a
  // deletion actually removes that project's cloud row too, so it doesn't
  // reappear via mergeFromCloud on another device later.
  useEffect(() => {
    const unsubscribe = useProjectsStore.subscribe((s) => {
      if (!user) {
        prevProjectsRef.current = s.projects
        return
      }
      const prev = prevProjectsRef.current || []
      const prevIds = new Set(prev.map((p) => p.id))
      const currIds = new Set(s.projects.map((p) => p.id))

      for (const p of s.projects) {
        const prior = prev.find((x) => x.id === p.id)
        if (!prior || prior.name !== p.name) {
          const data = readProjectData(p.id)
          upsertProjectCloud(user.id, { id: p.id, name: p.name, ...(data || {}), updatedAt: p.updatedAt })
        }
      }
      for (const p of prev) {
        if (!currIds.has(p.id)) deleteProjectCloud(user.id, p.id)
      }
      prevProjectsRef.current = s.projects
    })
    return unsubscribe
  }, [user])

  // Section — keep every device converged, not just recover from a wipe.
  // The login sync above catches this browser up once; this keeps it in
  // step with *other* open devices too — polling every 15s, plus instantly
  // on regaining window focus or opening the "Your Mind Maps" dashboard —
  // so a rename or edit made elsewhere shows up here without a full
  // logout/login. See syncWithCloud in projectsStore.js for the merge
  // rules (last-write-wins by timestamp; the currently open project's own
  // canvas data is never overwritten mid-edit, only its name).
  useEffect(() => {
    if (!user) return
    const sync = () => useProjectsStore.getState().syncWithCloud(user.id)
    const interval = setInterval(sync, 15000)
    window.addEventListener('focus', sync)
    let wasOpen = useProjectsStore.getState().dashboardOpen
    const unsubscribeDashboard = useProjectsStore.subscribe((s) => {
      if (s.dashboardOpen && !wasOpen) sync()
      wasOpen = s.dashboardOpen
    })
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', sync)
      unsubscribeDashboard()
    }
  }, [user])

  // Section — live share sync. If the active project currently has a live
  // link out (see ShareModal), push every edit up to Supabase (debounced,
  // same pattern as the cloud/project autosaves) so a visitor refreshing
  // that link sees the latest map instead of a frozen snapshot. No-ops
  // instantly (no network call) when there's no active live link.
  useEffect(() => {
    const unsubscribe = useMapStore.subscribe(() => {
      const projectId = useMapStore.getState().activeProjectId || 'default'
      clearTimeout(liveShareSaveTimeout.current)
      liveShareSaveTimeout.current = setTimeout(() => {
        const { nodes, edges } = useMapStore.getState()
        const themeName = useUiStore.getState().themeName
        useLiveShareStore.getState().pushUpdate(projectId, nodes, edges, themeName)
      }, 1200)
    })
    return () => {
      clearTimeout(liveShareSaveTimeout.current)
      unsubscribe()
    }
  }, [])

  // Account-switch guard. Trade Journal / Strategy Tester data is cached
  // in this browser's localStorage, which isn't tied to an account — so
  // without this, logging in as a DIFFERENT user showed the previous
  // user's data (and the first-sync "push local data up" rule then copied
  // it into the new account). We remember who last used this browser and
  // wipe the local cache when the account changes or on sign-out. Must stay
  // ABOVE the cloud-load effects below so it runs first.
  const prevUserIdRef = useRef(null)
  useEffect(() => {
    if (!authInitialized) return
    const KEY = 'mm-last-user-id'
    let last = null
    try { last = localStorage.getItem(KEY) } catch { /* storage blocked */ }
    const wipe = () => {
      useTradeAnalysisStore.getState().resetLocalData()
      useStrategyTesterStore.getState().resetLocalData()
      useTerminalStore.getState().resetLocalData()
    }
    if (user) {
      if (last && last !== user.id) wipe()
      try { localStorage.setItem(KEY, user.id) } catch { /* ignore */ }
    } else if (prevUserIdRef.current) {
      // Signed out during this session.
      wipe()
      try { localStorage.removeItem(KEY) } catch { /* ignore */ }
    }
    prevUserIdRef.current = user ? user.id : null
  }, [user, authInitialized])

  // Section — online account sync (projects list). As soon as someone is
  // signed in, merge this browser's projects with their cloud projects once.
  //
  // This used to ALSO call mapStore's loadFromCloud/saveToCloud here — a
  // leftover from before multi-project support, which kept a single
  // `maps` row per user and, on every sign-in, unconditionally overwrote
  // whatever was currently on the canvas with that one row (or fell back to
  // the blank "Central Idea" starter if that row was empty). That's exactly
  // why a freshly-created/loaded project (e.g. "Save a copy to my Mind
  // Maps" on a live-shared map) would look fine signed OUT, then get
  // silently replaced by stale/blank content signed IN: this effect ran
  // right after the correct project loaded and stomped over it. The
  // per-project cloud sync below (syncWithCloud + the project data/metadata
  // backup effects) already fully replaces what this was for, so it's
  // removed rather than guarded — there's no remaining case where the
  // single-row `maps` table sync is still needed.
  useEffect(() => {
    if (!authInitialized) return
    if (user && hasMergedProjectsForUser.current !== user.id) {
      hasMergedProjectsForUser.current = user.id
      useProjectsStore.getState().syncWithCloud(user.id)
    }
    if (!user) hasMergedProjectsForUser.current = null
  }, [user, authInitialized])

  // Step 9 (stretch goal) — same online sync pattern as the mind map
  // above, applied to the Trade Journal feature's trades/validation
  // rules. Independent debounce/timers so a burst of edits in either
  // feature doesn't cancel the other's pending save.
  useEffect(() => {
    if (!authInitialized) return
    if (user && hasLoadedTradesForUser.current !== user.id) {
      hasLoadedTradesForUser.current = user.id
      useTradeAnalysisStore.getState().loadFromCloud(user.id)
    }
    if (!user) hasLoadedTradesForUser.current = null

    const unsubscribe = useTradeAnalysisStore.subscribe(() => {
      if (!user) return
      clearTimeout(tradeSaveTimeout.current)
      tradeSaveTimeout.current = setTimeout(() => {
        useTradeAnalysisStore.getState().saveToCloud(user.id)
      }, 1200)
      // Keep any live share links in step with the edited trades.
      clearTimeout(tradeShareSyncTimeout.current)
      tradeShareSyncTimeout.current = setTimeout(() => {
        const { trades, validationRules } = useTradeAnalysisStore.getState()
        if (trades.length > 0) useTradeShareStore.getState().syncActiveLinks({ userId: user.id, trades, validationRules })
      }, 2000)
    })
    // One sync shortly after sign-in / load, even with no edits, so links
    // are brought up to date the moment the owner opens the app.
    if (user) {
      clearTimeout(tradeShareSyncTimeout.current)
      tradeShareSyncTimeout.current = setTimeout(() => {
        const { trades, validationRules } = useTradeAnalysisStore.getState()
        if (trades.length > 0) useTradeShareStore.getState().syncActiveLinks({ userId: user.id, trades, validationRules })
      }, 4000)
    }
    return () => {
      clearTimeout(tradeSaveTimeout.current)
      clearTimeout(tradeShareSyncTimeout.current)
      unsubscribe()
    }
  }, [user, authInitialized])

  // Same online sync pattern again, for the Strategy Tester feature
  // (strategies + entries — the images inside them are already
  // cloud-hosted URLs via imageUpload.js, so this is what makes the
  // whole grid, screenshots included, show up on another device).
  // Independent debounce/timer so it doesn't cancel the Trade Journal
  // save above.
  useEffect(() => {
    if (!authInitialized) return
    if (user && hasLoadedStrategyTesterForUser.current !== user.id) {
      hasLoadedStrategyTesterForUser.current = user.id
      useStrategyTesterStore.getState().loadFromCloud(user.id)
    }
    if (!user) hasLoadedStrategyTesterForUser.current = null

    const unsubscribeStrategyTester = useStrategyTesterStore.subscribe(() => {
      if (!user) return
      clearTimeout(strategyTesterSaveTimeout.current)
      strategyTesterSaveTimeout.current = setTimeout(() => {
        useStrategyTesterStore.getState().saveToCloud(user.id)
      }, 1200)
    })
    return () => {
      clearTimeout(strategyTesterSaveTimeout.current)
      unsubscribeStrategyTester()
    }
  }, [user, authInitialized])

  // Phase 8 — people who already use the demo terminal get its (lazy) chunk fetched once while
  // idle and online, so the service worker has it and positions/history open offline later. Everyone
  // else downloads nothing extra.
  useEffect(() => {
    const t = useTerminalStore.getState()
    const used = t.history.length || t.positions.length || t.orders.length
    if (!used || navigator.onLine === false) return undefined
    const warm = () => import('./components/terminal/TerminalScreen').catch(() => {})
    const id = 'requestIdleCallback' in window ? window.requestIdleCallback(warm, { timeout: 8000 }) : setTimeout(warm, 4000)
    return () => ('cancelIdleCallback' in window ? window.cancelIdleCallback(id) : clearTimeout(id))
  }, [])

  // Phase 7 — demo terminal account <-> Supabase (`terminal_accounts`). Loads on sign-in, saves
  // debounced after every real change, resolves two-device conflicts by updated_at. Keyed on the
  // user's id (not the user object) so a token refresh doesn't restart it. Needs the account-switch
  // guard above to have run first, so one person's demo account never lands in another's.
  const terminalUserId = user?.id
  useEffect(() => {
    if (!authInitialized || !terminalUserId) return
    startTerminalCloud(terminalUserId)
    return () => stopTerminalCloud()
  }, [terminalUserId, authInitialized])

  // Section 4.3 — themes/skins. Swaps the live CSS custom properties so the
  // whole UI (canvas bg, sidebar, cards, node fills) repaints instantly.
  useEffect(() => {
    applyThemeVars(themeName)
  }, [themeName])

  // Editable live link: check for guest edits every few seconds.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.hidden) return
      const projectId = useMapStore.getState().activeProjectId || 'default'
      useLiveShareStore.getState().pullGuestEdits(projectId, useUiStore.getState().themeName)
    }, 4000)
    return () => clearInterval(t)
  }, [])

  // Section — live share theme sync. Changing the theme alone (no node/edge
  // edit) wouldn't otherwise trigger the map-change subscriber above, so an
  // active live link's visitors would keep seeing the old background until
  // the owner's next actual edit. Push it through on its own the moment the
  // theme changes, same debounce pattern as everything else here.
  useEffect(() => {
    const projectId = useMapStore.getState().activeProjectId || 'default'
    clearTimeout(liveShareSaveTimeout.current)
    liveShareSaveTimeout.current = setTimeout(() => {
      const { nodes, edges } = useMapStore.getState()
      useLiveShareStore.getState().pushUpdate(projectId, nodes, edges, themeName)
    }, 1200)
    return () => clearTimeout(liveShareSaveTimeout.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeName])

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden" style={{ backgroundColor: 'var(--color-bg-main)' }}>
      <TopToolbar />
      <TabsBar />
      <div className="flex min-h-0 flex-1">
        <ConnectorStylesPanel />
        <main className="min-w-0 flex-1">
          <MindMapCanvas />
        </main>
        <Sidebar />
      </div>
      {!sidebarOpen && (
        <button
          onClick={() => useUiStore.getState().toggleSidebar()}
          className="fixed bottom-3 right-3 rounded-full px-2.5 py-1.5 text-xs shadow"
          style={{ backgroundColor: 'var(--color-accent)' }}
        >
          Open panel
        </button>
      )}
      {toastMessage && (
        <div
          className="fixed left-1/2 top-14 z-50 -translate-x-1/2 rounded-full px-3 py-1.5 text-xs shadow-lg"
          style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-cream)' }}
        >
          {toastMessage}
        </div>
      )}
      <AuthPanel />
      <ShareModal />
      <BuddyPlayground />
      <BackupModal />
      <ProjectsDashboard />
      <StyleLibraryPanel />
      <NodeLibraryPanel />
      <ImageLightbox />
      <Whiteboard />
      <TradeAnalysis />
      <TradeLinkPickerModal />
      <TradeDetailModal />
      <StrategyTester />
      {terminalOpen && (
        <Suspense fallback={null}>
          <TerminalScreen />
        </Suspense>
      )}
      <ChecklistPanel />
      <LaunchScreen />
    </div>
  )
}
