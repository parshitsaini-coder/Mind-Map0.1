import { useEffect } from 'react'

// While the user is scrolling (wheel, touch, scrollbar drag) set
// data-scrolling="1" on the Trade Analysis root and clear it ~140 ms after the
// last scroll event. CSS uses it to switch off hover effects, transitions and
// looping backdrop animations, so scrolling only has to paint, never restyle.
// One passive, capturing listener on the document — scroll doesn't bubble, so
// this catches every scroller inside Analysis without wiring each one.
export function useScrollingFlag(active) {
  useEffect(() => {
    if (!active) return undefined
    let timer = 0
    let root = null
    const onScroll = (e) => {
      const el = root && root.isConnected ? root : (root = document.querySelector('[data-ta-theme]'))
      if (!el || !el.contains(e.target)) return
      if (el.dataset.scrolling !== '1') el.dataset.scrolling = '1'
      clearTimeout(timer)
      timer = setTimeout(() => { delete el.dataset.scrolling }, 140)
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true })
      clearTimeout(timer)
      if (root) delete root.dataset.scrolling
    }
  }, [active])
}
