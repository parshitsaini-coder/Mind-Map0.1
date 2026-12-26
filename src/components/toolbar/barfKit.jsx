import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'

const EASE = [0.23, 1, 0.32, 1]

// snow piles up while it is snowing; shaking the emoji until dizzy knocks it off
export function useSnowHeap(snowing, mood) {
  const [level, setLevel] = useState(0)
  const [fall, setFall] = useState(0)
  useEffect(() => {
    if (!snowing) return setLevel(0)
    const id = setInterval(() => !document.hidden && setLevel((l) => Math.min(1, l + 0.1)), 3000)
    return () => clearInterval(id)
  }, [snowing])
  useEffect(() => {
    if (mood !== 'dizzy' || !level) return
    setLevel(0); setFall((n) => n + 1)
  }, [mood])
  return { level, fall }
}

export function Heap({ level, fall }) {
  return (
    <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 z-[2] h-full w-full overflow-visible">
      {level > 0 && (
        <motion.path d="M10 24Q14 6 30 8Q38-18 55-6Q74-16 78 6Q94 8 90 24Q70 14 50 16Q30 14 10 24Z" fill="#fff" stroke="#b9dcf5" strokeWidth="2"
          style={{ originY: 1 }} initial={{ scaleY: 0.1 }} animate={{ scaleY: 0.2 + level * 0.8 }} transition={{ duration: 0.6, ease: EASE }} />
      )}
      {fall > 0 && [12, 28, 44, 58, 72, 88].map((x, i) => (
        <motion.circle key={`${fall}-${x}`} cx={x} r={4 + (i % 3) * 2} fill="#eaf6ff" initial={{ cy: 10, opacity: 1 }}
          animate={{ cy: 130, x: (i - 2.5) * 18, opacity: 0 }} transition={{ duration: 0.8, delay: i * 0.03 }} />
      ))}
    </svg>
  )
}

// six throws, alternating; the balls loop downwards because the toolbar is at the top of the screen
export function SnowFight({ slot, onHit, done }) {
  const [ends, setEnds] = useState(null)
  const [n, setN] = useState(0)
  const cb = useRef({}); cb.current = { onHit, done }
  useEffect(() => {
    let id
    const start = setTimeout(() => {
      const mid = (q) => { const r = slot.current?.querySelector(q)?.getBoundingClientRect(); return r && { x: r.left + r.width / 2 - 6, y: r.top + r.height / 2 - 6 } }
      const a = mid('[aria-label^="Emoji buddy"]'), b = mid('[aria-label="Emoji dost"]')
      if (!a || !b) return cb.current.done()
      setEnds([a, b])
      let i = 0
      id = setInterval(() => {
        cb.current.onHit(i % 2 === 0 ? 'dost' : 'buddy')
        if (++i === 6) { clearInterval(id); cb.current.done() } else setN(i)
      }, 800)
    }, 800)
    return () => { clearTimeout(start); clearInterval(id) }
  }, [])
  if (!ends) return null
  const from = ends[n % 2], to = ends[(n + 1) % 2]
  return (
    <motion.div key={n} className="pointer-events-none fixed left-0 top-0 z-[9996] h-3 w-3" initial={{ x: from.x, y: from.y }} animate={{ x: to.x, y: [from.y, from.y + 70, to.y] }}
      transition={{ duration: 0.78, x: { duration: 0.78, ease: 'linear' }, y: { duration: 0.78, times: [0, 0.5, 1], ease: ['easeOut', 'easeIn'] } }}>
      <div className="h-full w-full rounded-full border border-sky-300 bg-white shadow" />
    </motion.div>
  )
}

const PARTS = [
  <circle cx="20" cy="46" r="13" fill="#fff" stroke="#9cc7e8" />,
  <g><circle cx="20" cy="28" r="9" fill="#fff" stroke="#9cc7e8" /><path d="M11 27L1 20M29 27l10-7" stroke="#7a4a20" strokeWidth="2" /></g>,
  <g><circle cx="20" cy="14" r="7" fill="#fff" stroke="#9cc7e8" /><path d="M17 12h.1M23 12h.1" stroke="#222" strokeWidth="2.5" strokeLinecap="round" /><path d="M20 14l8 2-8 2Z" fill="#f4801f" /></g>,
  <g><path d="M11 8h18M14 8V0h12v8Z" fill="#222" stroke="#222" strokeWidth="2" /><path d="M13 20h14" stroke="#e8455f" strokeWidth="3" /></g>,
]

export function Snowman({ onBuilt, done }) {
  const cb = useRef({}); cb.current = { onBuilt, done }
  useEffect(() => {
    const a = setTimeout(() => cb.current.onBuilt(), 3600), b = setTimeout(() => cb.current.done(), 20000)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [])
  return (
    <motion.svg viewBox="0 0 40 60" className="pointer-events-none ml-1 h-7 w-5 shrink-0 overflow-visible" style={{ originY: 1 }}
      animate={{ opacity: [1, 1, 0], scaleY: [1, 1, 0.5] }} transition={{ duration: 20, times: [0, 0.9, 1] }}>
      {PARTS.map((p, i) => (
        <motion.g key={i} initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.9, type: 'spring', duration: 0.5, bounce: 0.3 }}>{p}</motion.g>
      ))}
    </motion.svg>
  )
}
