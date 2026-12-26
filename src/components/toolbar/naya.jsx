import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { useTradeAnalysisStore } from '../../store/tradeAnalysisStore'

const CATCH = [['🐟', 'Machhli pakdi! 🎉', 'party'], ['🐠', 'Sundar machhli! 😍', 'love'], ['🥾', 'Purana joota? 😅', 'sad'], ['🦈', 'Baap re, shark! 😱', 'wow']]

export function Fishing({ at, onCatch, done }) {
  const [item, setItem] = useState(null)
  const cb = useRef({}); cb.current = { onCatch, done }
  useEffect(() => {
    let got
    const timers = [
      setTimeout(() => { got = CATCH[Math.floor(Math.random() * CATCH.length)]; setItem(got) }, 3500),
      setTimeout(() => cb.current.onCatch(got), 4600),
      setTimeout(() => cb.current.done(), 6500),
    ]
    return () => timers.forEach(clearTimeout)
  }, [])
  return createPortal(
    <div className="pointer-events-none fixed z-[9996]" style={{ left: at.x, top: at.y }}>
      <motion.div className="absolute left-0 top-0 h-36 w-px bg-neutral-500" style={{ originY: 0 }}
        initial={{ scaleY: 0 }} animate={{ scaleY: item ? 0.15 : 1 }} transition={{ duration: 1, ease: [0.77, 0, 0.175, 1] }} />
      <motion.span className="absolute -left-2.5 top-0 text-xl" initial={{ y: 0 }} animate={{ y: item ? 20 : [0, 136, 130, 142, 136] }} transition={{ duration: item ? 1 : 3 }}>{item ? item[0] : '🪝'}</motion.span>
    </div>,
    document.body,
  )
}

const day = (d) => d.toLocaleDateString('en-IN', { weekday: 'long' })
const money = (n) => `${n > 0 ? '+' : ''}${Math.round(n * 100) / 100}`

// week runs Monday to Sunday; validationRuleIds holds the rules that were ticked on a trade
function weekStats(trades, rules, back) {
  const from = new Date(); from.setHours(0, 0, 0, 0)
  from.setDate(from.getDate() - ((from.getDay() + 6) % 7) - back * 7)
  const to = new Date(from); to.setDate(to.getDate() + 7)
  const when = (t) => new Date(typeof t.date === 'string' && t.date.length === 10 ? `${t.date}T00:00` : t.date || t.createdAt)
  const week = trades.filter((t) => { const d = when(t); return d >= from && d < to })
  const closed = week.filter((t) => t.pnl !== '' && t.pnl != null && Number.isFinite(Number(t.pnl)))
  const wins = closed.filter((t) => Number(t.pnl) > 0).length, losses = closed.filter((t) => Number(t.pnl) < 0)
  const byDay = {}
  closed.forEach((t) => { const k = day(when(t)); byDay[k] = (byDay[k] || 0) + Number(t.pnl) })
  const best = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0]
  const missed = rules.map((r) => ({ name: r.name || r.label || r.text, n: losses.filter((t) => !(t.validationRuleIds || []).includes(r.id)).length }))
    .filter((r) => r.name && r.n).sort((a, b) => b.n - a.n)[0]
  const worst = [...losses].sort((a, b) => a.pnl - b.pnl)[0]
  return { total: week.length, closed: closed.length, rate: wins + losses.length ? Math.round((wins / (wins + losses.length)) * 100) : null,
    net: closed.reduce((s, t) => s + Number(t.pnl), 0), best, missed, losses: losses.length, worst }
}

export function reportText() {
  const { trades, validationRules } = useTradeAnalysisStore.getState()
  const r = weekStats(trades, validationRules || [], 0)
  if (!r.total) return null
  return [`📊 Is hafte: ${r.total} trade`, `Win rate ${r.rate === null ? '—' : `${r.rate}%`}, net ${money(r.net)}`,
    r.best && r.best[1] > 0 && `Best din: ${r.best[0]}`,
    r.missed ? `Galti: "${r.missed.name}" ${r.missed.n} loss trade mein tick nahi` : r.worst && `Bada loss: ${money(Number(r.worst.pnl))}`].filter(Boolean).join(' · ')
}
