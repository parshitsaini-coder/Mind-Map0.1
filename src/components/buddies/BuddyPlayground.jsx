import { useCallback, useEffect, useRef, useState } from 'react'
import { Hand, Trash2, X } from 'lucide-react'
import BuddyFace, { KINDS } from './BuddyFace'
import { R, createBuddy, hop, release, slap, step } from '../../lib/buddyPhysics'
import { useBuddyStore } from '../../store/buddyStore'
import './buddies.css'

const MAX = 12
const TOP = 90 // keep clear of the toolbar and tabs
const HOLD_MS = 180
const STAR = 'M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8z'
const bounds = () => ({ left: R, right: window.innerWidth - R, top: TOP + R, bottom: window.innerHeight - R - 62 })

function Playground({ onClose }) {
  const [list, setList] = useState([])
  const bodies = useRef(new Map()) // id -> physics state
  const els = useRef(new Map()) // id -> DOM parts
  const pointer = useRef({ x: -1, y: -1 })
  const drag = useRef(null)
  const nextId = useRef(1)
  const timers = useRef(new Set())

  const later = useCallback((fn, ms) => {
    const t = setTimeout(() => {
      timers.current.delete(t)
      fn()
    }, ms)
    timers.current.add(t)
  }, [])

  const patch = useCallback((id, change) => setList((l) => l.map((b) => (b.id === id ? { ...b, ...change } : b))), [])
  const react = useCallback(
    (id, mood, ms = 700) => {
      patch(id, { mood })
      later(() => patch(id, { mood: 'idle' }), ms)
    },
    [patch, later]
  )

  const spawn = useCallback((kind) => {
    if (bodies.current.size >= MAX) return
    const id = nextId.current++
    const w = window.innerWidth
    const b = createBuddy(w * (0.2 + Math.random() * 0.6), TOP + R + 10, (Math.random() - 0.5) * 300)
    bodies.current.set(id, b)
    setList((l) => [...l, { id, kind, mood: 'idle', burst: 0 }])
  }, [])

  const bonk = useCallback(
    (id) => {
      const b = bodies.current.get(id)
      if (!b) return
      slap(b)
      setList((l) => l.map((x) => (x.id === id ? { ...x, burst: x.burst + 1 } : x)))
      navigator.vibrate?.(40)
    },
    []
  )

  const clear = () => {
    bodies.current.clear()
    setList([])
  }

  useEffect(() => {
    // three to start with, dropping in one after another
    ;['happy', 'cool', 'love'].forEach((kind, i) => later(() => spawn(kind), i * 120))
    const pending = timers.current
    const all = bodies.current
    return () => {
      pending.forEach(clearTimeout)
      pending.clear()
      all.clear()
      nextId.current = 1
    }
  }, [spawn, later])

  // One loop moves everything by writing transforms directly: no React renders per frame.
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame
    let last = performance.now()
    let clock = 0
    const loop = (now) => {
      const dt = Math.min(0.032, (now - last) / 1000)
      last = now
      clock += dt
      const box = bounds()
      const all = [...bodies.current.values()]
      step(all, dt / 2, box, !calm.matches)
      step(all, dt / 2, box, !calm.matches)
      for (const [id, b] of bodies.current) {
        const el = els.current.get(id)
        if (!el?.root) continue
        const height = Math.max(0, box.bottom - b.y)
        const lx = Math.max(-1, Math.min(1, (pointer.current.x - b.x) / 260))
        const ly = Math.max(-1, Math.min(1, (pointer.current.y - b.y) / 260))
        const seen = pointer.current.x < 0 ? 0 : 1
        el.root.style.transform = `translate3d(${b.x}px, ${b.y - b.lift * 8}px, 0)`
        el.body.style.transform =
          `perspective(320px) rotateY(${lx * 22 * seen}deg) rotateX(${-ly * 16 * seen}deg) rotate(${b.tilt}deg) ` +
          `scale(${(1 + b.squash) * (1 + b.lift * 0.16)}, ${(1 - b.squash) * (1 + b.lift * 0.16)})`
        el.body.style.setProperty('--lx', `${(lx * 4 * seen).toFixed(1)}px`)
        el.body.style.setProperty('--ly', `${(ly * 3 * seen).toFixed(1)}px`)
        const shade = Math.max(0.25, 1 - height / 500)
        el.shadow.style.transform = `translate3d(${b.x}px, ${box.bottom + R - 7}px, 0) scale(${shade})`
        el.shadow.style.opacity = shade
        // stars orbit the head on a flat ellipse: smaller and behind at the back
        el.stars.forEach((star, i) => {
          if (!star) return
          const a = (calm.matches ? 0 : clock * 6) + (i * Math.PI * 2) / 3
          const depth = Math.sin(a)
          star.style.opacity = Math.min(1, b.dizzy * 3)
          star.style.zIndex = depth > 0 ? 2 : 0
          star.style.transform = `translate(${Math.cos(a) * 38}px, ${depth * 11 - 2}px) scale(${0.85 + depth * 0.3}) rotate(${clock * 200}deg)`
        })
        const dizzy = b.dizzy > 0
        if (dizzy !== el.dizzy) {
          el.dizzy = dizzy
          patch(id, { dizzy })
        }
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    const look = (e) => (pointer.current = { x: e.clientX, y: e.clientY })
    const esc = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('pointermove', look)
    window.addEventListener('pointerdown', look)
    window.addEventListener('keydown', esc)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', look)
      window.removeEventListener('pointerdown', look)
      window.removeEventListener('keydown', esc)
    }
  }, [onClose, patch])

  const lift = (d) => {
    d.lifted = true
    const b = bodies.current.get(d.id)
    if (!b) return
    b.held = true
    b.vx = b.vy = 0
    patch(d.id, { held: true, mood: 'surprised' })
    navigator.vibrate?.(12)
  }

  const onDown = (e, id) => {
    const b = bodies.current.get(id)
    if (!b || e.button !== 0 || drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const d = { id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, dx: b.x - e.clientX, dy: b.y - e.clientY, lifted: false, trail: [] }
    d.timer = setTimeout(() => lift(d), HOLD_MS)
    drag.current = d
  }

  const onMove = (e) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    if (!d.lifted && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
      clearTimeout(d.timer)
      lift(d)
    }
    const b = bodies.current.get(d.id)
    if (!d.lifted || !b) return
    const box = bounds()
    const x = Math.max(box.left, Math.min(box.right, e.clientX + d.dx))
    b.vx = (x - b.x) * 60 // only used to lean the buddy while carried
    b.x = x
    b.y = Math.max(box.top, Math.min(box.bottom, e.clientY + d.dy))
    d.trail = [...d.trail.filter((p) => e.timeStamp - p.t < 90), { x: e.clientX, y: e.clientY, t: e.timeStamp }]
  }

  const onUp = (e) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    drag.current = null
    clearTimeout(d.timer)
    const b = bodies.current.get(d.id)
    if (!b) return
    if (d.lifted) {
      // throw with the speed of the last few moves
      const a = d.trail[0]
      const secs = a ? Math.max(0.016, (e.timeStamp - a.t) / 1000) : 1
      release(b, a ? (e.clientX - a.x) / secs : 0, a ? (e.clientY - a.y) / secs : 0)
      patch(d.id, { held: false })
      react(d.id, 'joy', 500)
    } else if (e.type === 'pointerup') {
      hop(b, 600)
      react(d.id, 'joy')
    }
  }

  const part = (id, name) => (node) => {
    const el = els.current.get(id) || { stars: [] }
    if (typeof name === 'number') el.stars[name] = node
    else el[name] = node
    els.current.set(id, el)
  }

  return (
    <div className="buddy-layer">
      {list.map((b) => (
        <div key={b.id}>
          <span className="buddy-shadow" ref={part(b.id, 'shadow')} />
          <button
            className="buddy"
            data-held={!!b.held}
            aria-label={`${KINDS[b.kind].name} buddy. Enter to make it jump, Delete to bonk it.`}
            ref={part(b.id, 'root')}
            onPointerDown={(e) => onDown(e, b.id)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onContextMenu={(e) => {
              e.preventDefault()
              if (!drag.current) bonk(b.id)
            }}
            onDoubleClick={() => bonk(b.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                hop(bodies.current.get(b.id))
                react(b.id, 'joy')
              } else if (e.key === 'Delete' || e.key === 'Backspace') {
                e.stopPropagation()
                e.nativeEvent.stopImmediatePropagation()
                bonk(b.id)
              }
            }}
          >
            <span className="buddy-body" ref={part(b.id, 'body')}>
              <span className="buddy-pop">
                <BuddyFace kind={b.kind} mood={b.dizzy ? 'dizzy' : b.mood} />
              </span>
            </span>
            {[0, 1, 2].map((i) => (
              <svg key={i} className="buddy-star" viewBox="0 0 24 24" ref={part(b.id, i)} aria-hidden="true">
                <path d={STAR} fill="currentColor" />
              </svg>
            ))}
            {b.burst > 0 &&
              [[-48, -30], [46, -38], [-40, 26], [50, 18], [0, -54]].map(([dx, dy], i) => (
                <span key={`${b.burst}-${i}`} className="buddy-spark" style={{ '--dx': `${dx}px`, '--dy': `${dy}px` }}>
                  {i % 2 ? '💥' : '✨'}
                </span>
              ))}
          </button>
        </div>
      ))}

      <div className="buddy-tray" role="toolbar" aria-label="Emoji buddies">
        {Object.entries(KINDS).map(([kind, k]) => (
          <button key={kind} onClick={() => spawn(kind)} disabled={list.length >= MAX} aria-label={`Add ${k.name} buddy`} title={`Add ${k.name}`}>
            <span style={{ width: 28, height: 28 }}>
              <BuddyFace kind={kind} />
            </span>
          </button>
        ))}
        <button onClick={() => list.forEach((b) => bonk(b.id))} aria-label="Bonk everyone" title="Bonk everyone" style={{ padding: '0 8px' }}>
          <Hand size={15} />
        </button>
        <button onClick={clear} aria-label="Remove all buddies" title="Remove all">
          <Trash2 size={15} />
        </button>
        <button onClick={onClose} aria-label="Close buddies" title="Close (Esc)">
          <X size={16} />
        </button>
      </div>
    </div>
  )
}

export default function BuddyPlayground() {
  const open = useBuddyStore((s) => s.open)
  const toggle = useBuddyStore((s) => s.toggle)
  return open ? <Playground onClose={toggle} /> : null
}
