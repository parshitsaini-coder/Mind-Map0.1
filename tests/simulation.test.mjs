import { rrLadder, combos, prepareTrades, simulate, leaderboard, filterCats, passesFilters, project, DEFAULT_SIM, riskPerTrade, positionsOf, cleanSim, winPayoutR, avgWinR, rankCats } from '../src/utils/strategySimulation.js'

let fail = 0
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m) } else console.log('ok  ', m) }
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e

const strategy = { id: 's', fields: [
  { id: 'bs', type: 'buysell', label: 'Buy/Sell' },
  { id: 'sl', type: 'sltarget', label: 'SL / Target' },
  { id: 'rr', type: 'select', label: 'RRR', options: [{ id: 'a', label: '1:5' }, { id: 'b', label: '1:10' }, { id: 'c', label: '1:20 +' }] },
  { id: 'se', type: 'select', label: 'Session', options: [{ id: 'ln', label: 'London' }, { id: 'ny', label: 'New York' }] },
] }
const e = (d, bs, sl, rr, se) => ({ rk: `2026-12-${d}`, row: { bs, sl, rr, se } })
const items = [
  e('01', 'buy', 'target', 'a', 'ln'),   // reaches 1:5   -> TP1 only
  e('02', 'sell', 'target', 'b', 'ny'),  // reaches 1:10  -> TP1+TP2
  e('03', 'buy', 'sl', null, 'ln'),      // loss
  e('04', 'sell', 'sl', null, 'ny'),     // loss
  { rk: '2026-12-04#x', row: { bs: 'buy', sl: 'target', rr: null, se: 'ln' } }, // untagged win -> TP1 only
]
const p = prepareTrades(strategy, items)
ok(p.trades.length === 5 && p.useSl, 'five trades, SL/Target decides')
ok(p.trades[0].reached === 5 && p.trades[1].reached === 10 && p.trades[2].reached == null, 'RRR read from select labels')

const sim = { ...DEFAULT_SIM, capital: 1000, lot: 0.1, pipValue: 10, slPips: 20, tp1: 5, tp2: 10, tp1Share: 50 }
ok(riskPerTrade(sim) === 20, 'risk = 0.1 x 20 x 10 = $20')
const r = simulate(p.trades, sim)
// wins: 0.5*5=2.5R=50 ; 0.5*5+0.5*10=7.5R=150 ; untagged 2.5R=50 => 250 ; losses -40
ok(near(r.net, 210), `net 210 (got ${r.net})`)
ok(r.wins === 3 && r.losses === 2 && near(r.winRate, 60), 'win rate 60%')
ok(r.tp1Hits === 3 && r.tp2Hits === 1, 'tp hits')
ok(near(r.profitFactor, 250 / 40), 'profit factor')
ok(near(r.endBalance, 1210), 'end balance')
ok(near(r.maxDD, 40) && near(r.maxDDPct, (40 / 1200) * 100, 1e-6), `max drawdown (got ${r.maxDD}, ${r.maxDDPct})`)
ok(r.days.length === 4 && r.best.date === '2026-12-02', 'days & best day')

const cats = filterCats(strategy)
ok(cats.every((c) => c.type !== 'sltarget'), 'SL/Target not a filter')
const buyOnly = p.trades.filter((t) => passesFilters(t.row, cats, { bs: ['buy'] }))
ok(buyOnly.length === 3, 'filter buy')
const both = p.trades.filter((t) => passesFilters(t.row, cats, { bs: ['buy'], se: ['ny'] }))
ok(both.length === 0, 'AND across fields')
const lb = leaderboard(p.trades, cats, sim)
ok(lb.find((x) => x.label === 'London').count === 3, 'leaderboard counts')

const cb = combos(p.trades, cats, sim, 2)
ok(cb.length > 0 && cb.every((c) => c.count >= 2 && c.parts[0].fieldId !== c.parts[1].fieldId), 'combos across different fields')
const lad = rrLadder(p.trades, sim)
ok(lad.length === 10 && lad[0].rr === 1 && lad[9].rr === 10, 'ladder 1..10')
// 1:1: reached 5>=1 -> +1R=20; 10 -> 20; untagged 20; losses -40 => 20
ok(near(lad[0].net, 20), `ladder 1:1 net (got ${lad[0].net})`)
// 1:10: reached 5<10 -> 5R=100; 10 -> 200; untagged 10R=200; -40 => 460
ok(near(lad[9].net, 460), `ladder 1:10 net (got ${lad[9].net})`)
const off = simulate(p.trades, { ...sim, tp2On: false })
// 2nd TP off: whole position closes at 1st TP (1:5). reached 5->5R=100, 10->100, untagged->100 ; -40 => 260
ok(near(off.net, 260) && off.tp2Hits === 0, `2nd TP off closes everything at 1st TP (got ${off.net})`)
const q100 = simulate(p.trades, { ...sim, tp1Share: 100 })
ok(near(q100.net, 260), 'reduce 100% at 1st TP equals TP2 off')
const lowTp = simulate(p.trades, { ...sim, tp1: 12, tp2: 15 })
// reached 5 < tp1 -> whole position at 5R=100 ; reached 10 < 12 -> 10R=200 ; untagged 0.5*12=6R=120 ; -40
ok(near(lowTp.net, 380), `below-TP1 closes at tagged R (got ${lowTp.net})`)

