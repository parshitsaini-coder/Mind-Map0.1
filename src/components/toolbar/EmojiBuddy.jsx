import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform, useAnimationControls, useAnimationFrame, useReducedMotion, animate } from 'framer-motion'
import { load, save, beep, COSTUMES, useBuddyEvents, useFocusTimer, Hands, Menu } from './buddyKit'
import JuggleGame from './JuggleGame'
import { Friend, Weather, useWeather, useSessionAlert } from './dostKit'
import { useSnowHeap, Heap, SnowFight, Snowman } from './barfKit'
import { HideSeek, Football } from './khelKit'
import { Fishing, reportText } from './naya'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'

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
  sad: [dot(35, 6), <g>{dot(65, 6)}<path d="M72 52q9 14 0 16t0-16" fill="#4db8ff" /></g>],
  money: [35, 65].map((n) => <text x={n} y="52" textAnchor="middle" fontSize="26" fontWeight="900" fill="#15803d">$</text>),
  party: [arc(35, true), arc(65, true)],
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
  sad: <path d="M36 72q14-13 28 0" {...S} />,
  money: <path d="M30 60q20 30 40 0Z" fill={INK} />,
  party: <path d="M27 58q23 42 46 0Z" fill={INK} />,
  dizzy: <path d="M30 70q7-9 13 0t13 0 13 0" {...S} />,
}

