import { useEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useReducedMotion } from 'framer-motion'

const CHATS = [['Bro, SL lagaya?', 'Haan bhai, lagaya 😎'], ['Chart dekha?', 'Dekha, wait karte hain ⏳'], ['Aaj mood kaisa?', 'Full mast! 🤩'], ['High five?', 'Le bhai! ✋']]

export function Friend({ Face, size, talk, onFive }) {
  const zero = useMotionValue(0)
  const [five, setFive] = useState(0)
  const [mood, setMood] = useState('happy')
  const timers = useRef([])
  const cb = useRef({}); cb.current = { talk, onFive }
  const later = (f, ms) => timers.current.push(setTimeout(f, ms))
  const highFive = () => {
    setFive((n) => n + 1); setMood('laugh'); cb.current.onFive()
    later(() => setMood('happy'), 1200)
  }
  const chat = () => {
    const [a, b] = CHATS[Math.floor(Math.random() * CHATS.length)]
    cb.current.talk(`Dost: ${a}`); setMood('wink')
    later(() => cb.current.talk(`Buddy: ${b}`), 2200)
    later(highFive, 4200)
  }
  useEffect(() => {
    later(highFive, 700)
    const id = setInterval(() => !document.hidden && chat(), 90000)
    return () => { clearInterval(id); timers.current.forEach(clearTimeout) }
  }, [])
  return (
    <motion.button type="button" aria-label="Emoji dost" onClick={chat} className="relative ml-2 shrink-0" style={{ width: size * 0.75, height: size * 0.75 }}
      initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', duration: 0.5, bounce: 0.3 }}>
      <Face mood={mood} lx={zero} ly={zero} costume="none" />
      {five > 0 && (
        <motion.span key={five} className="pointer-events-none absolute -left-3 top-0 text-sm" initial={{ opacity: 0, x: 8, scale: 0.9 }}
          animate={{ opacity: [0, 1, 1, 0], x: [8, -2, 0, 0], scale: [0.9, 1.5, 1.1, 1] }} transition={{ duration: 0.9 }}>🙏</motion.span>
      )}
    </motion.button>
  )
}

// mode: off | auto | rain | snow | sun
export function useWeather(mode) {
  const [live, setLive] = useState(null)
  useEffect(() => {
    if (mode !== 'auto') return
    let on = true
    const fetchIt = () => navigator.geolocation?.getCurrentPosition(async ({ coords }) => {
      try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude.toFixed(2)}&longitude=${coords.longitude.toFixed(2)}&current=temperature_2m,weather_code`)
        const { current: c } = await res.json()
        const w = c.weather_code
        const snow = (w >= 71 && w <= 77) || w === 85 || w === 86
        const rain = (w >= 51 && w <= 67) || (w >= 80 && w <= 82) || w >= 95
        if (on) setLive(snow || c.temperature_2m < 15 ? 'snow' : rain ? 'rain' : w <= 1 ? 'sun' : null)
      } catch { /* offline */ }
    }, () => {})
    fetchIt()
    const id = setInterval(fetchIt, 30 * 60000)
    return () => { on = false; clearInterval(id) }
  }, [mode])
  return mode === 'auto' ? live : mode === 'off' ? null : mode
}

export function Weather({ kind }) {
  const reduce = useReducedMotion()
  if (!kind) return null
  return (
    <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 z-[2] h-full w-full overflow-visible">
      {kind === 'rain' && <g><path d="M-2 14Q50-42 102 14Q76 2 50 14Q24 2-2 14Z" fill="#e8455f" /><path d="M94 10v50q0 9-9 6" fill="none" stroke="#555" strokeWidth="4" /></g>}
      {kind === 'snow' && <g fill="#2f9e6e"><path d="M8 72q42 30 84 0l4 14q-46 30-92 0Z" /><rect x="66" y="84" width="14" height="28" rx="5" /></g>}
      {kind === 'sun' && <g fill="#111"><rect x="18" y="34" width="28" height="18" rx="8" /><rect x="54" y="34" width="28" height="18" rx="8" /><path d="M44 38h12v4H44Z" /></g>}
      {!reduce && (kind === 'rain' || kind === 'snow') && [6, 30, 58, 82, 104].map((x, i) => (
        <motion.circle key={x} cx={x} r={kind === 'rain' ? 2.5 : 4} fill={kind === 'rain' ? '#3aa0ff' : '#cfe8ff'}
          initial={{ cy: -20, opacity: 0 }} animate={{ cy: 110, opacity: [0, 1, 0] }} transition={{ duration: kind === 'rain' ? 0.8 : 2.2, delay: i * 0.25, repeat: Infinity, ease: 'linear' }} />
      ))}
    </svg>
  )
}

const SESSIONS = [['London', 'Europe/London'], ['New York', 'America/New_York']]

// both sessions taken as opening at 8:00 local time, Monday to Friday; DST is handled by the time zone
export function useSessionAlert(react) {
  const fn = useRef(react); fn.current = react
  const seen = useRef(new Set())
  useEffect(() => {
    const check = () => SESSIONS.forEach(([name, timeZone]) => {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((q) => [q.type, q.value]))
      if (p.weekday === 'Sat' || p.weekday === 'Sun') return
      const left = 8 * 60 - (Number(p.hour) * 60 + Number(p.minute))
      const stage = left > 0 && left <= 15 ? 'soon' : left <= 0 && left > -5 ? 'open' : null
      const key = `${name}-${p.day}-${stage}`
      if (!stage || seen.current.has(key)) return
      seen.current.add(key)
      fn.current('wow', stage === 'soon' ? `⏰ ${name} session ${left} min mein khulega!` : `🔔 ${name} session khul gaya!`, 'win')
    })
    const first = setTimeout(check, 2000), id = setInterval(check, 30000)
    return () => { clearTimeout(first); clearInterval(id) }
  }, [])
}
