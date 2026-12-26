import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { useMapStore } from '../../store/mapStore'
import { useTradeAnalysisStore } from '../../store/tradeAnalysisStore'

export const load = () => { try { return { costume: 'none', sound: true, size: 28, hidden: false, focus: 0, ...JSON.parse(localStorage.getItem('emoji-buddy')) } } catch { return { costume: 'none', sound: true, size: 28, hidden: false, focus: 0 } } }
export const save = (v) => { try { localStorage.setItem('emoji-buddy', JSON.stringify(v)) } catch { /* storage blocked */ } }

let ac
export function beep(kind) {
  try {
    ac ||= new AudioContext(); ac.resume()
    const notes = { pop: [520, 780], dizzy: [700, 450, 650, 380, 560], boing: [180, 420], win: [523, 659, 784, 1046], sad: [360, 260] }[kind]
    notes.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.09
      o.frequency.value = f; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.13)
    })
  } catch { /* no audio */ }
}

export const COSTUMES = {
  none: null,
  cap: <g><path d="M18 22Q50-18 82 22Z" fill="#2f6fd6" /><path d="M70 20q28-3 28 9-18-3-30-3Z" fill="#1f4f9e" /></g>,
  chashma: <g fill="#9fd8ff55" stroke="#222" strokeWidth="4"><circle cx="35" cy="43" r="14" /><circle cx="65" cy="43" r="14" /><path d="M49 42h2" /></g>,
  crown: <path d="M22 18L20-10 36 4 50-16 64 4 80-10 78 18Z" fill="#ffcf2e" stroke="#a86d00" strokeWidth="3" />,
  headphones: <g><path d="M5 50C0-18 100-18 95 50" fill="none" stroke="#333" strokeWidth="7" /><rect x="-4" y="40" width="15" height="28" rx="7" fill="#e8455f" /><rect x="89" y="40" width="15" height="28" rx="7" fill="#e8455f" /></g>,
  santa: <g><path d="M16 22Q40-28 88 6L74 20Z" fill="#d92b32" /><rect x="14" y="16" width="70" height="11" rx="5" fill="#fff" /><circle cx="89" cy="7" r="8" fill="#fff" /></g>,
}

const LINES = ['Stop loss lagaya? 👀', 'Plan pe trade, mood pe nahi!', 'Aaj ka idea likh lo ✍️', 'Over-trading mat karna 😄']

// reactions to the mind map, trades, break reminders and random chatter
export function useBuddyEvents(react) {
  const fn = useRef(react); fn.current = react
  useEffect(() => {
    const offMap = useMapStore.subscribe((s, p) => {
      if (s.history === p.history) return
      if (s.history.future.length > p.history.future.length) fn.current('wow', 'Arre! Undo? 😮')
      else if (s.history.past.length && s.nodes.length === p.nodes.length + 1) fn.current('happy', 'Naya node! 🎉')
      else if (s.history.past.length && s.nodes.length < p.nodes.length) fn.current('sad', 'Node gaya… 🥲')
    })
    const offTrade = useTradeAnalysisStore.subscribe((s, p) => {
      if (s.trades === p.trades || Math.abs(s.trades.length - p.trades.length) > 1) return
      const old = new Map(p.trades.map((t) => [t.id, t.pnl]))
      const changed = s.trades.filter((t) => old.get(t.id) !== t.pnl)
      if (changed.length !== 1) return
      const n = Number(changed[0].pnl)
      if (n > 0) fn.current('money', 'Profit! Party 🥳', 'win')
      else if (n < 0) fn.current('sad', 'Koi nahi, agla setup better hoga 💪', 'sad')
    })
    const chat = setInterval(() => !document.hidden && fn.current('wink', LINES[Math.floor(Math.random() * LINES.length)]), 8 * 60000)
    const rest = setInterval(() => !document.hidden && fn.current('sleepy', 'Break lo: paani piyo, aankhon ko aaram do 💧', undefined, true), 45 * 60000)
    return () => { offMap(); offTrade(); clearInterval(chat); clearInterval(rest) }
  }, [])
}

