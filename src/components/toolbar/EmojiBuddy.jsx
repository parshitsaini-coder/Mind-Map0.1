import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform, useAnimationControls, useAnimationFrame, useReducedMotion } from 'framer-motion'

const INK = '#4a2c0a'
const TAPS = ['happy', 'wink', 'love', 'laugh', 'wow', 'cool']
const FX = { happy: '✨', wink: '⭐', love: '❤️', laugh: '💧', wow: '❗', cool: '🔥', angry: '💢', sleepy: '💤' }
const S = { fill: 'none', stroke: INK, strokeWidth: 6, strokeLinecap: 'round' }

const arc = (x, up) => <path d={`M${x - 8} 44 q8 ${up ? -12 : 10} 16 0`} {...S} />
const dot = (x, r = 7) => <g><ellipse cx={x} cy="43" rx={r} ry={r + 2} fill={INK} /><circle cx={x + 2} cy="39" r="2.5" fill="#fff" /></g>
const heart = (x) => <path transform={`translate(${x} 43)`} d="M0 9C-18-3-7-15 0-6 7-15 18-3 0 9Z" fill="#e8274b" />
const spiral = (x) => <motion.path animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.7, ease: 'linear' }} style={{ originX: '50%', originY: '50%' }} d={`M${x} 43 a3 3 0 0 1 6 0 a6 6 0 0 1-12 0 a9 9 0 0 1 18 0`} {...S} strokeWidth="3.5" />

const EYES = {
  idle: [dot(35), dot(65)],
  happy: [arc(35, true), arc(65, true)],
  wink: [dot(35), arc(65, true)],
  love: [heart(35), heart(65)],
  laugh: [arc(35, true), arc(65, true)],
  wow: [dot(35, 9), dot(65, 9)],
  cool: [<path d="M18 37h64M22 37q1 17 13 17t13-17ZM52 37q1 17 13 17t13-17Z" fill={INK} stroke={INK} strokeWidth="4" />],
  angry: [<path d="M25 33l18 8M75 33l-18 8" {...S} />, dot(36, 5), dot(64, 5)],
  sleepy: [arc(35), arc(65)],
  dizzy: [spiral(35), spiral(65)],
}
const MOUTH = {
  idle: <path d="M34 64q16 14 32 0" {...S} />,
  happy: <path d="M30 60q20 30 40 0Z" fill={INK} />,
  wink: <g><path d="M34 62q16 16 32 0" {...S} /><path d="M50 70q2 16 13 9l-2-12Z" fill="#ff6b81" /></g>,
  love: <path d="M32 62q18 24 36 0Z" fill={INK} />,
  laugh: <g><path d="M27 58q23 42 46 0Z" fill={INK} /><path d="M39 74q11-9 22 0-11 10-22 0" fill="#ff6b81" /></g>,
  wow: <ellipse cx="50" cy="70" rx="9" ry="12" fill={INK} />,
  cool: <path d="M36 67q18 10 30-4" {...S} />,
  angry: <path d="M35 73q15-14 30 0" {...S} />,
  sleepy: <ellipse cx="50" cy="69" rx="5" ry="6" fill={INK} />,
  dizzy: <path d="M30 70q7-9 13 0t13 0 13 0" {...S} />,
}

function Face({ mood, lx, ly, blink }) {
  const x = useTransform(lx, [-1, 1], [-7, 7])
  const y = useTransform(ly, [-1, 1], [-5, 5])
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible">
      <defs>
        <radialGradient id="eb-body" cx="35%" cy="28%" r="75%">
          <stop offset="0" stopColor="#fff6a8" /><stop offset=".45" stopColor="#ffd93b" />
          <stop offset=".85" stopColor="#f7a81b" /><stop offset="1" stopColor="#c97808" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill="url(#eb-body)" />
      <ellipse cx="34" cy="20" rx="17" ry="9" fill="#fff" opacity=".55" transform="rotate(-28 34 20)" />
      <motion.g style={{ x, y }}>
        <g fill="#ff5a5a" opacity={mood === 'angry' || mood === 'love' ? 0.55 : 0.28}><ellipse cx="20" cy="60" rx="9" ry="5" /><ellipse cx="80" cy="60" rx="9" ry="5" /></g>
        <g style={{ transform: blink ? 'scaleY(.1)' : 'none', transformOrigin: '50px 43px', transition: 'transform 90ms' }}>
          {EYES[mood].map((e, i) => <g key={i}>{e}</g>)}
        </g>
        {MOUTH[mood]}
      </motion.g>
    </svg>
  )
}

