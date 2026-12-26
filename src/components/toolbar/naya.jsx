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

export function ReportCard({ close }) {
  const trades = useTradeAnalysisStore((s) => s.trades)
  const rules = useTradeAnalysisStore((s) => s.validationRules)
  const [back, setBack] = useState(0)
  const r = weekStats(trades, rules || [], back)
  const row = (k, v) => <div className="flex justify-between gap-3 border-b border-black/10 py-1.5"><span className="opacity-60">{k}</span><b className="text-right">{v}</b></div>
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <motion.div className="w-full max-w-sm rounded-2xl bg-white p-4 text-sm text-neutral-800 shadow-2xl" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.2 }}>
        <div className="mb-2 flex items-center justify-between"><b className="text-base">📊 Weekly report card</b><button type="button" aria-label="Close" onClick={close}>✕</button></div>
        <div className="mb-2 flex gap-1">{['Is hafte', 'Pichhla hafta'].map((n, i) => <button key={n} type="button" onClick={() => setBack(i)} className={`flex-1 rounded-md py-1 ${back === i ? 'bg-amber-200' : 'bg-neutral-100'}`}>{n}</button>)}</div>
        {r.total === 0 ? <div className="py-4 text-center">Is hafte mein koi trade nahi mila.</div> : <>
          {row('Trades (P&L wale)', `${r.total} (${r.closed})`)}
          {row('Win rate', r.rate === null ? '—' : `${r.rate}%`)}
          {row('Net P&L', money(r.net))}
          {row('Best din', r.best && r.best[1] > 0 ? `${r.best[0]} (${money(r.best[1])})` : '—')}
          {row('Sabse badi galti', r.missed ? `"${r.missed.name}" tick nahi tha: ${r.losses} mein se ${r.missed.n} loss trades` : r.worst ? `Sabse bada loss: ${money(Number(r.worst.pnl))} (${r.worst.pair || r.worst.name || 'trade'})` : 'Koi loss nahi 🎉')}
        </>}
      </motion.div>
    </div>,
    document.body,
  )
}
