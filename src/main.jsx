import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import InstallPrompt from './components/common/InstallPrompt.jsx'

// Every route is its own chunk. A shared link used to download, parse and run
// the WHOLE editor bundle (mind map, TipTap, emoji picker, PDF/HTML export,
// ~2.5 MB) before showing a single row — on a phone that is seconds of a blank
// screen. Now `?strategyShare=` only fetches the viewer, and the editor only
// fetches the editor. Nothing about what each screen shows has changed.
import ShareLoader from './components/viewer/ShareLoader.jsx'

const App = lazy(() => import('./App.jsx'))
const LiveMapView = lazy(() => import('./components/viewer/LiveMapView.jsx'))
const TradeShareView = lazy(() => import('./components/viewer/TradeShareView.jsx'))
const StrategyShareView = lazy(() => import('./components/viewer/StrategyShareView.jsx'))
// `?map=` decodes the map before choosing what to show, so the decoder and the
// viewer load together.
const OneTimeMapRoute = lazy(async () => {
  const [{ decodeMapFromParam }, { default: SharedMapView }] = await Promise.all([
    import('./utils/exportShareLink.js'),
    import('./components/viewer/SharedMapView.jsx'),
  ])
  function OneTimeMap({ param }) {
    const decoded = decodeMapFromParam(param)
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
  return { default: OneTimeMap }
})

// Same neutral screen the viewers show while their data loads, so a share link
// goes straight from this to the content with no flash.
function ViewerFallback() {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-[#ecebe4]">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#242423]/20 border-t-[#242423]/60" />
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
const params = new URLSearchParams(window.location.search)
const mapParam = params.get('map')
const liveParam = params.get('live')
const tradeShareParam = params.get('tradeShare')
const strategyShareParam = params.get('strategyShare')

// Start fetching the shared strategy right away, in parallel with the viewer's
// code download, instead of after it has loaded and mounted.
if (strategyShareParam) {
  import('./lib/strategyShare.js').then((m) => m.prefetchStrategyShare(strategyShareParam)).catch(() => {})
}

function Root() {
  if (strategyShareParam) {
    return (
      <Suspense fallback={<ShareLoader />}>
        <StrategyShareView shareId={strategyShareParam} />
      </Suspense>
    )
  }

  if (tradeShareParam) {
    return (
      <Suspense fallback={<ViewerFallback />}>
        <TradeShareView shareId={tradeShareParam} />
      </Suspense>
    )
  }

  if (liveParam) {
    return (
      <Suspense fallback={<ViewerFallback />}>
        <LiveMapView shareId={liveParam} />
      </Suspense>
    )
  }

  if (mapParam) {
    return (
      <Suspense fallback={<ViewerFallback />}>
        <OneTimeMapRoute param={mapParam} />
      </Suspense>
    )
  }

  return (
    <>
      <Suspense fallback={null}>
        <App />
      </Suspense>
      <InstallPrompt />
    </>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)

// PWA — register the service worker (production builds only, so it never
// serves stale files while developing).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
