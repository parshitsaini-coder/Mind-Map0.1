import { useEffect } from 'react'

// Frame-rate governor for the Strategy Tester table and the shared-link view.
//
// Goal: scrolling never janks, on any phone or laptop, at any refresh rate.
// How: while the user scrolls we sample real frame times with requestAnimation-
// Frame. If a device keeps missing frames, the root gets data-perf="lite" and
// CSS (index.css, "LITE MODE") drops the costly paint work: gradients, shadows,
// blur, animations, transitions. Nothing else changes, so it still looks right,
// just flatter, and it scrolls like butter.
//
// Overrides (remembered on this device):
//   ?lite=1   force lite        ?lite=0   force full        ?lite=auto  back to auto
//   ?perf=1   show a tiny live FPS / jank readout (bottom-left)
const KEY = 'st-perf-mode'
const ROOT_SEL = '[data-scroll-root],[data-ta-theme]'
const JANK_MS = 22 // slower than ~45 fps counts as a dropped frame
const MIN_FRAMES = 18 // ignore tiny scroll flicks
const JANK_RATIO = 0.12 // >12 % dropped frames in a scroll = janky
const STRIKES = 2 // two janky scrolls in a row -> lite

function readMode() {
  try {
    const q = new URLSearchParams(window.location.search)
    if (q.has('lite')) {
      const v = q.get('lite')
      if (v === '1') localStorage.setItem(KEY, 'lite')
      else if (v === '0') localStorage.setItem(KEY, 'full')
      else localStorage.removeItem(KEY)
    }
    return localStorage.getItem(KEY) || 'auto'
  } catch {
    return 'auto'
  }
}

export function usePerfGovernor(active) {
  useEffect(() => {
    if (!active) return undefined
    const mode = readMode()
    let root = null
    const getRoot = () => (root && root.isConnected ? root : (root = document.querySelector(ROOT_SEL)))
    const setLite = (on) => {
      const el = getRoot()
      if (!el) return
      if (on) el.dataset.perf = 'lite'
      else delete el.dataset.perf
    }

    // HUD (plain DOM, no React, no cost when off)
    let hud = null
    if (new URLSearchParams(window.location.search).get('perf') === '1') {
      hud = document.createElement('div')
      hud.style.cssText =
        'position:fixed;left:6px;bottom:6px;z-index:99999;padding:3px 7px;border-radius:6px;font:600 10px/1.3 ui-monospace,monospace;color:#0f0;background:rgba(0,0,0,.78);pointer-events:none'
      document.body.appendChild(hud)
    }
    const show = (txt) => {
      if (hud) hud.textContent = txt
    }

    if (mode === 'lite') {
      setLite(true)
      show('LITE (forced)')
      return () => {
        setLite(false)
        hud?.remove()
      }
    }
    if (mode === 'full') {
      setLite(false)
      show('FULL (forced)')
      return () => hud?.remove()
    }

    // auto: sample frames only while a scroll is in progress
    let raf = 0
    let sampling = false
    let last = 0
    let frames = 0
    let jank = 0
    let worst = 0
    let strikes = 0
    let stopTimer = 0
    let lite = false

    const loop = (t) => {
      if (last) {
        const d = t - last
        frames++
        if (d > JANK_MS) jank++
        if (d > worst) worst = d
      }
      last = t
      raf = requestAnimationFrame(loop)
    }
    const start = () => {
      if (sampling) return
      sampling = true
      last = 0
      frames = 0
      jank = 0
      worst = 0
      raf = requestAnimationFrame(loop)
    }
    const stop = () => {
      if (!sampling) return
      sampling = false
      cancelAnimationFrame(raf)
      if (frames >= MIN_FRAMES) {
        const ratio = jank / frames
        show(`${lite ? 'LITE' : 'FULL'} · jank ${(ratio * 100).toFixed(0)}% · worst ${worst.toFixed(0)}ms`)
        if (!lite) {
          strikes = ratio > JANK_RATIO ? strikes + 1 : 0
          if (strikes >= STRIKES) {
            lite = true
            setLite(true)
          }
        }
      }
    }
    const onScroll = (e) => {
      const el = getRoot()
      if (!el || !el.contains(e.target)) return
      start()
      clearTimeout(stopTimer)
      stopTimer = setTimeout(stop, 160)
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    show('AUTO')
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true })
      cancelAnimationFrame(raf)
      clearTimeout(stopTimer)
      setLite(false)
      hud?.remove()
    }
  }, [active])
}
