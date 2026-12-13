import { rrLadder, combos, prepareTrades, simulate, leaderboard, filterCats, passesFilters, project, DEFAULT_SIM, riskPerTrade, cleanSim, winPayoutR, avgWinR } from '../src/utils/strategySimulation.js'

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
// Reduce-quantity switch: off = no partial close, the whole lot exits at the highest TP reached.
const noRed = cleanSim({ ...sim, tp1: 5, tp2: 10, tp1Share: 40, reduceOn: false })
ok(noRed.reduceOn === false && noRed.tp1Share === 0, 'reduce off -> nothing is split at the 1st TP')
ok(near(winPayoutR(10, noRed).r, 10) && winPayoutR(10, noRed).tp === 2, 'reduce off: reached 2nd TP -> whole lot at 2nd TP')
ok(near(winPayoutR(5, noRed).r, 5) && winPayoutR(5, noRed).tp === 1, 'reduce off: reached only 1st TP -> whole lot at 1st TP (not 0)')
ok(near(winPayoutR(null, noRed).r, 5), 'reduce off: untagged win -> whole lot at 1st TP')
ok(near(winPayoutR(3, noRed).r, 3) && winPayoutR(3, noRed).tp === 0, 'reduce off: below 1st TP closes at its own R')
ok(cleanSim({ ...sim, tp1Share: 40 }).tp1Share === 40 && cleanSim({ ...sim, tp1Share: 40 }).reduceOn === true, 'reduce on (default) keeps the % and old saves still work')
ok(cleanSim({ ...sim, tp2On: false, reduceOn: false }).tp1Share === 100, 'with 2nd TP off the whole lot still closes at 1st TP')
const rOff = simulate(p.trades, { ...sim, tp1: 5, tp2: 10, reduceOn: false })
const wins = rOff.trades.filter((t) => t.pnl > 0).length
ok(rOff.count === p.trades.length && wins === rOff.wins && rOff.trades.every((t) => t.result !== 'win' || t.pnl > 0), 'reduce off: every win pays something')
ok(near(avgWinR({ ...noRed }, 0.5), 7.5) , 'avgWinR with reduce off')

const empty = simulate([], sim)
ok(empty.count === 0 && empty.winRate === null && empty.net === 0, 'empty month')
console.log(fail ? `${fail} FAILED` : 'ALL PASS')
process.exit(fail ? 1 : 0)