function Face({ mood, lx, ly, blink, costume }) {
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
        {COSTUMES[costume]}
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

  const dy = useMotionValue(0)
  const y = useSpring(dy, { stiffness: 380, damping: 22 })
  const bx = useMotionValue(0), by = useMotionValue(0)
  const px = useTransform(() => x.get() + bx.get()), py = useTransform(() => y.get() + by.get())
  const stretchX = useTransform(() => 1 + Math.min(0.5, Math.abs(dx.get() - x.get()) / 130) - Math.min(0.3, Math.abs(dy.get() - y.get()) / 200))
  const stretchY = useTransform(() => 1 + Math.min(0.5, Math.abs(dy.get() - y.get()) / 130) - Math.min(0.3, Math.abs(dx.get() - x.get()) / 200))
  const [cfg, setCfg] = useState(load)
  const set = (v) => setCfg((c) => { const n = { ...c, ...v }; save(n); return n })
  const [menu, setMenu] = useState(null)
  const [say, setSay] = useState(null)
  const [game, setGame] = useState(false)
  const raf = useRef(0)
  const tickle = useRef({ x: 0, dir: 0, n: 0, at: 0 })
  const sfx = (k) => cfg.sound && beep(k)
  const openMenu = () => { const b = me(); setMenu({ x: b.left + b.width / 2, y: b.top + b.height / 2 }) }
  const talk = (text, ms = 3500) => { if (!slot.current || !text || coveredRef.current) return; const b = me(); setSay({ text, x: b.left + b.width / 2, y: b.bottom }); later('say', () => setSay(null), ms) }
  const moodRef = useRef(mood); moodRef.current = mood
  // another full screen is on top of the toolbar: stay completely quiet
  const covered = useStrategyTesterStore((s) => s.isOpen)
  const coveredRef = useRef(false); coveredRef.current = covered
  useEffect(() => { if (covered) { setPlay(null); setSay(null); setMenu(null) } }, [covered])
  const quietRef = useRef(false); quietRef.current = cfg.quiet
  const group = useRef(null), hover = useRef(false)
  const roam = useAnimationControls()
  const me = () => (slot.current.querySelector('[aria-label^="Emoji buddy"]') || slot.current).getBoundingClientRect()
  const later = (key, fn, ms) => { clearTimeout(timers.current[key]); timers.current[key] = setTimeout(fn, ms) }
  const nap = () => later('nap', () => { clearTimeout(timers.current.mood); setMood('sleepy'); burst('sleepy'); later('wake', () => feel('happy'), 20000) }, 60000)
  const feel = (m, ms = 1600) => { clearTimeout(timers.current.wake); setMood(m); later('mood', () => setMood('idle'), ms); nap() }
  const burst = (m) => {
    if (reduce) return
    const id = Date.now()
    setBits(Array.from({ length: m === 'sleepy' ? 2 : 6 }, (_, i) => ({ id: id + i, i, c: FX[m] })))
    later('bits', () => setBits([]), 1000)
  }

  const react = (m, text, sound, important) => { if ((cfg.quiet && !important) || cfg.hidden || g.current?.off) return; feel(m, 2400); burst(m); talk(text); if (sound) sfx(sound) }
  useBuddyEvents(react)
  useSessionAlert((m, text, sound) => react(m, text, sound, true))
  const weather = useWeather(cfg.quiet ? 'off' : cfg.weather || 'off')
  const heap = useSnowHeap(weather === 'snow', mood)
  const [play, setPlay] = useState(null) // 'fight' | 'man'
  const turn = useRef(0)
  const auto = useRef(null)
  // one activity at a time, in turn, only when nothing else is going on
  auto.current = () => {
    if (coveredRef.current || play || pop || menu || game || cfg.quiet || cfg.hidden || reduce || document.hidden || moodRef.current === 'sleepy') return
    const list = ['fish', 'football', 'man', 'hide', 'fight', 'report']
    const kind = list[turn.current++ % list.length]
    if (kind === 'report') { const text = reportText(); if (text) { feel('cool', 2400); talk(text, 9000) } return }
    if (kind === 'football' && slot.current.clientWidth < 120) return
    setSay(null); setPlay(kind)
    talk({ man: 'Chalo snowman banate hain! ⛄', fight: 'Snowball fight! ❄️', hide: 'Mujhe dhoondo! 🙈', football: 'Match shuru! ⚽', fish: 'Fishing time! 🎣' }[kind])
  }
  useEffect(() => {
    const first = setTimeout(() => auto.current(), 30000), id = setInterval(() => auto.current(), 75000)
    return () => { clearTimeout(first); clearInterval(id) }
  }, [])
  const away = play === 'hide' || play === 'football'
  const endGame = (text) => { setPlay(null); feel('party', 2400); burst('party'); talk(text); sfx('win') }
  const timer = useFocusTimer(cfg.focus, () => { set({ focus: 0 }); react('party', 'Focus poora! Shabaash 🎉', 'win', true) })
  const rub = (e) => {
    const t = tickle.current, d = Math.sign(e.clientX - t.x), now = Date.now()
    t.x = e.clientX
    if (cfg.quiet || moodRef.current === 'sleepy' || g.current?.off || !d || d === t.dir) return
    t.n = now - t.at < 350 ? t.n + 1 : 1; t.dir = d; t.at = now
    if (t.n >= 5) { t.n = 0; feel('laugh'); burst('laugh'); talk('Hahaha, gudgudi! 🤣'); sfx('pop'); if (!reduce) squash.start({ rotate: [0, -18, 18, -14, 14, 0] }) }
  }
  const land = (wait) => later('pop', () => setPop(null), wait)
  const fly = (vx, vy, origin) => {
    let last = performance.now(); const start = last
    const step = (now) => {
      const k = Math.min(32, now - last); last = now
      vy += 0.0022 * k; vx *= 0.995
      let nx = bx.get() + vx * k, ny = by.get() + vy * k
      const ax = origin.x + x.get() + nx, ay = origin.y + 56 + y.get() + ny
      if ((ax < 36 && vx < 0) || (ax > innerWidth - 36 && vx > 0)) { vx *= -0.8; sfx('boing') }
      if ((ay < 36 && vy < 0) || (ay > innerHeight - 36 && vy > 0)) { vy *= -0.78; sfx('boing') }
      bx.set(nx); by.set(ny)
      if (now - start < 3000) raf.current = requestAnimationFrame(step)
      else { const o = { type: 'spring', duration: 0.6, bounce: 0.2 }; dx.set(0); dy.set(0); animate(bx, 0, o); animate(by, 0, o); feel('dizzy', 2200); land(2000) }
    }
    raf.current = requestAnimationFrame(step)
  }

  useEffect(() => {
    const look = (e) => {
      if (!slot.current || reduce || coveredRef.current) return
      if (moodRef.current === 'sleepy' || quietRef.current) { lx.set(0); ly.set(0); return }
      const r = me()
      lx.set(Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 220)))
      ly.set(Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / 180)))
    }
    window.addEventListener('pointermove', look, { passive: true })
    const b = setInterval(() => { setBlink(true); setTimeout(() => setBlink(false), 130) }, 3400)
    nap()
    const t = timers.current
    return () => { window.removeEventListener('pointermove', look); clearInterval(b); Object.values(t).forEach(clearTimeout); cancelAnimationFrame(raf.current); g.current?.off?.() }
  }, [reduce])

  const tap = () => {
    const now = Date.now(), t = taps.current
    t.n = now - t.at < 500 ? t.n + 1 : 1
    t.at = now
    const m = t.n >= 5 ? 'angry' : TAPS[t.i++ % TAPS.length]
    feel(m); burst(m); sfx('pop')
    if (t.n === 1 && Math.random() < 0.25) talk('Hello! 😄')
    if (!reduce) squash.start({ scaleX: [1, 1.3, 0.85, 1.08, 1], scaleY: [1, 0.7, 1.2, 0.94, 1], y: [0, 3, -5, 1, 0] }, { duration: 0.55 })
  }

  const down = (e) => {
    if (e.button !== 0 || g.current?.off) return
    e.preventDefault()
    cancelAnimationFrame(raf.current); bx.set(0); by.set(0); setSay(null)
    const r = e.currentTarget.getBoundingClientRect()
    const s = { sx: e.clientX, sy: e.clientY, vx: 0, vy: 0, px: e.clientX, py: e.clientY, t: performance.now(), last: e.clientX, dir: 0, turns: 0, lifted: false, dizzy: false }
    g.current = s
    clearTimeout(timers.current.mood); clearTimeout(timers.current.pop)
    const lift = () => { if (s.lifted) return; s.lifted = true; setPop({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); setHeld(true); setMood('wow') }
    later('hold', lift, 220)
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return
      if (Math.hypot(ev.clientX - s.sx, ev.clientY - s.sy) > 6) lift()
      if (!s.lifted) return
      dx.set(ev.clientX - s.sx); dy.set(ev.clientY - s.sy)
      const now = performance.now(), k = Math.max(8, now - s.t)
      s.vx = (ev.clientX - s.px) / k; s.vy = (ev.clientY - s.py) / k; s.px = ev.clientX; s.py = ev.clientY; s.t = now
      const step = ev.clientX - s.last
      if (Math.abs(step) < 4) return
      const dir = Math.sign(step)
      if (s.dir && dir !== s.dir && ++s.turns >= 2 && !s.dizzy) { s.dizzy = true; setMood('dizzy'); sfx('dizzy'); navigator.vibrate?.(30) }
      s.dir = dir; s.last = ev.clientX
    }
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return
      s.off(); clearTimeout(timers.current.hold)
      if (!s.lifted) return ev.type === 'pointerup' && tap()
      setHeld(false)
      if (!reduce && ev.type === 'pointerup' && performance.now() - s.t < 90 && Math.hypot(s.vx, s.vy) > 0.9) { setMood('wow'); return fly(s.vx, s.vy, { x: r.left + r.width / 2, y: r.top + r.height / 2 }) }
      dx.set(0); dy.set(0)
      feel(s.dizzy ? 'dizzy' : 'happy', s.dizzy ? 2600 : 1200)
      later('pop', () => setPop(null), s.dizzy ? 2600 : 450)
    }
    s.off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); s.off = null }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  // wander the empty toolbar space and show off; freeze while busy or asleep
  const busy = Boolean(pop || menu || play || game || cfg.hidden || cfg.quiet || covered || reduce || mood === 'sleepy')
  useEffect(() => {
    if (mood === 'sleepy') { lx.set(0); ly.set(0) }
  }, [mood])
  useEffect(() => {
    if (busy) return
    const id = setInterval(() => {
      if (hover.current || document.hidden || !group.current) return
      const range = Math.max(0, (slot.current.clientWidth - group.current.offsetWidth) / 2 - 6)
      roam.start({ x: (Math.random() * 2 - 1) * range }, { duration: 1.6, ease: [0.77, 0, 0.175, 1] })
      const tricks = [
        { y: [0, -7, 0, -5, 0], scaleY: [1, 1.15, 0.85, 1.1, 1] },
        { rotate: [0, 360] },
        { rotate: [0, -20, 20, -20, 20, 0], y: [0, -3, 0, -3, 0, 0] },
        { scaleX: [1, -1, 1], scaleY: [1, 1.1, 1] },
      ]
      squash.start(tricks[Math.floor(Math.random() * tricks.length)], { duration: 1.3 })
      setMood(['happy', 'cool', 'wink', 'laugh', 'wow'][Math.floor(Math.random() * 5)])
      later('mood', () => setMood('idle'), 1600)
    }, 2800)
    return () => { clearInterval(id); roam.stop() }
  }, [busy])

  if (cfg.hidden) return (
    <div ref={slot} className="flex h-full min-w-10 flex-1 items-center justify-center">
      <button type="button" aria-label="Show emoji buddy" className="h-3 w-3 rounded-full bg-amber-400" onClick={() => set({ hidden: false })} />
    </div>
  )

  return (
    <div ref={slot} className="relative flex h-full min-w-10 flex-1 items-center justify-center">
      <motion.div ref={group} animate={roam} className={`relative flex items-center justify-center ${away ? 'invisible' : ''}`}>
      <motion.button
        type="button" aria-label="Emoji buddy — tap to react, hold and shake to make it dizzy"
        onPointerDown={down} onClick={(e) => e.detail === 0 && tap()} onContextMenu={(e) => { e.preventDefault(); if (e.nativeEvent.pointerType !== 'touch') openMenu() }} onPointerMove={rub}
        onPointerEnter={(e) => { if (e.pointerType !== 'mouse') return; hover.current = true; roam.stop(); if (mood === 'idle') feel('happy', 900) }}
        onPointerLeave={() => { hover.current = false }}
        animate={squash} whileHover={reduce || mood === 'sleepy' ? undefined : { scale: 1.12 }}
        className="relative cursor-grab touch-none select-none rounded-full"
        style={{ width: cfg.size, height: cfg.size, opacity: pop ? 0 : 1, filter: 'drop-shadow(0 2px 2px rgba(120,70,0,.4))' }}
      >
        <Face mood={mood} lx={lx} ly={ly} blink={blink} costume={cfg.costume} />
        <Weather kind={weather} />
        <Heap {...heap} />
        <Hands mood={pop ? 'idle' : mood} />
      </motion.button>
      {(cfg.friend || play === 'fight') && !cfg.quiet && <Friend Face={Face} size={cfg.size} talk={talk} onFive={() => { if (!g.current?.off && moodRef.current !== 'sleepy') { feel('party', 1200); sfx('pop') } }} />}
      {play === 'man' && <Snowman onBuilt={() => { feel('party', 2400); talk('Snowman ready! 🎉'); sfx('win') }} done={() => setPlay(null)} />}
      {play === 'fight' && createPortal(<SnowFight slot={slot} done={() => setPlay(null)} onHit={(who) => { sfx('pop'); if (!g.current?.off) feel(who === 'buddy' ? 'wow' : 'laugh', 700) }} />, document.body)}
      {timer && <span className="ml-3 text-[10px] font-bold tabular-nums">{timer}</span>}
      {bits.map((b) => (
        <motion.span key={b.id} className="pointer-events-none absolute z-50 text-xs"
          initial={{ opacity: 1, x: 0, y: 0, scale: 0.6 }}
          animate={{ opacity: 0, x: (b.i - 2.5) * 13, y: 16 + (b.i % 3) * 9, scale: 1.2, rotate: (b.i - 2.5) * 20 }}
          transition={{ duration: 0.9, ease: [0.23, 1, 0.32, 1] }}>{b.c}</motion.span>
      ))}

      </motion.div>
      {play === 'hide' && <HideSeek Face={Face} costume={cfg.costume} slot={slot} onEnd={(sec) => endGame(sec === null ? 'Haha, main jeet gaya! 😜' : `Mil gaya! ${sec} second mein 🎉`)} />}
      {play === 'football' && <Football Face={Face} costume={cfg.costume} slot={slot} onGoal={() => sfx('win')}
        onEnd={(who) => (who ? endGame(who === 'a' ? 'Buddy jeet gaya! 🏆' : 'Dost jeet gaya! 🏆') : (setPlay(null), talk('Football ke liye jagah kam hai, window badi karo 🙂')))} />}
      {play === 'fish' && slot.current && <Fishing at={{ x: me().left + me().width / 2, y: me().bottom }} done={() => setPlay(null)} onCatch={([, text, m]) => { feel(m, 1800); talk(text); sfx(m === 'sad' ? 'sad' : 'win') }} />}
      {menu && createPortal(<Menu at={menu} cfg={cfg} set={set} timer={timer} close={() => setMenu(null)} play={() => setGame(true)} preview={(c) => <Face mood="happy" lx={lx} ly={ly} costume={c} />} />, document.body)}
      {game && createPortal(<JuggleGame Face={Face} costume={cfg.costume} sound={cfg.sound} close={() => setGame(false)} />, document.body)}
      {say && !pop && !menu && createPortal(
        <motion.div key={say.text} className="pointer-events-none fixed z-[9997] w-max max-w-56 -translate-x-1/2 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 shadow-lg"
          style={{ left: Math.max(120, Math.min(say.x, window.innerWidth - 120)), top: say.y + 6 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{say.text}</motion.div>, document.body)}

      {createPortal(
        <AnimatePresence>
          {pop && (
            <motion.div className="pointer-events-none fixed z-[9999] h-16 w-16" style={{ left: pop.x - 32, top: pop.y - 32 }}
              initial={{ scale: 0.45, y: 0, opacity: 1 }} animate={{ scale: held ? 1.15 : 1, y: 56, opacity: 1 }}
              exit={{ scale: 0.45, y: 0, opacity: 0 }} transition={{ type: 'spring', duration: 0.45, bounce: 0.3 }}>
              <motion.div className="relative h-full w-full" style={{ x: px, y: py, rotate: reduce ? 0 : tilt }}>
                <motion.div className="relative z-[1] h-full w-full" style={{ scaleX: reduce ? 1 : stretchX, scaleY: reduce ? 1 : stretchY, filter: 'drop-shadow(0 12px 10px rgba(90,50,0,.35))' }}>
                  <Face mood={mood} lx={lx} ly={ly} blink={blink} costume={cfg.costume} />
                  <Weather kind={weather} />
                  <Heap {...heap} />
                  <Hands mood={mood} />
                </motion.div>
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
