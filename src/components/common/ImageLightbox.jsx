import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'framer-motion'
import {
  X,
  Trash2,
  ZoomIn,
  ZoomOut,
  Maximize,
  RotateCw,
  RotateCcw,
  ScanSearch,
  Contrast,
  Download,
  Expand,
  Shrink,
  Keyboard,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ArrowRight,
  ArrowDown,
} from 'lucide-react'
import { useUiStore } from '../../store/uiStore'
import { maskedImage } from '../../utils/detectUsernameBox'
import QualityPicker from './QualityPicker'
import { canResize, qualityUrl, savedQuality, saveQuality } from '../../lib/imageQuality'

// Fullscreen image viewer (node images, trade screenshots, share pages).
//
// Advanced zoom, built on the same ideas as a native photo viewer:
//  - wheel / trackpad-pinch zoom around the cursor, two-finger pinch on touch
//  - drag to pan with momentum, rubber-band at the edges, grab mid-flight
//  - double-click / double-tap: fit <-> zoom at that point
//  - toolbar: zoom in/out, fit, actual pixels (1:1), rotate, loupe, invert,
//    fullscreen, download; a minimap when zoomed in; keyboard shortcuts
// Click the empty backdrop (when not zoomed), press Escape or use the close
// button to dismiss. Callers that pass `onRemove` to openImageLightbox also
// get a "Remove image" button.
//
// Viewer pages (`blurCorner`): the TradingView username is blurred into the
// pixels. If that fails, a CSS blur overlay is used instead — in that case
// zoom is capped and loupe / minimap / download are disabled so the hidden
// text can't be magnified or copied.

const MAX_ZOOM_FLOOR = 8
const SPRING = { type: 'spring', stiffness: 260, damping: 30, mass: 0.9 }
const LENS = 168 // loupe diameter, px
const LENS_ZOOM = 3

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
// Past the edge, follow the finger less and less (Apple's rubber-band curve).
const rubber = (over, dim, c = 0.55) => {
  const a = Math.abs(over)
  return Math.sign(over) * ((a * dim * c) / (dim + c * a))
}

