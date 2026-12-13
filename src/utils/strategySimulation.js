import { categoriesOf, rowHasOption, rowHasValue } from './strategyBreakdown'
import { rrrToNumber } from './strategyTesterFields'

// Simulation: replays the entries the user logged in a strategy with a trading
// account of their own (capital, lot size, SL / TP1 / TP2) and reports what the
// month would have paid. Pure functions, no React.
//
// Model (kept simple and shown to the user in the dashboard):
//  - Risk per trade ($)  = lot x SL pips x pip value per lot.
//  - A Target entry pays in R (1R = the risk). TP1 and TP2 are R multiples.
//    The entry's own RRR tag (1:5, 1:10 ...) says how far price went:
//      reached TP2          -> TP1 share closes at TP1, the rest at TP2
//      reached TP1 only     -> TP1 share closes at TP1, the rest at break-even
//      below TP1 / no tag    -> if untagged we assume TP1 only; if tagged lower, the
//                              whole position closes at the tagged R
//  - An SL entry loses 1R. Commission is charged per trade per lot.

export const DEFAULT_SIM = {
  capital: 1000,
  lot: 0.1,
  pipValue: 10,
  slPips: 20,
  tp1: 5,
  tp2: 10,
  tp1Share: 50,
  tp2On: true, // false = the whole position closes at the 1st TP
  reduceOn: true, // false = quantity is never reduced: every TP hit pays on the full lot, and the profits add up
  commission: 0,
  tp1OnlyOn: false, // true = set by hand how many % of the wins stop at the 1st TP (the rest run on to the 2nd TP)
  tp1OnlyPct: 50,
  winMode: 'entries', // 'entries' = replay logged results, 'manual' = what-if win rate
  manualWin: 40,
  manualTrades: 0, // 0 = same number of trades as the logged ones
}

const num = (v, d = 0) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

export const cleanSim = (s) => {
  const x = { ...DEFAULT_SIM, ...s }
  const tp2On = x.tp2On !== false
  const reduceOn = x.reduceOn !== false
  const tp1 = Math.max(0, num(x.tp1))
  return {
    ...x,
    tp2On,
    reduceOn,
    capital: Math.max(0, num(x.capital)),
    lot: Math.max(0, num(x.lot)),
    pipValue: Math.max(0, num(x.pipValue)),
    slPips: Math.max(0, num(x.slPips)),
    tp1: Math.max(0, num(x.tp1)),
    tp2: tp2On ? Math.max(tp1, num(x.tp2)) : tp1,
    tp1Share: tp2On ? (reduceOn ? Math.min(100, Math.max(0, num(x.tp1Share, 50))) : 0) : 100,
    commission: Math.max(0, num(x.commission)),
    tp1OnlyOn: tp2On && x.tp1OnlyOn === true,
    tp1OnlyPct: Math.min(100, Math.max(0, num(x.tp1OnlyPct, 50))),
    manualWin: Math.min(100, Math.max(0, num(x.manualWin, 40))),
    manualTrades: Math.max(0, Math.round(num(x.manualTrades))),
  }
}

export const riskPerTrade = (s) => s.lot * s.slPips * s.pipValue

// How many full-lot positions one entry opens. With the 2nd TP on and Reduce quantity off, the entry is two
// separate trades (one for the 1st TP, one for the 2nd TP), each on the full lot with the same stop loss.
// Both pay their own TP, so a stop-out loses BOTH: 2R, and the commission is paid twice.
export const positionsOf = (s) => (s.tp2On && s.reduceOn === false ? 2 : 1)

// The fields that decide win / loss, plus where an RRR tag can be read from.
export function simFields(strategy) {
  const cats = categoriesOf(strategy)
  const sl = cats.find((c) => c.type === 'sltarget') || null
  const oc = cats.find((c) => c.type === 'outcome') || null
  const bs = cats.find((c) => c.type === 'buysell') || null
  let rrr = cats.find((c) => c.type === 'rrr') || null
  let rrrFromSelect = null
  if (!rrr) {
    // A Select column whose options look like "1:5", "1:20+".
    rrrFromSelect = cats.find((c) => (c.type === 'select' || c.type === 'multiselect') && c.options.some((o) => rrrToNumber(o.label) != null)) || null
  }
  return { cats, sl, oc, bs, rrr, rrrFromSelect }
}

// 'win' | 'loss' | 'be' | null for one row (same rule as the Analysis header).
export function resultOf(row, f, useSl) {
  if (useSl) return rowHasOption(row, f.sl, 'target') ? 'win' : rowHasOption(row, f.sl, 'sl') ? 'loss' : null
  const v = f.oc ? row[f.oc.fieldId] : null
  return v === 'win' || v === 'loss' || v === 'be' ? v : null
}