export function useFocusTimer(end, onDone) {
  const [left, setLeft] = useState(0)
  useEffect(() => {
    if (!end) return setLeft(0)
    const tick = () => { const l = Math.max(0, Math.ceil((end - Date.now()) / 1000)); setLeft(l); if (!l) { clearInterval(id); onDone() } }
    const id = setInterval(tick, 1000); tick()
    return () => clearInterval(id)
  }, [end])
  return left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : ''
}

export function Hands({ mood }) {
  const set = { happy: ['', '👋'], cool: ['', '👍'], laugh: ['👏', '👏'], party: ['👏', '👏'], money: ['👍', '👍'] }[mood]
  return set?.map((h, i) => h && (
    <motion.span key={mood + i} className="pointer-events-none absolute bottom-0 z-[3]" style={{ [i ? 'right' : 'left']: '-28%', fontSize: '50%', lineHeight: 1 }}
      initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1, rotate: [0, -25, 25, -25, 25, 0] }} transition={{ duration: 1.1 }}>{h}</motion.span>
  )) ?? null
}

export function Menu({ at, cfg, set, timer, close, play, snow }) {
  const btn = 'rounded-md border border-black/10 px-2 py-1 hover:bg-amber-100'
  return (
    <>
      <div className="fixed inset-0 z-[9998]" onPointerDown={close} />
      <motion.div className="fixed z-[9999] w-52 space-y-2 rounded-xl bg-white p-2 text-xs text-neutral-800 shadow-xl"
        style={{ left: Math.min(at.x - 104, window.innerWidth - 216), top: at.y + 18, transformOrigin: 'top center' }} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.16 }}>
        <div className="flex flex-wrap gap-1">{Object.keys(COSTUMES).map((c) => <button key={c} className={`${btn} ${cfg.costume === c ? 'bg-amber-200' : ''}`} onClick={() => set({ costume: c })}>{c}</button>)}</div>
        <div className="flex gap-1">{[['S', 24], ['M', 28], ['L', 31]].map(([n, v]) => <button key={n} className={`${btn} flex-1 ${cfg.size === v ? 'bg-amber-200' : ''}`} onClick={() => set({ size: v })}>{n}</button>)}</div>
        <button className={`${btn} w-full`} onClick={() => set({ friend: !cfg.friend })}>👯 Emoji dost: {cfg.friend ? 'ON' : 'OFF'}</button>
        <div className="flex flex-wrap gap-1">{[['off', '🚫'], ['auto', '📍 Auto'], ['rain', '🌧'], ['snow', '❄️'], ['sun', '☀️']].map(([v, n]) => <button key={v} aria-label={`Mausam ${v}`} className={`${btn} ${(cfg.weather || 'off') === v ? 'bg-amber-200' : ''}`} onClick={() => set({ weather: v })}>{n}</button>)}</div>
        <div className="flex gap-1"><button className={`${btn} flex-1`} onClick={() => snow('fight')}>⚔️ Snowball</button><button className={`${btn} flex-1`} onClick={() => snow('man')}>⛄ Snowman</button></div>
        <div className="flex gap-1"><button className={`${btn} flex-1`} onClick={() => snow('hide')}>🙈 Chhupan</button><button className={`${btn} flex-1`} onClick={() => snow('football')}>⚽ Football</button></div>
        <div className="flex gap-1"><button className={`${btn} flex-1`} onClick={() => snow('fish')}>🎣 Fishing</button><button className={`${btn} flex-1`} onClick={() => snow('report')}>📊 Report</button></div>
        <button className={`${btn} w-full ${cfg.quiet ? 'bg-amber-200' : ''}`} onClick={() => { set({ quiet: !cfg.quiet }); close() }}>🤫 Focus mode: {cfg.quiet ? 'ON' : 'OFF'}</button>
        <button className={`${btn} w-full`} onClick={() => { play(); close() }}>🎮 Juggle game</button>
        <button className={`${btn} w-full`} onClick={() => set({ sound: !cfg.sound })}>{cfg.sound ? '🔊 Sound ON' : '🔇 Sound OFF'}</button>
        <button className={`${btn} w-full`} onClick={() => set({ focus: timer ? 0 : Date.now() + 25 * 60000 })}>{timer ? `⏹ Stop focus (${timer})` : '⏱ 25 min focus'}</button>
        <button className={`${btn} w-full`} onClick={() => { set({ hidden: true }); close() }}>🙈 Hide emoji</button>
      </motion.div>
    </>
  )
}