function IconBtn({ label, onClick, active, disabled, children }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition-colors max-md:h-10 max-md:w-10 ${
        active ? 'bg-white/30' : 'hover:bg-white/15'
      } ${disabled ? 'pointer-events-none opacity-30' : ''}`}
    >
      {children}
    </button>
  )
}

const SHORTCUTS = [
  ['Scroll / pinch', 'Zoom at cursor'],
  ['Drag', 'Pan (when zoomed)'],
  ['Double-click', 'Fit ↔ zoom here'],
  ['+  /  −', 'Zoom in / out'],
  ['0', 'Fit to screen'],
  ['1', 'Actual pixels (100%)'],
  ['← ↑ → ↓', 'Pan'],
  ['R  /  Shift+R', 'Rotate'],
  ['L', 'Loupe (3× lens)'],
  ['I', 'Invert colours'],
  ['F', 'Fullscreen'],
  ['Esc', 'Close'],
]

export default function ImageLightbox({ blurCorner = false, unmasked = false }) {
  const rawUrl = useUiStore((s) => s.imageLightboxUrl)
  const onRemove = useUiStore((s) => s.imageLightboxOnRemove)
  const close = useUiStore((s) => s.closeImageLightbox)
  // Strategy Tester: opened from an image column → previous / next entry's image.
  const gallery = useUiStore((s) => s.imageLightboxGallery)
  const step = useUiStore((s) => s.stepImageLightbox)
  const galleryCount = gallery?.items.length || 0
  const setAxis = useUiStore((s) => s.setImageGalleryAxis)
  const axis = gallery?.axis
  const galleryIdx = gallery?.index ?? 0
  const reduceMotion = useReducedMotion()

  // Loading quality: asked before the first image, then remembered. Hosts that
  // can't resize are only explained once per visit and never saved as a choice.
  const [quality, setQuality] = useState(savedQuality)
  const [noResizeSeen, setNoResizeSeen] = useState(false)
  const [picking, setPicking] = useState(false)
  const [badUrl, setBadUrl] = useState(null) // a resized copy that failed to load
  const remote = /^https?:/i.test(rawUrl || '')
  const mustAsk = remote && (canResize(rawUrl) ? !quality : !noResizeSeen)
  const sized = rawUrl && !mustAsk ? qualityUrl(rawUrl, quality) : null
  const url = sized && sized === badUrl ? rawUrl : sized

  const pickQuality = (id) => {
    if (canResize(rawUrl)) {
      setQuality(id)
      saveQuality(id)
    } else setNoResizeSeen(true)
    setPicking(false)
  }
  const cancelPick = useCallback(() => {
    if (picking) setPicking(false)
    else close()
  }, [picking, close])

  // The TradingView username (top-left of a screenshot) is blurred into the
  // actual pixels, so zoom / loupe / download / right-click-copy can never
  // show it. Viewer pages (`blurCorner`) always mask; in the owner's app we
  // mask when a TradingView-style username row is detected and leave every
  // other image (plain node images) alone.
  // masked: null = still checking, { url } = masked copy, { plain } = nothing
  // to hide, { failed } = canvas can't be read (cross-origin).
  const [masked, setMasked] = useState(null)
  // Already-blurred canvas, shown while the full <img> is still being encoded.
  const [preview, setPreview] = useState(null)
  const [shownSrc, setShownSrc] = useState(null) // last src the <img> finished loading
  const previewRef = useCallback((node) => {
    if (!node || !preview) return
    node.width = preview.width
    node.height = preview.height
    node.getContext('2d').drawImage(preview, 0, 0)
  }, [preview])
  useEffect(() => {
    setMasked(null)
    setPreview(null)
    setShownSrc(null)
    if (!url) return
    // The owner chose to show the chart exactly as uploaded (share option).
    if (unmasked) {
      setMasked({ plain: true, url })
      return
    }
    let alive = true
    maskedImage(url, { requireDetect: !blurCorner, onPreview: (c) => { if (alive) setPreview(c) } }).then((m) => {
      if (alive) setMasked(m || { failed: true })
    })
    return () => {
      alive = false
    }
  }, [url, blurCorner, unmasked])

  // CSS-overlay fallback (or still masking) on viewer pages: zoom is capped
  // and loupe / minimap / download are off so hidden text can't be enlarged.
  const unsafe = blurCorner && (!masked || masked.failed)
  const src = masked && masked.url && !masked.plain && !masked.failed ? masked.url : url

  // ── view state (motion values: no React re-render per frame) ──────────────
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const scale = useMotionValue(1)
  const rotate = useMotionValue(0)

  const stageRef = useRef(null)
  const boxRef = useRef(null) // the transformed wrapper (image + overlay)
  const imgRef = useRef(null)
  const miniRef = useRef(null)
  const rotQ = useRef(0) // quarter turns, unbounded
  const natural = useRef({ w: 0, h: 0 })
  const anims = useRef([])
  const pointers = useRef(new Map())
  const gesture = useRef(null)
  const lastTap = useRef({ t: 0, x: 0, y: 0 })

  const [ready, setReady] = useState(false)
  const [, setTick] = useState(0)
  const [loupe, setLoupe] = useState(false)
  const [lensPos, setLensPos] = useState(null)
  const [invert, setInvert] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [help, setHelp] = useState(false)
  const [hint, setHint] = useState(true)
  const [grabbing, setGrabbing] = useState(false)

  const stopAnims = () => {
    anims.current.forEach((a) => a.stop())
    anims.current = []
  }
  const run = (mv, to, opts) => {
    if (reduceMotion) {
      mv.set(to)
      return
    }
    anims.current.push(animate(mv, to, { ...opts, onComplete: () => snapPx(mv) }))
  }
  const snapPx = (mv) => {
    if (mv !== x && mv !== y) return
    const dpr = window.devicePixelRatio || 1
    mv.set(Math.round(mv.get() * dpr) / dpr)
  }

  // ── geometry ──────────────────────────────────────────────────────────────
  const dims = () => {
    const stage = stageRef.current
    const box = boxRef.current
    if (!stage || !box) return null
    const w = box.offsetWidth
    const h = box.offsetHeight
    if (!w || !h) return null
    const odd = Math.abs(rotQ.current) % 2 === 1
    const dw = odd ? h : w
    const dh = odd ? w : h
    const sw = stage.clientWidth
    const sh = stage.clientHeight
    const minS = Math.min(1, (sw - 32) / dw, (sh - 120) / dh)
    const s100 = natural.current.w ? natural.current.w / w : 1
    const cap = unsafe ? 1.6 : Math.max(MAX_ZOOM_FLOOR, s100 * 4)
    const maxS = Math.max(cap, minS)
    return { w, h, dw, dh, sw, sh, minS: Math.min(minS, maxS), maxS, s100 }
  }
  const limits = (d, s) => ({
    mx: Math.max(0, (d.dw * s - d.sw) / 2),
    my: Math.max(0, (d.dh * s - d.sh) / 2),
  })

  const fitView = useCallback(
    (instant) => {
      const d = dims()
      if (!d) return
      stopAnims()
      if (instant || reduceMotion) {
        scale.set(d.minS)
        x.set(0)
        y.set(0)
        return
      }
      run(scale, d.minS, SPRING)
      run(x, 0, SPRING)
      run(y, 0, SPRING)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reduceMotion, unsafe]
  )

  // Zoom to `target` keeping screen point (px, py) — relative to the stage
  // centre — fixed under the cursor.
  const zoomTo = useCallback(
    (target, px = 0, py = 0, { instant = false } = {}) => {
      const d = dims()
      if (!d) return
      const s0 = scale.get()
      const s1 = clamp(target, d.minS, d.maxS)
      const k = s1 / s0
      const lim = limits(d, s1)
      const nx = clamp(px - k * (px - x.get()), -lim.mx, lim.mx)
      const ny = clamp(py - k * (py - y.get()), -lim.my, lim.my)
      stopAnims()
      if (instant || reduceMotion) {
        scale.set(s1)
        x.set(nx)
        y.set(ny)
        return
      }
      run(scale, s1, SPRING)
      run(x, nx, SPRING)
      run(y, ny, SPRING)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reduceMotion, unsafe]
  )

  const zoomBy = (f) => zoomTo(scale.get() * f)
  const actualSize = () => {
    const d = dims()
    if (d) zoomTo(d.s100)
  }
  const rotateBy = (dir) => {
    rotQ.current += dir
    const d = dims()
    if (!d) return
    stopAnims()
    run(rotate, rotQ.current * 90, SPRING)
    run(scale, d.minS, SPRING)
    run(x, 0, SPRING)
    run(y, 0, SPRING)
  }

  // After a gesture: spring back inside [min, max] and the pan limits.
  const settle = (vx = 0, vy = 0) => {
    const d = dims()
    if (!d) return
    const s = clamp(scale.get(), d.minS, d.maxS)
    if (Math.abs(s - scale.get()) > 1e-4) {
      const k = s / scale.get()
      run(scale, s, SPRING)
      // keep the view centre stable while the scale springs back
      run(x, clamp(x.get() * k, -limits(d, s).mx, limits(d, s).mx), SPRING)
      run(y, clamp(y.get() * k, -limits(d, s).my, limits(d, s).my), SPRING)
      return
    }
    const lim = limits(d, s)
    const glide = (mv, v, max) => {
      if (max <= 0) {
        run(mv, 0, SPRING)
        return
      }
      if (reduceMotion) {
        mv.set(clamp(mv.get(), -max, max))
        return
      }
      anims.current.push(
        animate(mv, mv.get(), {
          onComplete: () => snapPx(mv),
          type: 'inertia',
          velocity: v,
          min: -max,
          max,
          power: 0.9,
          timeConstant: 280,
          bounceStiffness: 380,
          bounceDamping: 38,
        })
      )
    }
    glide(x, vx, lim.mx)
    glide(y, vy, lim.my)
  }

  // ── lifecycle: reset when a new image opens ───────────────────────────────
  useEffect(() => {
    setReady(false)
    setLoupe(false)
    setLensPos(null)
    setInvert(false)
    setHelp(false)
    setHint(true)
    rotQ.current = 0
    stopAnims()
    x.set(0)
    y.set(0)
    rotate.set(0)
    scale.set(0.9)
    natural.current = { w: 0, h: 0 }
    pointers.current.clear()
    gesture.current = null
    if (!url) return
    const t = setTimeout(() => setHint(false), 3600)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  const onImgLoad = (e) => {
    natural.current = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight }
    setReady(true)
    requestAnimationFrame(() => {
      const d = dims()
      if (!d) return
      stopAnims()
      scale.set(d.minS * 0.92)
      run(scale, d.minS, { type: 'spring', stiffness: 300, damping: 26 })
    })
  }

  // Keep the fit when the window resizes while the image is at fit.
  useEffect(() => {
    if (!url) return
    const onResize = () => {
      const d = dims()
      if (!d) return
      if (scale.get() <= d.minS * 1.001 || scale.get() < d.minS) fitView(true)
      else settle(0, 0)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  // Re-render the UI (zoom %, minimap, loupe) as the view changes — coalesced
  // to one update per frame.
  useEffect(() => {
    if (!url) return
    let raf = 0
    const bump = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        setTick((n) => (n + 1) % 1e6)
      })
    }
    const offs = [x.on('change', bump), y.on('change', bump), scale.on('change', bump), rotate.on('change', bump)]
    return () => {
      offs.forEach((o) => o())
      if (raf) cancelAnimationFrame(raf)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const stage = stageRef.current
    if (!url || !stage) return
    const onWheel = (e) => {
      e.preventDefault()
      const d = dims()
      if (!d) return
      stopAnims()
      const r = stage.getBoundingClientRect()
      const px = e.clientX - r.left - r.width / 2
      const py = e.clientY - r.top - r.height / 2
      // Line-mode wheels report ~3 per notch, pixel-mode ~100; ctrl = pinch.
      const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
      const f = Math.exp(-delta * (e.ctrlKey ? 0.0100 : 0.0016))
      const s0 = scale.get()
      const s1 = clamp(s0 * f, d.minS, d.maxS)
      const k = s1 / s0
      const lim = limits(d, s1)
      scale.set(s1)
      x.set(clamp(px - k * (px - x.get()), -lim.mx, lim.mx))
      y.set(clamp(py - k * (py - y.get()), -lim.my, lim.my))
      setHint(false)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ready, unsafe])

  // ── keyboard ──────────────────────────────────────────────────────────────
  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) document.exitFullscreen()
      else stageRef.current?.parentElement?.requestFullscreen?.()
    } catch {
      /* not allowed here */
    }
  }, [])
  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  useEffect(() => {
    if (!url) return
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const tag = (e.target?.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea') return
      const k = e.key
      if (k === 'Escape') {
        if (help) setHelp(false)
        else if (!document.fullscreenElement) close()
        return
      }
      // Previous / next entry: PageUp / PageDown always, ← → when the image is at "Fit"
      // (zoomed in, the arrows keep panning like before).
      if (gallery && galleryCount > 1) {
        const dd = dims()
        const fit = !dd || scale.get() <= dd.minS * 1.001
        if (k === 'PageUp' || (fit && (k === 'ArrowLeft' || (axis === 'down' && k === 'ArrowUp')))) { step(-1); e.preventDefault(); return }
        if (k === 'PageDown' || (fit && (k === 'ArrowRight' || (axis === 'down' && k === 'ArrowDown')))) { step(1); e.preventDefault(); return }
      }
      const d = dims()
      const stepPx = 60
      const nudge = (dx, dy) => {
        if (!d) return
        const lim = limits(d, scale.get())
        stopAnims()
        run(x, clamp(x.get() + dx, -lim.mx, lim.mx), SPRING)
        run(y, clamp(y.get() + dy, -lim.my, lim.my), SPRING)
      }
      if (k === '+' || k === '=') zoomBy(1.5)
      else if (k === '-' || k === '_') zoomBy(1 / 1.5)
      else if (k === '0') fitView()
      else if (k === '1') actualSize()
      else if (k === 'r') rotateBy(1)
      else if (k === 'R') rotateBy(-1)
      else if (k === 'l' || k === 'L') {
        if (!unsafe) setLoupe((v) => !v)
      }
      else if (k === 'i' || k === 'I') setInvert((v) => !v)
      else if (k === 'f' || k === 'F') toggleFullscreen()
      else if (k === '?' || k === 'h' || k === 'H') setHelp((v) => !v)
      else if (k === 'ArrowLeft') nudge(stepPx, 0)
      else if (k === 'ArrowRight') nudge(-stepPx, 0)
      else if (k === 'ArrowUp') nudge(0, stepPx)
      else if (k === 'ArrowDown') nudge(0, -stepPx)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, close, help, unsafe, toggleFullscreen, gallery, galleryCount, step, axis])

  // Warm the neighbours so ‹ › feels instant.
  useEffect(() => {
    if (!gallery) return
    for (const i of [gallery.index - 1, gallery.index + 1]) {
      const it = gallery.items[i]
      if (!it || (canResize(it.url) && !quality)) continue
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.src = qualityUrl(it.url, quality)
    }
  }, [gallery, quality])

  // ── pointer gestures ──────────────────────────────────────────────────────
  const rel = (e) => {
    const r = stageRef.current.getBoundingClientRect()
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
  }

  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    stageRef.current.setPointerCapture?.(e.pointerId)
    stopAnims() // grab the image mid-flight
    const p = rel(e)
    pointers.current.set(e.pointerId, { x: p.x, y: p.y })
    const d = dims()
    if (!d) return
    if (pointers.current.size === 1) {
      gesture.current = {
        type: 'pan',
        sx: p.x,
        sy: p.y,
        rawX: x.get(),
        rawY: y.get(),
        moved: 0,
        t0: performance.now(),
        samples: [{ t: performance.now(), x: p.x, y: p.y }],
        onImage: !!e.target.closest?.('[data-zoom-box]'),
      }
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      gesture.current = {
        type: 'pinch',
        dist0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        s0: scale.get(),
        mid0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        t0: { x: x.get(), y: y.get() },
      }
      setGrabbing(true)
    }
  }

  const onPointerMove = (e) => {
    const p = rel(e)
    if (loupe && !unsafe && e.pointerType !== 'touch') {
      const r = stageRef.current.getBoundingClientRect()
      setLensPos({ x: p.x + r.width / 2, y: p.y + r.height / 2, cx: r.width / 2, cy: r.height / 2 })
    }
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: p.x, y: p.y })
    const g = gesture.current
    const d = dims()
    if (!g || !d) return

    if (g.type === 'pan') {
      const dx = p.x - g.sx
      const dy = p.y - g.sy
      g.moved = Math.max(g.moved, Math.hypot(dx, dy))
      const s = scale.get()
      if (s <= d.minS * 1.001 && !loupe) return // nothing to pan at fit
      if (loupe) return
      if (g.moved > 3) setGrabbing(true)
      const lim = limits(d, s)
      const rawX = g.rawX + dx
      const rawY = g.rawY + dy
      x.set(clamp(rawX, -lim.mx, lim.mx) + rubber(rawX - clamp(rawX, -lim.mx, lim.mx), d.sw))
      y.set(clamp(rawY, -lim.my, lim.my) + rubber(rawY - clamp(rawY, -lim.my, lim.my), d.sh))
      const now = performance.now()
      g.samples.push({ t: now, x: p.x, y: p.y })
      while (g.samples.length > 2 && now - g.samples[0].t > 90) g.samples.shift()
    } else if (g.type === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const s1 = clamp(g.s0 * (dist / g.dist0), d.minS * 0.6, d.maxS * 1.2)
      const k = s1 / g.s0
      scale.set(s1)
      x.set(mid.x - k * (g.mid0.x - g.t0.x))
      y.set(mid.y - k * (g.mid0.y - g.t0.y))
      setHint(false)
    }
  }

  const endPointer = (e, cancelled) => {
    const g = gesture.current
    const p = pointers.current.get(e.pointerId)
    pointers.current.delete(e.pointerId)
    stageRef.current?.releasePointerCapture?.(e.pointerId)
    const d = dims()
    if (!g || !d) {
      setGrabbing(false)
      return
    }
    if (g.type === 'pinch') {
      // One finger left: continue as a pan from here.
      if (pointers.current.size === 1) {
        const [only] = [...pointers.current.values()]
        gesture.current = {
          type: 'pan',
          sx: only.x,
          sy: only.y,
          rawX: x.get(),
          rawY: y.get(),
          moved: 99,
          t0: performance.now(),
          samples: [{ t: performance.now(), x: only.x, y: only.y }],
          onImage: true,
        }
      } else {
        gesture.current = null
        setGrabbing(false)
        settle(0, 0)
      }
      return
    }

    setGrabbing(false)
    gesture.current = null
    if (cancelled || !p) return

    const now = performance.now()
    const isTap = g.moved < 8 && now - g.t0 < 350
    if (isTap) {
      const prev = lastTap.current
      const dbl = now - prev.t < 320 && Math.hypot(p.x - prev.x, p.y - prev.y) < 36
      lastTap.current = dbl ? { t: 0, x: 0, y: 0 } : { t: now, x: p.x, y: p.y }
      if (dbl && g.onImage) {
        const zoomed = scale.get() > d.minS * 1.08
        zoomTo(zoomed ? d.minS : Math.max(d.s100, d.minS * 2.5), p.x, p.y)
        setHint(false)
        return
      }
      // A tap on the empty backdrop closes (only when not zoomed in).
      if (!g.onImage && scale.get() <= d.minS * 1.02) {
        close()
        return
      }
    }

    // Release: hand the finger's velocity to a momentum glide.
    let vx = 0
    let vy = 0
    const s = g.samples
    if (s && s.length >= 2) {
      const a = s[0]
      const b = s[s.length - 1]
      const dt = Math.max(16, b.t - a.t)
      if (now - b.t < 80) {
        vx = ((b.x - a.x) / dt) * 1000
        vy = ((b.y - a.y) / dt) * 1000
      }
    }
    settle(vx, vy)
  }

  // ── minimap ───────────────────────────────────────────────────────────────
  const d0 = ready ? dims() : null
  const sNow = scale.get()
  const showMini = !!d0 && !unsafe && sNow > d0.minS * 1.15
  let mini = null
  if (showMini) {
    const W = d0.dw * sNow
    const H = d0.dh * sNow
    const left = (W / 2 - x.get() - d0.sw / 2) / W
    const top = (H / 2 - y.get() - d0.sh / 2) / H
    mini = {
      l: clamp(left, 0, 1),
      t: clamp(top, 0, 1),
      w: clamp(d0.sw / W, 0, 1),
      h: clamp(d0.sh / H, 0, 1),
      aspect: d0.dw / d0.dh,
    }
  }
  const miniMove = (e) => {
    const d = dims()
    const box = miniRef.current
    if (!d || !box) return
    const r = box.getBoundingClientRect()
    const fx = clamp((e.clientX - r.left) / r.width, 0, 1)
    const fy = clamp((e.clientY - r.top) / r.height, 0, 1)
    const s = scale.get()
    const lim = limits(d, s)
    stopAnims()
    x.set(clamp((d.dw * s) / 2 - fx * d.dw * s, -lim.mx, lim.mx))
    y.set(clamp((d.dh * s) / 2 - fy * d.dh * s, -lim.my, lim.my))
  }

  // ── actions ───────────────────────────────────────────────────────────────
  const handleRemove = () => {
    onRemove?.()
    close()
  }
  const download = async () => {
    if (unsafe) return
    try {
      const res = await fetch(src)
      const blob = await res.blob()
      const href = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = href
      a.download = `screenshot-${Date.now()}.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(href), 2000)
    } catch {
      window.open(src, '_blank', 'noopener')
    }
  }

  const sCur = scale.get()
  const pct = d0 ? Math.round(((sCur * d0.w) / (natural.current.w || d0.w)) * 100) : 100
  const atFit = !d0 || sCur <= d0.minS * 1.001
  const cursor = loupe && !unsafe ? 'crosshair' : grabbing ? 'grabbing' : !atFit ? 'grab' : 'zoom-in'

  // Loupe: a second copy of the image, magnified around the cursor.
  let lens = null
  if (loupe && !unsafe && lensPos && d0) {
    const L = LENS_ZOOM
    const cx = lensPos.cx + x.get()
    const cy = lensPos.cy + y.get()
    lens = {
      left: lensPos.x - LENS / 2,
      top: lensPos.y - LENS / 2,
      ix: LENS / 2 + L * (cx - lensPos.x) - d0.w / 2,
      iy: LENS / 2 + L * (cy - lensPos.y) - d0.h / 2,
      s: sNow * L,
    }
  }

  // displayed pixels per source pixel
  const magnification = d0 && natural.current.w ? (sNow * d0.w) / natural.current.w : 1
  const filter = invert ? 'invert(1) hue-rotate(180deg)' : undefined

  return (
    <>
    <QualityPicker open={!!rawUrl && (mustAsk || picking)} url={rawUrl} current={canResize(rawUrl) ? quality : 'full'} onPick={pickQuality} onCancel={cancelPick} />
    <AnimatePresence>
      {url && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="ilb-root fixed inset-0 z-[200] select-none overflow-hidden bg-black/90"
        >
          <div
            ref={stageRef}
            className="absolute inset-0 flex items-center justify-center"
            style={{ touchAction: 'none', cursor }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => endPointer(e, false)}
            onPointerCancel={(e) => endPointer(e, true)}
            onPointerLeave={() => setLensPos(null)}
            onContextMenu={unsafe ? (e) => e.preventDefault() : undefined}
          >
            <motion.div
              ref={boxRef}
              data-zoom-box
              className="relative rounded-md shadow-2xl"
              style={{
                x,
                y,
                scale,
                rotate,
                lineHeight: 0,
                visibility: 'visible',
              }}
            >
              <img
                ref={imgRef}
                src={src}
                alt=""
                draggable={false}
                onLoad={(e) => {
                  setShownSrc(src)
                  onImgLoad(e)
                }}
                onError={() => { if (url !== rawUrl) setBadUrl(url) }}
                style={{
                  maxHeight: 'calc(100dvh - 120px)',
                  maxWidth: 'calc(100vw - 32px)',
                  visibility: !masked ? 'hidden' : 'visible',
                  filter,
                  imageRendering: magnification > 3 ? 'pixelated' : 'auto',
                }}
                className="block rounded-md object-contain"
              />
              {/* Shared (viewer) pages: TradingView screenshots print the
                  owner's username in the top-left corner — blur it so it
                  can't be read by whoever opens the link. */}
              {blurCorner && masked?.failed && (
                <div
                  aria-hidden
                  className="absolute"
                  style={{
                    left: 0,
                    top: 0,
                    width: '12%',
                    height: '3.8%',
                    minHeight: 10,
                    backdropFilter: 'blur(7px)',
                    WebkitBackdropFilter: 'blur(7px)',
                    background: 'rgba(150,150,150,0.35)',
                    pointerEvents: 'none',
                  }}
                />
              )}
            </motion.div>

            {lens && (
              <div
                aria-hidden
                className="pointer-events-none absolute overflow-hidden rounded-full"
                style={{
                  left: lens.left,
                  top: lens.top,
                  width: LENS,
                  height: LENS,
                  border: '2px solid rgba(255,255,255,0.85)',
                  boxShadow: '0 6px 24px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(0,0,0,0.4)',
                  background: '#111',
                }}
              >
                <img
                  src={src}
                  alt=""
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: lens.ix,
                    top: lens.iy,
                    width: d0.w,
                    height: d0.h,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    transform: `scale(${lens.s}) rotate(${rotate.get()}deg)`,
                    transformOrigin: 'center',
                    filter,
                  }}
                />
              </div>
            )}
          </div>

          {/* previous / next entry (Strategy Tester image column) */}
          {gallery && (galleryCount > 1 || gallery.all) && (
            <>
              <div className="pointer-events-none absolute inset-x-0 bottom-[84px] flex justify-center lg:bottom-auto lg:top-[max(16px,env(safe-area-inset-top))]">
                <div className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold tabular-nums text-white/90 backdrop-blur">
                  {galleryIdx + 1} / {galleryCount}
                  {gallery.items[galleryIdx]?.label ? <span className="ml-1.5 font-medium text-white/65">· {gallery.items[galleryIdx].label}</span> : null}
                </div>
              </div>
              {[-1, 1].map((dir) => {
                const disabled = galleryIdx + dir < 0 || galleryIdx + dir >= galleryCount
                return (
                  <motion.button
                    key={dir}
                    type="button"
                    disabled={disabled}
                    onClick={(e) => { e.stopPropagation(); step(dir) }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    whileTap={reduceMotion ? undefined : { scale: 0.88 }}
                    whileHover={reduceMotion || disabled ? undefined : { scale: 1.08 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 30 }}
                    aria-label={dir < 0 ? 'Previous image (←)' : 'Next image (→)'}
                    title={dir < 0 ? 'Previous entry (←)' : 'Next entry (→)'}
                    className={`absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-md hover:bg-white/25 disabled:pointer-events-none disabled:opacity-25 ${dir < 0 ? 'left-3 sm:left-5' : 'right-3 sm:right-5'}`}
                    style={{ boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.25), 0 6px 24px rgba(0,0,0,0.35)' }}
                  >
                    {axis === 'down' ? (dir < 0 ? <ChevronUp size={26} /> : <ChevronDown size={26} />) : dir < 0 ? <ChevronLeft size={26} /> : <ChevronRight size={26} />}
                  </motion.button>
                )
              })}
            </>
          )}

          {preview && (!masked || shownSrc !== src) && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <canvas ref={previewRef} data-preview className="rounded-md" style={{ maxHeight: 'calc(100dvh - 120px)', maxWidth: 'calc(100vw - 32px)' }} />
            </div>
          )}
          {(!ready || !masked) && !preview && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-2 text-xs font-medium text-white">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Loading…
              </div>
            </div>
          )}

          {/* top-right: direction, quality, remove + close */}
          <div className="absolute right-4 top-4 flex items-center gap-2" style={{ top: 'max(16px, env(safe-area-inset-top))' }}>
            {gallery?.all && (
              <div role="group" aria-label="Arrow direction" className="flex rounded-full bg-white/10 p-0.5 backdrop-blur" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                {[
                  ['right', ArrowRight, 'Right: isi date ki agli image'],
                  ['down', ArrowDown, 'Down: neeche wali date ki image'],
                ].map(([id, Icon, tip]) => (
                  <motion.button
                    key={id}
                    type="button"
                    whileTap={reduceMotion ? undefined : { scale: 0.85 }}
                    aria-label={tip}
                    aria-pressed={axis === id}
                    title={tip}
                    onClick={(e) => { e.stopPropagation(); setAxis(id) }}
                    className={`relative flex h-8 w-9 items-center justify-center rounded-full ${axis === id ? 'text-neutral-900' : 'text-white hover:bg-white/15'}`}
                  >
                    {axis === id && <motion.span layoutId="lb-axis" transition={{ type: 'spring', stiffness: 600, damping: 38 }} className="absolute inset-0 rounded-full bg-white" />}
                    <Icon size={16} strokeWidth={2.6} className="relative" />
                  </motion.button>
                ))}
              </div>
            )}
            {canResize(rawUrl) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setPicking(true)
                }}
                className="rounded-full bg-white/10 px-3 py-2 text-xs font-medium capitalize text-white hover:bg-white/20"
              >
                Quality: {quality === 'full' ? 'Original' : quality}
              </button>
            )}
            {onRemove && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  if (window.confirm('Remove this image?')) handleRemove()
                }}
                className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-red-500/80"
                aria-label="Remove image"
              >
                <Trash2 size={16} />
                Remove image
              </button>
            )}
            <button
              onClick={close}
              className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>

          {/* zoom readout / hint */}
          <div className="pointer-events-none absolute left-4 top-4 flex flex-col gap-2" style={{ top: 'max(16px, env(safe-area-inset-top))' }}>
            <div className="w-fit rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium tabular-nums text-white/90">
              {atFit ? 'Fit' : `${pct}%`}
            </div>
            <AnimatePresence>
              {hint && ready && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="w-fit max-w-[260px] rounded-lg bg-black/55 px-3 py-1.5 text-[11px] leading-snug text-white/85 backdrop-blur"
                >
                  Scroll or pinch to zoom · drag to pan · double-click to zoom in
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* minimap */}
          {mini && (
            <div
              className="absolute bottom-[76px] left-4 overflow-hidden rounded-md border border-white/30 bg-black/60 shadow-lg backdrop-blur"
              style={{ width: 132, touchAction: 'none' }}
            >
              <div
                ref={miniRef}
                className="relative cursor-pointer"
                style={{ width: '100%', aspectRatio: String(mini.aspect) }}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  e.currentTarget.setPointerCapture?.(e.pointerId)
                  miniMove(e)
                }}
                onPointerMove={(e) => {
                  if (e.buttons) miniMove(e)
                }}
              >
                <img
                  src={src}
                  alt=""
                  draggable={false}
                  className="absolute left-1/2 top-1/2 max-w-none object-fill opacity-80"
                  style={{
                    width: Math.abs(rotQ.current) % 2 ? `${100 / mini.aspect}%` : '100%',
                    height: Math.abs(rotQ.current) % 2 ? `${100 * mini.aspect}%` : '100%',
                    transform: `translate(-50%, -50%) rotate(${rotQ.current * 90}deg)`,
                    filter,
                  }}
                />
                <div
                  className="absolute rounded-[2px] border-2 border-sky-300"
                  style={{
                    left: `${mini.l * 100}%`,
                    top: `${mini.t * 100}%`,
                    width: `${mini.w * 100}%`,
                    height: `${mini.h * 100}%`,
                    boxShadow: '0 0 0 999px rgba(0,0,0,0.45)',
                  }}
                />
              </div>
            </div>
          )}

          {/* shortcuts */}
          <AnimatePresence>
            {help && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="absolute bottom-[76px] right-4 w-[260px] rounded-xl border border-white/15 bg-neutral-900/85 p-3 text-xs text-white shadow-2xl backdrop-blur-md"
              >
                <div className="mb-2 font-semibold">Shortcuts</div>
                <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                  {SHORTCUTS.map(([k, v]) => (
                    <div key={k} className="contents">
                      <span className="font-mono text-white/70">{k}</span>
                      <span className="text-white/90">{v}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* toolbar */}
          <div
            className="no-scrollbar absolute left-1/2 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-full border border-white/15 bg-neutral-900/60 px-1.5 py-1 shadow-2xl backdrop-blur-md"
            style={{ bottom: 'max(16px, env(safe-area-inset-bottom))' }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <IconBtn label="Zoom out (−)" onClick={() => zoomBy(1 / 1.5)} disabled={atFit}>
              <ZoomOut size={18} />
            </IconBtn>
            <button
              type="button"
              onClick={() => fitView()}
              title="Fit to screen (0)"
              className="min-w-[52px] shrink-0 rounded-full px-2 py-1.5 text-xs font-semibold tabular-nums text-white hover:bg-white/15"
            >
              {atFit ? 'Fit' : `${pct}%`}
            </button>
            <IconBtn label="Zoom in (+)" onClick={() => zoomBy(1.5)}>
              <ZoomIn size={18} />
            </IconBtn>
            <div className="mx-1 h-5 w-px shrink-0 bg-white/20" />
            <IconBtn label="Fit to screen (0)" onClick={() => fitView()} disabled={atFit}>
              <Maximize size={17} />
            </IconBtn>
            <button
              type="button"
              onClick={actualSize}
              title="Actual pixels — 100% (1)"
              className="h-9 shrink-0 rounded-full px-2 text-[11px] font-bold text-white hover:bg-white/15 max-md:h-10"
            >
              1:1
            </button>
            <div className="mx-1 h-5 w-px shrink-0 bg-white/20" />
            <IconBtn label="Rotate left (Shift+R)" onClick={() => rotateBy(-1)}>
              <RotateCcw size={17} />
            </IconBtn>
            <IconBtn label="Rotate right (R)" onClick={() => rotateBy(1)}>
              <RotateCw size={17} />
            </IconBtn>
            <IconBtn label="Loupe — 3× lens (L)" active={loupe} disabled={unsafe} onClick={() => setLoupe((v) => !v)}>
              <ScanSearch size={18} />
            </IconBtn>
            <IconBtn label="Invert colours (I)" active={invert} onClick={() => setInvert((v) => !v)}>
              <Contrast size={17} />
            </IconBtn>
            <div className="mx-1 h-5 w-px shrink-0 bg-white/20" />
            <IconBtn label={fullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'} onClick={toggleFullscreen}>
              {fullscreen ? <Shrink size={17} /> : <Expand size={17} />}
            </IconBtn>
            <IconBtn label="Download image" onClick={download} disabled={unsafe}>
              <Download size={17} />
            </IconBtn>
            <IconBtn label="Keyboard shortcuts (?)" active={help} onClick={() => setHelp((v) => !v)}>
              <Keyboard size={18} />
            </IconBtn>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  )
}