// stars on a tilted 3D orbit: smaller and behind the head at the back
function Stars({ size }) {
  const refs = useRef([])
  useAnimationFrame((t) => refs.current.forEach((el, i) => {
    if (!el) return
    const a = t / 190 + (i * Math.PI * 2) / 5
    const z = Math.sin(a)
    el.style.transform = `translate(-50%,-50%) translate(${Math.cos(a) * size * 0.62}px, ${z * size * 0.16}px) scale(${0.8 + z * 0.3}) rotate(${t / 4}deg)`
    el.style.zIndex = z > 0 ? 2 : -1
  }))
  return Array.from({ length: 5 }, (_, i) => (
    <span key={i} ref={(el) => (refs.current[i] = el)} className="pointer-events-none absolute left-1/2 top-0" style={{ fontSize: size * 0.24, color: '#ffc21a', textShadow: '0 1px 2px #7a4b00' }}>★</span>
  ))
}

export default function EmojiBuddy() {
  const reduce = useReducedMotion()
  const slot = useRef(null)
  const g = useRef(null)
  const timers = useRef({})
  const taps = useRef({ n: 0, at: 0, i: 0 })
  const [mood, setMood] = useState('idle')
  const [blink, setBlink] = useState(false)
  const [pop, setPop] = useState(null) // origin while lifted out of the toolbar
  const [held, setHeld] = useState(false)
  const [bits, setBits] = useState([])
  const squash = useAnimationControls()
  const lx = useSpring(useMotionValue(0), { stiffness: 220, damping: 20 })
  const ly = useSpring(useMotionValue(0), { stiffness: 220, damping: 20 })
  const dx = useMotionValue(0)
  const x = useSpring(dx, { stiffness: 380, damping: 22 })
  const tilt = useTransform(() => Math.max(-35, Math.min(35, (dx.get() - x.get()) * 0.9)))

  const later = (key, fn, ms) => { clearTimeout(timers.current[key]); timers.current[key] = setTimeout(fn, ms) }
  const nap = () => later('nap', () => { setMood('sleepy'); burst('sleepy') }, 15000)
  const feel = (m, ms = 1600) => { setMood(m); later('mood', () => setMood('idle'), ms); nap() }
  const burst = (m) => {
    if (reduce) return
    const id = Date.now()
    setBits(Array.from({ length: m === 'sleepy' ? 2 : 6 }, (_, i) => ({ id: id + i, i, c: FX[m] })))
    later('bits', () => setBits([]), 1000)
  }

  useEffect(() => {
    const look = (e) => {
      const r = slot.current?.getBoundingClientRect()
      if (!r || reduce) return
      lx.set(Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 220)))
      ly.set(Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / 180)))
    }
    window.addEventListener('pointermove', look, { passive: true })
    const b = setInterval(() => { setBlink(true); setTimeout(() => setBlink(false), 130) }, 3400)
    nap()
    const t = timers.current
    return () => { window.removeEventListener('pointermove', look); clearInterval(b); Object.values(t).forEach(clearTimeout); g.current?.off?.() }
  }, [reduce])

  const tap = () => {
    const now = Date.now(), t = taps.current
    t.n = now - t.at < 500 ? t.n + 1 : 1
    t.at = now
    const m = t.n >= 5 ? 'angry' : TAPS[t.i++ % TAPS.length]
    feel(m); burst(m)
    if (!reduce) squash.start({ scaleX: [1, 1.3, 0.85, 1.08, 1], scaleY: [1, 0.7, 1.2, 0.94, 1], y: [0, 3, -5, 1, 0] }, { duration: 0.55 })
  }

  const down = (e) => {
    if (e.button !== 0 || g.current?.off) return
    e.preventDefault()
    const r = slot.current.getBoundingClientRect()
    const s = { sx: e.clientX, last: e.clientX, dir: 0, turns: 0, lifted: false, dizzy: false }
    g.current = s
    clearTimeout(timers.current.mood); clearTimeout(timers.current.pop)
    const lift = () => { if (s.lifted) return; s.lifted = true; setPop({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); setHeld(true); setMood('wow') }
    later('hold', lift, 220)
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return
      if (Math.abs(ev.clientX - s.sx) > 6) lift()
      if (!s.lifted) return
      dx.set(Math.max(-160, Math.min(160, ev.clientX - s.sx)))
      const step = ev.clientX - s.last
      if (Math.abs(step) < 4) return
      const dir = Math.sign(step)
      if (s.dir && dir !== s.dir && ++s.turns >= 2 && !s.dizzy) { s.dizzy = true; setMood('dizzy'); navigator.vibrate?.(30) }
      s.dir = dir; s.last = ev.clientX
    }
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return
      s.off(); clearTimeout(timers.current.hold)
      if (!s.lifted) return ev.type === 'pointerup' && tap()
      setHeld(false); dx.set(0)
      feel(s.dizzy ? 'dizzy' : 'happy', s.dizzy ? 2600 : 1200)
      later('pop', () => setPop(null), s.dizzy ? 2600 : 450)
    }
    s.off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); s.off = null }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  return (
    <div ref={slot} className="relative flex h-full min-w-10 flex-1 items-center justify-center">
      <motion.button
        type="button" aria-label="Emoji buddy — tap to react, hold and shake to make it dizzy"
        onPointerDown={down} onClick={(e) => e.detail === 0 && tap()} onContextMenu={(e) => e.preventDefault()}
        onPointerEnter={(e) => e.pointerType === 'mouse' && mood === 'idle' && feel('happy', 900)}
        animate={squash} whileHover={reduce ? undefined : { scale: 1.12 }}
        className="relative h-7 w-7 cursor-grab touch-none select-none rounded-full"
        style={{ opacity: pop ? 0 : 1, filter: 'drop-shadow(0 2px 2px rgba(120,70,0,.4))' }}
      >
        <Face mood={mood} lx={lx} ly={ly} blink={blink} />
      </motion.button>

      {bits.map((b) => (
        <motion.span key={b.id} className="pointer-events-none absolute z-50 text-xs"
          initial={{ opacity: 1, x: 0, y: 0, scale: 0.6 }}
          animate={{ opacity: 0, x: (b.i - 2.5) * 13, y: 16 + (b.i % 3) * 9, scale: 1.2, rotate: (b.i - 2.5) * 20 }}
          transition={{ duration: 0.9, ease: [0.23, 1, 0.32, 1] }}>{b.c}</motion.span>
      ))}

      {createPortal(
        <AnimatePresence>
          {pop && (
            <motion.div className="pointer-events-none fixed z-[9999] h-16 w-16" style={{ left: pop.x - 32, top: pop.y - 32 }}
              initial={{ scale: 0.45, y: 0, opacity: 1 }} animate={{ scale: held ? 1.15 : 1, y: 56, opacity: 1 }}
              exit={{ scale: 0.45, y: 0, opacity: 0 }} transition={{ type: 'spring', duration: 0.45, bounce: 0.3 }}>
              <motion.div className="relative h-full w-full" style={{ x, rotate: reduce ? 0 : tilt }}>
                <div className="relative z-[1] h-full w-full" style={{ filter: 'drop-shadow(0 12px 10px rgba(90,50,0,.35))' }}>
                  <Face mood={mood} lx={lx} ly={ly} blink={blink} />
                </div>
                {mood === 'dizzy' && !reduce && <Stars size={64} />}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}