const blow = simulate(p.trades.filter((t) => t.result === 'loss'), { ...sim, capital: 30, lot: 1 })
ok(blow.blown && blow.endBalance === 0 && blow.net === -30, `account cannot go negative (got ${blow.endBalance})`)

const pr = project({ ...sim, manualWin: 50 }, 0.5, 100)
ok(pr.p50.length === 101 && pr.p10[100] <= pr.p50[100] && pr.p50[100] <= pr.p90[100], 'projection bands ordered')
ok(near(pr.expected, 100 * (0.5 * pr.winPnl + 0.5 * pr.lossPnl)), 'expected value')
const be = project({ ...sim, manualWin: 50 }, 0.5, 10).breakEvenWin
ok(be > 0 && be < 100, 'break-even win % sane')
// Reduce-quantity switch: off = quantity never reduced, each TP hit pays on the full lot and they add up.
const noRed = cleanSim({ ...sim, tp1: 5, tp2: 10, tp1Share: 40, reduceOn: false })
ok(noRed.reduceOn === false && noRed.tp1Share === 0, 'reduce off -> nothing is split at the 1st TP')
ok(near(winPayoutR(10, noRed).r, 15) && winPayoutR(10, noRed).tp === 2, 'reduce off: both TPs hit -> 1st TP R + 2nd TP R (5 + 10)')
ok(near(winPayoutR(5, noRed).r, 5) && winPayoutR(5, noRed).tp === 1, 'reduce off: only 1st TP hit -> 1st TP R on the full lot')
ok(near(winPayoutR(null, noRed).r, 5), 'reduce off: untagged win -> 1st TP')
ok(near(winPayoutR(3, noRed).r, 3) && winPayoutR(3, noRed).tp === 0, 'reduce off: below 1st TP closes at its own R')
const ex = cleanSim({ ...DEFAULT_SIM, capital: 100, lot: 0.01, slPips: 20, pipValue: 10, tp1: 1, tp2: 5, reduceOn: false })
ok(near(winPayoutR(5, ex).r * riskPerTrade(ex), 12), 'reduce off: $2 risk, 1:1 + 1:5 -> $12')
ok(cleanSim({ ...sim, tp1Share: 40 }).tp1Share === 40 && cleanSim({ ...sim, tp1Share: 40 }).reduceOn === true, 'reduce on (default) keeps the % and old saves still work')
ok(cleanSim({ ...sim, tp2On: false, reduceOn: false }).tp1Share === 100, 'with 2nd TP off the whole lot still closes at 1st TP')
const rOff = simulate(p.trades, { ...sim, tp1: 5, tp2: 10, reduceOn: false })
ok(rOff.count === p.trades.length && rOff.trades.every((t) => t.result !== 'win' || t.pnl > 0), 'reduce off: every win pays something')
ok(near(avgWinR({ ...noRed }, 0.5), 10), 'avgWinR with reduce off (half reach 2nd TP: 0.5*15 + 0.5*5)')

// Reduce off + 2nd TP on = two full-lot trades: a stop-out loses BOTH (2R), a single position loses 1R.
const two = { ...ex, tp2On: true, reduceOn: false }
ok(positionsOf(two) === 2 && positionsOf({ ...ex, reduceOn: true }) === 1 && positionsOf({ ...two, tp2On: false }) === 1, 'positionsOf: 2 only with 2nd TP on and reduce off')
const lossOnly = p.trades.filter((t) => t.result === 'loss')
const l2 = simulate(lossOnly, two)
ok(lossOnly.length > 0 && l2.trades.every((t) => near(t.pnl, -4) && t.r === -2), 'reduce off: SL with $2 risk loses $4 (both trades)')
const l1 = simulate(lossOnly, { ...two, reduceOn: true })
ok(l1.trades.every((t) => near(t.pnl, -2) && t.r === -1), 'reduce on: SL still loses $2 (one position)')
const fee2 = simulate(lossOnly, { ...two, commission: 1 })
ok(near(fee2.trades[0].pnl, -4 - 0.02), 'reduce off: commission is paid on both trades')

// Best filters must not rank by RRR (it is an outcome, so 1:20+ would always look like 100% wins).
const rc = rankCats(strategy)
ok(!rc.some((c) => c.fieldId === 'rr') && rc.some((c) => c.fieldId === 'se'), 'rankCats drops the RRR field, keeps the others')
ok(!leaderboard(p.trades, rc, sim).some((r) => r.fieldId === 'rr'), 'leaderboard has no RRR rows')
ok(!combos(p.trades, rc, sim, 1).some((c) => JSON.stringify(c).includes('\"rr\"')), 'combinations have no RRR filter')

const empty = simulate([], sim)
ok(empty.count === 0 && empty.winRate === null && empty.net === 0, 'empty month')
console.log(fail ? `${fail} FAILED` : 'ALL PASS')
process.exit(fail ? 1 : 0)
