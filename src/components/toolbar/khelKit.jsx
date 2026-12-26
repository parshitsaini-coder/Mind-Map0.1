import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, useMotionValue } from 'framer-motion'

export function HideSeek({ Face, costume, slot, onEnd }) {
  const zero = useMotionValue(0)
  const [spot, setSpot] = useState(null)
  const cb = useRef(onEnd); cb.current = onEnd
  useEffect(() => {
    const start = Date.now()
    const move = () => {
      const all = [...(slot.current?.parentElement.querySelectorAll('button[data-tip]') || [])]
        .map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.left >= 0 && r.right <= window.innerWidth)
      if (!all.length) return cb.current(null)
      const r = all[Math.floor(Math.random() * all.length)]
      setSpot({ x: r.left + r.width / 2, y: r.bottom - 3, start, key: Date.now() })
    }
    move()
    const again = setInterval(move, 8000), stop = setTimeout(() => cb.current(null), 40000)
    return () => { clearInterval(again); clearTimeout(stop) }
  }, [])
  if (!spot) return null
  // only the part below the icon shows, so it looks like it is hiding behind it
  return createPortal(
    <button key={spot.key} type="button" aria-label="Mil gaya!" className="fixed z-[9996] h-4 w-6 overflow-hidden" style={{ left: spot.x - 12, top: spot.y }}
      onClick={() => cb.current(Math.round((Date.now() - spot.start) / 1000))}>
      <motion.span className="absolute left-0.5 top-0 block h-5 w-5" initial={{ y: -20, rotate: 180 }} animate={{ y: [-20, -7, -7, -12, -7], rotate: 180 }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 0.6 }}>
        <Face mood="wink" lx={zero} ly={zero} costume={costume} />
      </motion.span>
    </button>,
    document.body,
  )
}

// first side to 3 goals wins
export function Football({ Face, costume, slot, onGoal, onEnd }) {
  const zero = useMotionValue(0)
  const [width] = useState(() => slot.current?.clientWidth || 0)
  const [g, setG] = useState({ x: 0.5, up: 0, a: 0, b: 0, goal: null, n: 0 })
  const cb = useRef({}); cb.current = { onGoal, onEnd }
  useEffect(() => {
    if (width < 120) return cb.current.onEnd(null)
    let s = { x: 0.5, up: 0, a: 0, b: 0, goal: null, n: 0 }, side = 1, passes = 2 + Math.floor(Math.random() * 3), over
    const id = setInterval(() => {
      side = 1 - side
      if (passes-- > 0) s = { ...s, x: side ? 0.78 : 0.22, up: Math.random() * 8, goal: null, n: s.n + 1 }
      else {
        const who = side ? 'a' : 'b'
        s = { ...s, x: side ? 0.97 : 0.03, up: 2, goal: who, [who]: s[who] + 1, n: s.n + 1 }
        passes = 2 + Math.floor(Math.random() * 4)
        cb.current.onGoal(who)
        if (s[who] === 3) { clearInterval(id); over = setTimeout(() => cb.current.onEnd(who), 1800) }
      }
      setG(s)
    }, 850)
    return () => { clearInterval(id); clearTimeout(over) }
  }, [])
  if (width < 120) return null
  const at = (p) => p * width - 10
  const player = (p, who) => (
    <motion.span className="absolute left-0 top-1.5 block h-5 w-5" animate={{ x: at(p), y: g.goal === who ? [0, -8, 0, -6, 0] : 0, rotate: g.goal === who ? [0, 360] : 0 }} transition={{ duration: 0.6 }}>
      <Face mood={g.goal ? (g.goal === who ? 'party' : 'sad') : 'happy'} lx={zero} ly={zero} costume={who === 'a' ? costume : 'cap'} />
    </motion.span>
  )
  return (
    <div className="pointer-events-none absolute inset-0 text-sm">
      <span className="absolute left-0 top-1.5">🥅</span><span className="absolute right-0 top-1.5 -scale-x-100">🥅</span>
      {player(Math.min(0.42, Math.max(0.14, g.x - 0.08)), 'a')}
      {player(Math.max(0.58, Math.min(0.86, g.x + 0.08)), 'b')}
      <motion.span className="absolute left-0 top-2.5" animate={{ x: at(g.x), y: [0, -g.up, 4], rotate: g.n * 360 }} transition={{ duration: 0.75, ease: 'easeInOut' }}>⚽</motion.span>
      <span className="absolute left-1/2 top-0 -translate-x-1/2 text-[10px] font-bold tabular-nums">{g.goal ? 'GOAL! ' : ''}{g.a} - {g.b}</span>
    </div>
  )
}
