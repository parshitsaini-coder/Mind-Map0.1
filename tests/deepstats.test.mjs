// Deep-analysis engine: R-multiples, valid-trade filtering, streaks, sequence, post-SL/TP.
import assert from 'node:assert/strict'
import { sessionGrid, afterResult, sequenceInsight, parseRrr, buildTrades, computeStats, equityCurve, splitByDirection, normalizeSession, fmtR, fmtPf } from '../src/utils/strategyDeepStats.js'

const strategy = {
  id: 's1',
  fields: [
    { id: 'bs', type: 'buysell', label: 'Buy/Sell' },
    { id: 'sl', type: 'sltarget', label: 'SL / Target' },
    { id: 'rrr', type: 'rrr', label: 'RRR' },
    { id: 'ses', type: 'select', label: 'Session', options: [{ id: 'o1', label: 'Tokyo' }, { id: 'o2', label: 'New York' }] },
  ],
}
const E = {
  '2026-12-01': { bs: 'sell', sl: 'target', rrr: '1:20 +', ses: 'o2' },   // Tue #1  +20
  '2026-12-01#a': { bs: 'sell', sl: 'sl', rrr: '1:10', ses: 'o1' },       // #2  -1 (RRR ignored)
  '2026-12-01#b': { bs: 'buy', sl: 'target', rrr: '1:5', ses: 'o1' },     // #3  +5, after SL
  '2026-12-02': { bs: 'buy', sl: 'target', ses: 'o1' },                   // Wed #1  Target, no RRR -> 0R unlogged
  '2026-12-03': { bs: 'buy' },                                             // direction only -> not a trade
  '2026-12-04': {},                                                        // blank
  '2026-12-05': { bs: 'sell', sl: 'sl', ses: 'o2' },                      // Fri -1
  '2026-12-06': { bs: 'sell', sl: 'sl', ses: 'o2' },                      // Sat -1 (weekend trade is still a trade)
  '2026-11-30': { bs: 'buy', sl: 'sl' },                                  // previous month
  __rows: {},
}
const extraRows = { '2026-12-01': ['a', 'b'] }

assert.equal(parseRrr('1:5'), 5)
assert.equal(parseRrr('1:10'), 10)
assert.equal(parseRrr('1:15'), 15)
assert.equal(parseRrr('1:20 +'), 20)
assert.equal(parseRrr('1:10+'), 10)
assert.equal(parseRrr('2:6'), 3)
assert.equal(parseRrr(''), null)
assert.equal(parseRrr(undefined), null)
assert.equal(parseRrr('abc'), null)

assert.equal(normalizeSession('Asia'), 'Tokyo')
assert.equal(normalizeSession('New York'), 'New York')
assert.equal(normalizeSession('Sydney'), 'Sydney')

const month = buildTrades(strategy, E, { year: 2026, month: 11, scope: 'month', extraRows })
assert.equal(month.trades.length, 6)
assert.equal(month.unresulted, 1, 'the Buy-only row is reported, not counted')
assert.equal(month.unlogged, 1)
const all = buildTrades(strategy, E, { year: 2026, month: 11, scope: 'all', extraRows })
assert.equal(all.trades.length, 7)

const s = computeStats(month.trades)
assert.equal(s.count, s.wins + s.losses, 'total === W + L')
assert.equal(s.wins, 3)
assert.equal(s.losses, 3)
assert.equal(s.netR, 22) // +20 -1 +5 +0 -1 -1
assert.equal(s.exp, 22 / 6)
assert.equal(s.grossWin, 25)
assert.equal(s.grossLoss, 3)
assert.equal(s.pf, 25 / 3)
assert.equal(s.maxSl, 2) // Sat + Sun
assert.equal(s.maxTp, 2) // 12-01 #3 then 12-02

// sequence numbers follow the table (#2 / #3 come from the extra-row order)
const d1 = month.trades.filter((t) => t.date === '2026-12-01')
assert.deepEqual(d1.map((t) => t.seqKey), ['#1', '#2', '#3'])
assert.deepEqual(d1.map((t) => t.r), [20, -1, 5])
assert.deepEqual(d1.map((t) => t.prev), [null, 'win', 'loss'])
assert.equal(month.trades.find((t) => t.date === '2026-12-02').r, 0)
assert.equal(month.trades.find((t) => t.date === '2026-12-06').dowKey, 'SUN')
assert.equal(month.trades.find((t) => t.date === '2026-12-05').dowKey, 'SAT')
assert.equal(d1[0].dowKey, 'TUE')

const sp = splitByDirection(month.trades)
assert.equal(sp.buy.length + sp.sell.length, sp.all.length)

const eq = equityCurve(month.trades)
assert.equal(eq.final, s.netR)
assert.ok(eq.maxDd <= 0)
assert.equal(eq.points[0].cum, 20)

assert.equal(fmtR(3.7), '+3.70R')
assert.equal(fmtR(-1, 1), '-1.0R')
assert.equal(fmtPf(Infinity), '∞')

const ar = afterResult(month.trades)
assert.equal(ar.afterSl.count, 1) // the #3 trade, taken after the #2 SL
assert.equal(ar.afterSl.netR, 5)
assert.equal(ar.afterTp.count, 1) // the #2 SL, taken after the #1 Target
assert.equal(ar.afterTp.netR, -1)

const g = sessionGrid(month.trades)
assert.equal(g.grid['Tokyo'].buy.count, 2) // #3 on the 1st and the 2nd
assert.equal(g.grid['New York'].sell.count, 3)
assert.equal(g.grid['Sydney'].buy.count, 0)
assert.equal(sequenceInsight(month.trades), null, 'too few trades for a verdict')
const mk = (seq, res) => ({ seq, res, r: res === 'win' ? 2 : -1 })
const fall = [...Array(4)].map(() => mk(1, 'win')).concat([...Array(4)].map(() => mk(3, 'loss')))
assert.match(sequenceInsight(fall), /overtrading or revenge/)

console.log('deepstats OK')