// How far (in R) the entry's tag says price went, or null when untagged.
export function reachedR(row, f) {
  if (f.rrr) return rrrToNumber(row[f.rrr.fieldId])
  if (f.rrrFromSelect) {
    let best = null
    for (const o of f.rrrFromSelect.options) {
      if (!rowHasOption(row, f.rrrFromSelect, o.key)) continue
      const n = rrrToNumber(o.label)
      if (n != null && (best == null || n > best)) best = n
    }
    return best
  }
  return null
}

// What one winning entry pays, in R.
export function winPayoutR(reached, s, force = null) {
  const share = s.tp1Share / 100
  // force = 'tp1' | 'tp2': the user fixed the share of wins that stop at the 1st TP, so this win's outcome is decided.
  if (force && s.tp2On) {
    if (s.reduceOn === false) return force === 'tp2' ? { r: s.tp1 + s.tp2, tp: 2 } : { r: s.tp1, tp: 1 }
    return force === 'tp2' ? { r: share * s.tp1 + (1 - share) * s.tp2, tp: 2 } : { r: share * s.tp1, tp: 1 }
  }
  // Reduce-quantity off: the lot is never reduced, so each TP that was hit pays on the full lot and they add up
  // (1st TP 1:1 + 2nd TP 1:5 = 6R).
  if (s.tp2On && s.reduceOn === false) {
    if (reached == null || (reached >= s.tp1 && reached < s.tp2)) return { r: s.tp1, tp: 1 }
    if (reached >= s.tp2) return { r: s.tp1 + s.tp2, tp: 2 }
    return { r: reached, tp: 0 }
  }
  // No 2nd TP (off, or the whole lot already closed at the 1st): 1st TP only.
  if (!s.tp2On || share >= 1) {
    if (reached == null || reached >= s.tp1) return { r: s.tp1, tp: 1 }
    return { r: reached, tp: 0 }
  }
  if (reached == null) return { r: share * s.tp1, tp: 1 }
  if (reached >= s.tp2) return { r: share * s.tp1 + (1 - share) * s.tp2, tp: 2 }
  if (reached >= s.tp1) return { r: share * s.tp1, tp: 1 }
  return { r: reached, tp: 0 }
}

// "2026-12-05" or "2026-12-05#abc" -> sortable parts.
const dayOf = (rk) => rk.slice(0, 10)

// Rows -> ordered list of {rk, row}. Input is [{rk,row}].
const byDate = (a, b) => (a.rk < b.rk ? -1 : a.rk > b.rk ? 1 : 0)

export function prepareTrades(strategy, items) {
  const f = simFields(strategy)
  const filled = items.filter((it) => rowHasValue(strategy, it.row)).sort(byDate)
  const useSl = !!f.sl && filled.some((it) => rowHasOption(it.row, f.sl, 'sl') || rowHasOption(it.row, f.sl, 'target'))
  const trades = []
  for (const it of filled) {
    const result = resultOf(it.row, f, useSl)
    if (!result) continue
    trades.push({ rk: it.rk, date: dayOf(it.rk), row: it.row, result, reached: reachedR(it.row, f) })
  }
  return { f, useSl, trades, hasResult: useSl || !!f.oc }
}

