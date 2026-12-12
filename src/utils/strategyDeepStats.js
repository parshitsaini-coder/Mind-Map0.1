import { rowHasOption, rowHasValue } from './strategyBreakdown'

// Deep-analysis engine. Pure functions only (no React) so it can be unit tested.
//
// A "trade" is one table row that has a decided result: SL/Target (or, for
// sheets without that field, a Win/Loss Result). Blank rows, rows that only have
// a direction, break-evens and image-only rows are not trades, so
// trades.length === wins + losses always holds.
//
// R-multiple per trade:   SL -> -1R   |   Target -> +RRR (1:10 -> +10R)
// A Target without an RRR is 0R and flagged `unlogged`. An RRR typed on an SL
// row is ignored.

export const DOW_KEYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
export const SEQ_KEYS = ['#1', '#2', '#3', '#4+']
export const SESSIONS = ['Tokyo', 'London', 'New York', 'Sydney']

// '1:5' -> 5, '1:10' -> 10, '1:20 +' -> 20, '2:6' -> 3, '5' -> 5, junk/blank -> null.
export function parseRrr(v) {
  if (v == null) return null
  const s = String(v).replace(/\s+/g, '')
  let m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)\+?$/.exec(s)
  if (m) {
    const risk = Number(m[1])
    return risk > 0 ? Number(m[2]) / risk : null
  }
  m = /^(\d+(?:\.\d+)?)\+?$/.exec(s)
  return m ? Number(m[1]) : null
}

// Tokyo / London / New York / Sydney from whatever the option is called.
export function normalizeSession(label) {
  const s = String(label || '').toLowerCase()
  if (/tokyo|asia|japan/.test(s)) return 'Tokyo'
  if (/london|europe|\buk\b/.test(s)) return 'London'
  if (/new\s*york|newyork|\bny\b|\bus\b|america/.test(s)) return 'New York'
  if (/sydney|aus/.test(s)) return 'Sydney'
  return null
}

export function resolveFields(strategy) {
  const f = strategy?.fields || []
  const named = (re, types) => f.find((x) => types.includes(x.type) && re.test(x.label || ''))
  return {
    bs: f.find((x) => x.type === 'buysell') || null,
    sl: f.find((x) => x.type === 'sltarget') || null,
    oc: f.find((x) => x.type === 'outcome') || null,
    rrr: f.find((x) => x.type === 'rrr') || named(/rrr|r:r|reward/i, ['select', 'text']) || null,
    session: named(/session/i, ['select']) || null,
  }
}

const cat = (field) => ({ fieldId: field.id, type: field.type })
const pad = (n) => String(n).padStart(2, '0')
const DATE_RE = /^\d{4}-\d{2}-\d{2}/

// The value shown for a select-like cell (option label) or the raw string.
function textOf(field, row) {
  const v = row?.[field.id]
  if (v == null || v === '') return ''
  if (field.type === 'select') return (field.options || []).find((o) => o.id === v)?.label ?? ''
  return String(v)
}

/**
 * @param strategy       the strategy (fields + options)
 * @param entries        that strategy's entries: { 'YYYY-MM-DD': row, 'YYYY-MM-DD#id': row }
 * @param opts.scope     'month' | 'all'
 * @param opts.extraRows { 'YYYY-MM-DD': [ids] } ordered extra-row ids (payload.rows); decides #2, #3 ...
 */
export function buildTrades(strategy, entries, { year, month, scope = 'all', extraRows = {} } = {}) {
  const F = resolveFields(strategy)
  const ym = `${year}-${pad((month ?? 0) + 1)}`

  // 1) group row keys by day, in table order: main row, then the extras as listed.
  const days = new Map()
  for (const rk of Object.keys(entries || {})) {
    if (!DATE_RE.test(rk)) continue // skips the __rows bookkeeping key
    const date = rk.slice(0, 10)
    if (scope === 'month' && !date.startsWith(ym)) continue
    if (!days.has(date)) days.set(date, [])
    days.get(date).push(rk)
  }

  const raw = []
  for (const [date, keys] of days) {
    const listed = [date, ...(extraRows[date] || []).map((id) => `${date}#${id}`)]
    const ordered = [...listed, ...keys.filter((k) => !listed.includes(k))]
    ordered.forEach((rk, i) => {
      const row = entries[rk]
      if (row) raw.push({ rk, date, seq: i + 1, row })
    })
  }

  // 2) result source: SL/Target if the sheet actually uses it, else the Result field.
  const resOf = (row, useSl) => {
    if (useSl) return rowHasOption(row, cat(F.sl), 'target') ? 'win' : rowHasOption(row, cat(F.sl), 'sl') ? 'loss' : null
    if (F.oc) return row[F.oc.id] === 'win' ? 'win' : row[F.oc.id] === 'loss' ? 'loss' : null
    return null
  }
  const useSl = !!F.sl && raw.some((r) => resOf(r.row, true))
  const hasResult = useSl || !!F.oc

  const trades = []
  let unresulted = 0
  for (const r of raw) {
    const res = resOf(r.row, useSl)
    const dir = F.bs ? (rowHasOption(r.row, cat(F.bs), 'buy') ? 'buy' : rowHasOption(r.row, cat(F.bs), 'sell') ? 'sell' : null) : null
    if (!res) {
      if (!hasResult) {
        // No SL/Target/Result field at all: keep the old count-only behaviour.
        if (!rowHasValue(strategy, r.row)) continue
      } else {
        if (dir) unresulted++ // has a direction but no SL/Target yet
        continue
      }
    }
    const rrrText = F.rrr ? textOf(F.rrr, r.row) : ''
    const rrr = res === 'win' ? parseRrr(rrrText) : null
    const unlogged = res === 'win' && rrr == null
    const [y, m, d] = [Number(r.date.slice(0, 4)), Number(r.date.slice(5, 7)) - 1, Number(r.date.slice(8, 10))]
    const dow = new Date(y, m, d).getDay()
    const sessionLabel = F.session ? textOf(F.session, r.row) : ''
    trades.push({
      rk: r.rk,
      date: r.date,
      y, m, d, dow,
      dowKey: DOW_KEYS[dow],
      seq: r.seq,
      seqKey: r.seq >= 4 ? '#4+' : `#${r.seq}`,
      row: r.row,
      dir,
      res,
      r: res === 'loss' ? -1 : rrr ?? 0,
      unlogged,
      rrrText,
      session: sessionLabel ? normalizeSession(sessionLabel) || 'Other' : null,
      prev: null,
    })
  }

  trades.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq))
  // Result of the trade right before this one on the same day (for the psychology card).
  for (let i = 1; i < trades.length; i++) if (trades[i].date === trades[i - 1].date) trades[i].prev = trades[i - 1].res

  return { trades, hasResult, useSl, unresulted, unlogged: trades.filter((t) => t.unlogged).length, fields: F }
}

