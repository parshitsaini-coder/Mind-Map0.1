import { useEffect } from 'react'

// While the user is scrolling (wheel, touch, scrollbar drag) set
// data-scrolling="1" on the themed root and clear it shortly after the scroll
// stops. CSS uses it to switch off hover effects, transitions and looping
// animations, so a scroll frame only has to move already-painted layers.
//
// 120 Hz notes:
//  - ONE passive, capturing listener on the document (scroll doesn't bubble).
//  - The listener does almost nothing per event: it flips the attribute only
//    when it isn't already set, and re-arms ONE timer with a cheap timestamp
//    check instead of clearTimeout/setTimeout on every event (that churn shows
//    up on phones at 120 events/s).
//  - Where the browser has the `scrollend` event it clears the flag exactly
//    when the scroll (incl. momentum) finishes; the timer is just the fallback.
//  - The root is any element with data-ta-theme OR data-scroll-root, so shared
//    pages without a theme attribute work too.
const ROOT_SEL = '[data-scroll-root],[data-ta-theme]'
const IDLE_MS = 120

export function useScrollingFlag(active) {
  useEffect(() => {
    if (!active) return undefined
    let root = null
    let timer = 0
    let last = 0
    const hasScrollEnd = 'onscrollend' in window

    const getRoot = () => (root && root.isConnected ? root : (root = document.querySelector(ROOT_SEL)))
    const clear = () => {
      timer = 0
      if (root) delete root.dataset.scrolling
    }
    const arm = () => {
      if (timer) return
      timer = setTimeout(function tick() {
        const left = IDLE_MS - (performance.now() - last)
        if (left > 4) timer = setTimeout(tick, left)
        else clear()
      }, IDLE_MS)
    }
    const onScroll = (e) => {
      const el = getRoot()
      if (!el || !el.contains(e.target)) return
      last = performance.now()
      if (el.dataset.scrolling !== '1') el.dataset.scrolling = '1'
      if (!hasScrollEnd) arm()
    }
    const onScrollEnd = (e) => {
      const el = getRoot()
      if (el && el.contains(e.target)) clear()
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    if (hasScrollEnd) document.addEventListener('scrollend', onScrollEnd, { capture: true, passive: true })
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true })
      document.removeEventListener('scrollend', onScrollEnd, { capture: true })
      clearTimeout(timer)
      if (root) delete root.dataset.scrolling
    }
  }, [active])
}