// Run the account over a list of prepared trades.
export function simulate(trades, sim) {
  const s = cleanSim(sim)
  const risk = riskPerTrade(s)
  const pos = positionsOf(s)
  const fee = s.commission * s.lot * pos
  let equity = s.capital
  let peak = equity
  let maxDD = 0
  let maxDDPct = 0
  let wins = 0
  let losses = 0
  let be = 0
  let tp1Hits = 0
  let tp2Hits = 0
  let grossWin = 0
  let grossLoss = 0
  let streakW = 0
  let streakL = 0
  let curW = 0
  let curL = 0
  let blown = false
  const curve = [{ i: 0, equity, date: null, pnl: 0 }]
  const days = new Map()
  const out = []
  let winSeen = 0
  const pOnly = s.tp1OnlyOn ? s.tp1OnlyPct / 100 : null
  for (const t of trades) {
    let pnl
    let r
    let tp = 0
    if (t.result === 'win') {
      // Evenly spread: exactly pOnly of the wins (rounded) stop at the 1st TP, whatever the order.
      let force = null
      if (pOnly != null) force = Math.floor((winSeen + 1) * pOnly + 1e-9) > Math.floor(winSeen * pOnly + 1e-9) ? 'tp1' : 'tp2'
      winSeen++
      const p = winPayoutR(t.reached, s, force)
      r = p.r
      tp = p.tp
      pnl = r * risk - fee
      wins++
      if (tp >= 1) tp1Hits++
      if (tp === 2) tp2Hits++
      curW++
      curL = 0
    } else if (t.result === 'loss') {
      r = -pos
      pnl = -risk * pos - fee
      losses++
      curL++
      curW = 0
    } else {
      r = 0
      pnl = -fee
      be++
      curW = 0
      curL = 0
    }
    if (blown) pnl = 0
    streakW = Math.max(streakW, curW)
    streakL = Math.max(streakL, curL)
    if (pnl > 0) grossWin += pnl
    else grossLoss += -pnl
    equity += pnl
    if (equity <= 0 && s.capital > 0) {
      equity = 0
      blown = true
    }
    peak = Math.max(peak, equity)
    const dd = peak - equity
    if (dd > maxDD) {
      maxDD = dd
      maxDDPct = peak > 0 ? (dd / peak) * 100 : 0
    }
    const row = { ...t, pnl, r, tp, equity }
    out.push(row)
    curve.push({ i: out.length, equity, date: t.date, pnl })
    const d = days.get(t.date) || { date: t.date, pnl: 0, trades: 0, wins: 0, losses: 0 }
    d.pnl += pnl
    d.trades++
    if (t.result === 'win') d.wins++
    else if (t.result === 'loss') d.losses++
    days.set(t.date, d)
  }
  const net = equity - s.capital
  const decided = wins + losses
  const dayList = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
  let run = 0
  for (const d of dayList) {
    run += d.pnl
    d.cum = run
  }
  const best = dayList.reduce((m, d) => (m == null || d.pnl > m.pnl ? d : m), null)
  const worst = dayList.reduce((m, d) => (m == null || d.pnl < m.pnl ? d : m), null)
  return {
    sim: s,
    risk,
    trades: out,
    curve,
    days: dayList,
    count: out.length,
    wins,
    losses,
    be,
    tp1Hits,
    tp2Hits,
    winRate: decided > 0 ? (wins / decided) * 100 : null,
    net,
    returnPct: s.capital > 0 ? (net / s.capital) * 100 : null,
    endBalance: equity,
    grossWin,
    grossLoss,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : null,
    avgWin: wins ? grossWin / wins : 0,
    avgLoss: losses ? grossLoss / losses : 0,
    expectancy: out.length ? net / out.length : 0,
    maxDD,
    maxDDPct,
    streakW,
    streakL,
    best,
    worst,
    blown,
  }
}

// Does this row pass the picked filters? filters = { [fieldId]: string[] }.
// Options inside one field are OR-ed, different fields are AND-ed.
export function passesFilters(row, cats, filters) {
  for (const cat of cats) {
    const picked = filters[cat.fieldId]
    if (!picked || picked.length === 0) continue
    if (!picked.some((k) => rowHasOption(row, cat, k))) return false
  }
  return true
}

// Fields that can be used as filters (the ones that decide the result are the
// outcome itself, so filtering on them would only ever read 0% or 100%).
export function filterCats(strategy) {
  return categoriesOf(strategy).filter((c) => c.type !== 'sltarget' && c.type !== 'outcome')
}

// Fields used for the "Best filters" ranking. The RRR column is the result of a trade (how far it ran),
// not something you can choose before entering, so ranking by it would be circular (e.g. 1:20+ = 100% wins).
export function rankCats(strategy) {
  const f = simFields(strategy)
  const rrrIds = new Set([f.rrr?.fieldId, f.rrrFromSelect?.fieldId].filter(Boolean))
  return filterCats(strategy).filter((c) => c.type !== 'rrr' && !rrrIds.has(c.fieldId))
}

// Every option of every filter field, simulated on its own: "if I had only
// taken this one", sorted best win rate first.
export function leaderboard(trades, cats, sim) {
  const rows = []
  for (const cat of cats) {
    for (const o of cat.options) {
      const sub = trades.filter((t) => rowHasOption(t.row, cat, o.key))
      if (!sub.length) continue
      const r = simulate(sub, sim)
      rows.push({ fieldId: cat.fieldId, field: cat.label, key: o.key, label: o.label, color: o.color, count: r.count, wins: r.wins, losses: r.losses, winRate: r.winRate, net: r.net, pf: r.profitFactor, maxDDPct: r.maxDDPct })
    }
  }
  return rows
}

// ---- what-if: a win rate typed in by hand -------------------------------

