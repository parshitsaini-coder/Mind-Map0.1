import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './perf-mobile.css'
import { decodeMapFromParam } from './utils/exportShareLink.js'

// Each entry point is its own chunk. A shared link used to download the WHOLE
// app (editor, terminal, whiteboard … ~2.5 MB) just to show one read-only
// page; now a visitor only fetches the viewer they actually open.
const App = lazy(() => import('./App.jsx'))
const SharedMapView = lazy(() => import('./components/viewer/SharedMapView.jsx'))
const LiveMapView = lazy(() => import('./components/viewer/LiveMapView.jsx'))
const TradeShareView = lazy(() => import('./components/viewer/TradeShareView.jsx'))
const StrategyShareView = lazy(() => import('./components/viewer/StrategyShareView.jsx'))
const InstallPrompt = lazy(() => import('./components/common/InstallPrompt.jsx'))

// Plain CSS spinner — no JS animation library needed before the chunk lands.
function Boot() {
  return (
    <div style={{ display: 'flex', height: '100dvh', width: '100%', alignItems: 'center', justifyContent: 'center', background: '#ecebe4' }}>
      <div className="boot-spin" />
    </div>
  )
}

// Section — shared-link routing. A URL like `...?map=<encoded>` (one-time,
// produced by the Share modal's "One-time" tab), `...?live=<id>` (produced
// by its "Live" tab), or `...?tradeShare=<id>` (produced by Trade
// Analysis's own Share button) should show ONLY that shared content — no
// top toolbar, no tabs bar, no side panels — with expand/collapse (or
// scrolling, for the trade viewer) as the only interaction. Deciding this
// here, before <App/> ever mounts, means the viewer never touches the
// visitor's own saved projects, auth session, or local/cloud autosave:
// none of that code runs at all in any of these branches.
function Root() {
  const params = new URLSearchParams(window.location.search)
  const mapParam = params.get('map')
  const liveParam = params.get('live')
  const tradeShareParam = params.get('tradeShare')
  const strategyShareParam = params.get('strategyShare')

  if (strategyShareParam) {
    return <StrategyShareView shareId={strategyShareParam} />
  }

  if (tradeShareParam) {
    return <TradeShareView shareId={tradeShareParam} />
  }

  if (liveParam) {
    return <LiveMapView shareId={liveParam} />
  }

  if (mapParam) {
    const decoded = decodeMapFromParam(mapParam)
    if (decoded?.nodes) {
      return (
        <SharedMapView
          nodes={decoded.nodes}
          edges={decoded.edges || []}
          checklists={decoded.checklists || []}
          trades={decoded.trades || []}
          validationRules={decoded.validationRules || []}
          themeName={decoded.themeName}
        />
      )
    }
    // Malformed/corrupted link — fall back to a small message rather than
    // a blank screen or silently opening the visitor's own editor.
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#ecebe4] text-sm text-[#242423]">
        This share link looks broken or out of date.
      </div>
    )
  }

  return (
    <>
      <App />
      <InstallPrompt />
    </>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={<Boot />}>
      <Root />
    </Suspense>
  </StrictMode>,
)

// PWA — register the service worker (production builds only, so it never
// serves stale files while developing).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
