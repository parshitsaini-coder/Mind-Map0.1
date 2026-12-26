import { useEffect, useRef, useState } from 'react'
import { motion, useMotionValue } from 'framer-motion'
import { beep } from './buddyKit'

const R = 44
const best0 = () => { try { return Number(localStorage.getItem('emoji-juggle-best')) || 0 } catch { return 0 } }

export default function JuggleGame({ Face, costume, sound, close }) {
  const x = useMotionValue(window.innerWidth / 2 - R), y = useMotionValue(window.innerHeight / 3), rotate = useMotionValue(0)
  const lx = useMotionValue(0), ly = useMotionValue(0)
  const v = useRef({ x: 0, y: 0 })
  const count = useRef(0)
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(best0)
  const [state, setState] = useState('ready') // ready | play | over

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [close])

  useEffect(() => {
    if (state !== 'play') return
    let raf, last = performance.now()
    const step = (now) => {
      const k = Math.min(32, now - last); last = now
      v.current.y += (0.0016 + Math.min(count.current, 30) * 0.00004) * k
      let nx = x.get() + v.current.x * k
      const ny = y.get() + v.current.y * k, right = window.innerWidth - R * 2
      if ((nx < 0 && v.current.x < 0) || (nx > right && v.current.x > 0)) { v.current.x *= -0.9; nx = Math.max(0, Math.min(right, nx)) }
      if (ny < 0 && v.current.y < 0) v.current.y *= -0.5
      x.set(nx); y.set(ny); rotate.set(rotate.get() + v.current.x * k * 0.6)
      lx.set(Math.sign(v.current.x)); ly.set(Math.sign(v.current.y))
      if (ny > window.innerHeight - R * 2) { y.set(window.innerHeight - R * 2); rotate.set(0); if (sound) beep('sad'); setState('over'); return }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [state])

  const hit = (e) => {
    e.preventDefault()
    if (state === 'over') return
    const b = e.currentTarget.getBoundingClientRect()
    v.current = { x: ((b.left + b.width / 2 - e.clientX) / R) * 0.45 + (Math.random() - 0.5) * 0.15, y: -1.05 }
    const n = ++count.current
    setScore(n); setState('play')
    if (n > best) { setBest(n); try { localStorage.setItem('emoji-juggle-best', n) } catch { /* storage blocked */ } }
    if (sound) beep(n % 10 === 0 ? 'win' : 'pop')
    navigator.vibrate?.(10)
  }

  const restart = () => { count.current = 0; setScore(0); v.current = { x: 0, y: 0 }; x.set(window.innerWidth / 2 - R); y.set(window.innerHeight / 3); setState('ready') }
  const mood = state === 'over' ? 'sad' : state === 'ready' ? 'wink' : score >= 20 ? 'cool' : score >= 10 ? 'party' : v.current.x > 0.25 ? 'wow' : 'happy'
  const btn = 'rounded-full bg-white px-4 py-2 text-sm font-bold text-neutral-800 shadow-lg'

  return (
    <motion.div className="fixed inset-0 z-[10000] touch-none select-none overflow-hidden bg-black/60 text-white" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="pointer-events-none absolute inset-x-0 top-16 text-center">
        <motion.div key={score} className="text-6xl font-black tabular-nums" initial={{ scale: 1.25 }} animate={{ scale: 1 }}>{score}</motion.div>
        <div className="text-sm opacity-80">Best: {best}</div>
        {state === 'ready' && <div className="mt-3 text-sm">Emoji par tap karo, neeche girne mat do!</div>}
      </div>
      <button className={`${btn} absolute right-3 top-3`} onClick={close}>✕ Close</button>
      <motion.div className="absolute left-0 top-0 cursor-pointer" style={{ x, y, width: R * 2, height: R * 2 }} onPointerDown={hit}>
        <motion.div className="h-full w-full" style={{ rotate }}><Face mood={mood} lx={lx} ly={ly} costume={costume} /></motion.div>
      </motion.div>
      {state === 'over' && (
        <div className="absolute inset-x-0 top-1/2 text-center">
          <div className="mb-3 text-xl font-bold">{score >= best && score ? 'Naya record! 🏆' : 'Gir gaya! 😅'}</div>
          <button className={btn} onClick={restart}>🔁 Phir se khelo</button>
        </div>
      )}
    </motion.div>
  )
}