// mulberry32, so the same inputs always draw the same picture.
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Average R of a winning trade given how many wins reach TP2.
export const avgWinR = (s, tp2Share) => {
  if (s.tp2On && s.reduceOn === false) return tp2Share * (s.tp1 + s.tp2) + (1 - tp2Share) * s.tp1
  const share = s.tp1Share / 100
  const both = share * s.tp1 + (1 - share) * s.tp2
  const one = share * s.tp1
  return tp2Share * both + (1 - tp2Share) * one
}

export function project(sim, tp2Share, tradeCount, runs = 300, seed = 7) {
  const s = cleanSim(sim)
  const n = Math.max(1, tradeCount)
  const w = s.manualWin / 100
  const risk = riskPerTrade(s)
  const pos = positionsOf(s)
  const fee = s.commission * s.lot * pos
  const winPnl = avgWinR(s, tp2Share) * risk - fee
  const lossPnl = -risk * pos - fee
  const expected = n * (w * winPnl + (1 - w) * lossPnl)
  const rand = rng(seed + n * 31 + Math.round(s.manualWin * 10))
  const paths = []
  const finals = []
  let ruin = 0
  for (let k = 0; k < runs; k++) {
    let eq = s.capital
    const path = [eq]
    let dead = false
    for (let i = 0; i < n; i++) {
      if (!dead) {
        eq += rand() < w ? winPnl : lossPnl
        if (eq <= 0) {
          eq = 0
          dead = true
        }
      }
      path.push(eq)
    }
    if (dead) ruin++
    paths.push(path)
    finals.push(eq)
  }
  const pick = (q) => {
    const band = []
    for (let i = 0; i <= n; i++) {
      const col = paths.map((p) => p[i]).sort((a, b) => a - b)
      band.push(col[Math.min(col.length - 1, Math.max(0, Math.round(q * (col.length - 1))))])
    }
    return band
  }
  finals.sort((a, b) => a - b)
  return {
    n,
    winPnl,
    lossPnl,
    expected,
    expectedEnd: s.capital + expected,
    p10: pick(0.1),
    p50: pick(0.5),
    p90: pick(0.9),
    ruinPct: (ruin / runs) * 100,
    profitablePct: (finals.filter((v) => v > s.capital).length / runs) * 100,
    breakEvenWin: winPnl - lossPnl > 0 ? ((risk * pos + fee) / (winPnl - lossPnl)) * 100 : null, // win % needed to break even
  }
}

// Pairs of options from two different fields ("Sell + London"), each simulated
// on its own, for the combos that have at least `minTrades` trades.
export function combos(trades, cats, sim, minTrades = 3) {
  const opts = []
  for (const cat of cats) {
    for (const o of cat.options) {
      const idx = []
      trades.forEach((t, i) => rowHasOption(t.row, cat, o.key) && idx.push(i))
      if (idx.length >= minTrades) opts.push({ cat, o, idx: new Set(idx) })
    }
  }
  const out = []
  for (let a = 0; a < opts.length; a++) {
    for (let b = a + 1; b < opts.length; b++) {
      if (opts[a].cat.fieldId === opts[b].cat.fieldId) continue
      const sub = []
      for (const i of opts[a].idx) if (opts[b].idx.has(i)) sub.push(trades[i])
      if (sub.length < minTrades) continue
      const r = simulate(sub, sim)
      out.push({
        key: `${opts[a].cat.fieldId}:${opts[a].o.key}+${opts[b].cat.fieldId}:${opts[b].o.key}`,
        parts: [
          { fieldId: opts[a].cat.fieldId, key: opts[a].o.key, label: opts[a].o.label, color: opts[a].o.color },
          { fieldId: opts[b].cat.fieldId, key: opts[b].o.key, label: opts[b].o.label, color: opts[b].o.color },
        ],
        count: r.count, wins: r.wins, losses: r.losses, winRate: r.winRate, net: r.net, pf: r.profitFactor,
      })
    }
  }
  return out
}

// "What if my target had been 1:X?" for X = 1..max, with the whole position
// closing at 1:X. A winner that only went as far as a lower tagged RRR closes
// there; an untagged winner is assumed to have reached it. Losses stay 1R.
export function rrLadder(trades, sim, max = 10) {
  const out = []
  for (let x = 1; x <= max; x++) {
    const r = simulate(trades, { ...sim, tp1: x, tp2: x, tp1Share: 100 })
    out.push({ rr: x, net: r.net, winRate: r.winRate, wins: r.wins, losses: r.losses, full: r.tp1Hits, pf: r.profitFactor, maxDDPct: r.maxDDPct, returnPct: r.returnPct, count: r.count })
  }
  return out
}