// Everything the cards need for one list of trades (kept in chronological order).
export function computeStats(trades) {
  let wins = 0, losses = 0, netR = 0, grossWin = 0, grossLoss = 0
  let maxSl = 0, maxTp = 0, curSl = 0, curTp = 0
  for (const t of trades) {
    netR += t.r
    if (t.res === 'win') {
      wins++
      grossWin += t.r
      curTp++
      curSl = 0
      if (curTp > maxTp) maxTp = curTp
    } else if (t.res === 'loss') {
      losses++
      grossLoss += -t.r
      curSl++
      curTp = 0
      if (curSl > maxSl) maxSl = curSl
    }
  }
  const count = trades.length
  return {
    count,
    wins,
    losses,
    rate: wins + losses ? (wins / (wins + losses)) * 100 : null,
    netR,
    exp: count ? netR / count : null,
    grossWin,
    grossLoss,
    pf: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : null,
    maxSl,
    maxTp,
  }
}

// Cumulative R in trade order, plus the underwater (peak-to-trough) curve.
export function equityCurve(trades) {
  let cum = 0, peak = 0, maxDd = 0
  const points = trades.map((t, i) => {
    cum += t.r
    if (cum > peak) peak = cum
    const dd = cum - peak
    if (dd < maxDd) maxDd = dd
    return { i, t, cum, dd }
  })
  return { points, maxDd, final: cum }
}

// 'All / Buy / Sell' column split used by every table.
export function splitByDirection(trades) {
  return { all: trades, buy: trades.filter((t) => t.dir === 'buy'), sell: trades.filter((t) => t.dir === 'sell') }
}

// Plain-language formatting shared by the cards.
export const fmtR = (v, d = 2) => (v == null || !Number.isFinite(v) ? '–' : `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(d)}R`)
export const fmtPf = (v) => (v == null ? '–' : v === Infinity ? '∞' : v.toFixed(2))

// Session x Direction grid: grid['Tokyo'].buy -> stats. Rows that have trades
// outside the four known sessions are collected under 'Other'.
export function sessionGrid(trades) {
  const names = [...SESSIONS, ...(trades.some((t) => t.session === 'Other') ? ['Other'] : [])]
  const grid = {}
  for (const name of names) {
    const mine = trades.filter((t) => t.session === name)
    grid[name] = { buy: computeStats(mine.filter((t) => t.dir === 'buy')), sell: computeStats(mine.filter((t) => t.dir === 'sell')) }
  }
  return { names, grid, tagged: trades.filter((t) => t.session).length }
}

// Same-day trades taken straight after an SL vs straight after a Target.
export function afterResult(trades) {
  return {
    afterSl: computeStats(trades.filter((t) => t.prev === 'loss')),
    afterTp: computeStats(trades.filter((t) => t.prev === 'win')),
  }
}

// Short plain-language read of the #1..#4+ table; null when there is too little data.
export function sequenceInsight(trades) {
  const first = computeStats(trades.filter((t) => t.seq === 1))
  const late = computeStats(trades.filter((t) => t.seq >= 3))
  if (first.count < 3 || late.count < 3) return null
  const drop = first.rate - late.rate
  if (drop >= 10) return `Win rate falls from ${first.rate.toFixed(0)}% on trade #1 to ${late.rate.toFixed(0)}% from trade #3 on. Possible overtrading or revenge trading.`
  if (drop <= -10) return `Later trades of the day do better (${late.rate.toFixed(0)}% vs ${first.rate.toFixed(0)}% on #1). Nothing points to overtrading.`
  return 'Win rate holds steady from trade #1 to the later trades of the day. No sign of overtrading.'
}
