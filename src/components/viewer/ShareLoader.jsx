import { memo, useEffect, useRef, useState } from 'react'
import './ShareLoader.css'

// Full-screen loading page for ?strategyShare= links.
//
// True CSS 3D (perspective + preserve-3d): a spinning gold $ coin with real
// thickness, a ring of glass trading chips orbiting it, a moving perspective
// grid floor, money rain, a rising chart line and a ticker tape. No animation
// or 3D library — it lives in the tiny entry chunk and paints immediately.
//
// Gate: while data loads the bar creeps towards ~94 %. When `done` turns true it
// runs to 100 %, fires a burst, fades out, and ONLY THEN calls `onDone` — so the
// table window is never shown half-loaded.
const T0 = typeof performance !== 'undefined' ? performance.now() : 0
const creep = (ms) => 94 * (1 - Math.exp(-ms / 4200))
const STAGES = ['Connecting', 'Fetching trades', 'Building table', 'Crunching win rate']

const CHIPS = [
  { k: '$', c: '#ffd84d' },
  { k: 'TP', c: '#ffffff' },
  { k: 'candle', c: '#ffffff' },
  { k: '%', c: '#ffffff' },
  { k: 'SL', c: '#ffffff' },
  { k: 'R:R', c: '#ffffff' },
  { k: '↗', c: '#ffffff' },
  { k: 'XAU', c: '#ffd84d' },
]
const RAIN = ['$', '$', '%', '▲', '$', '€', 'Au', '$', '▲', '%', '$', '¥', '$', '▲', '%', '$', 'Au', '$']
// Dollar notes drifting right → left: [top %, size, seconds, delay, tilt°, flutter s]
const NOTES = [
  [10, 1.0, 17, 0, -12, 3.1], [24, 0.7, 24, -9, 8, 3.8], [38, 1.25, 15, -4, -6, 2.8], [52, 0.8, 22, -14, 14, 3.4],
  [66, 1.1, 18, -7, -16, 3.0], [78, 0.65, 26, -19, 6, 4.0], [17, 0.9, 20, -16, 10, 3.5], [45, 0.6, 28, -22, -9, 4.2],
  [60, 1.4, 14, -2, 12, 2.7], [86, 0.85, 21, -11, -5, 3.3],
]
// Background candlestick series (deterministic, loops seamlessly: last close == first open).
const N_C = 46, STEP = 24, VB_W = N_C * STEP, VB_H = 200
const CANDLE_DATA = (() => {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const moves = Array.from({ length: N_C }, () => (rnd() - 0.46) * 14)
  const drift = moves.reduce((a, b) => a + b, 0) / N_C
  let p = 100
  const raw = moves.map((m) => {
    const o = p, c = p + (m - drift)
    p = c
    return { o, c, h: Math.max(o, c) + rnd() * 6, l: Math.min(o, c) - rnd() * 6 }
  })
  const lo = Math.min(...raw.map((r) => r.l)), hi = Math.max(...raw.map((r) => r.h))
  const y = (v) => 16 + (1 - (v - lo) / (hi - lo)) * (VB_H - 32)
  return raw.map((r, i) => ({ x: i * STEP + STEP / 2, up: r.c >= r.o, top: y(Math.max(r.o, r.c)), bot: y(Math.min(r.o, r.c)), hi: y(r.h), lo: y(r.l), flick: i % 4 === 1 }))
})()

function CandleStrip() {
  return (
    <svg className="ssl-cstrip" viewBox={`0 0 ${VB_W} ${VB_H}`} style={{ aspectRatio: `${VB_W} / ${VB_H}` }}>
      {CANDLE_DATA.map((c, i) => (
        <g key={i} className={c.flick ? 'ssl-cflick' : undefined} style={c.flick ? { animationDelay: `${-(i % 7) * 0.45}s` } : undefined}>
          <line x1={c.x} x2={c.x} y1={c.hi} y2={c.lo} stroke={c.up ? '#b8860b' : '#3a3a3e'} strokeWidth="2.2" strokeLinecap="round" />
          <rect x={c.x - 6.5} y={c.top} width="13" height={Math.max(4, c.bot - c.top)} rx="2.4" fill={c.up ? '#f5c518' : '#4a4a4f'} stroke={c.up ? '#b8860b' : '#2b2b2b'} strokeWidth="1.6" />
        </g>
      ))}
    </svg>
  )
}

const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2
  return { dx: Math.round(Math.cos(a) * 190), dy: Math.round(Math.sin(a) * 120) }
})
const TICKER = [
  ['XAUUSD', '▲', '#b8860b'], ['TP', '✓', '#2b2b2b'], ['R:R 1:5', '', '#2b2b2b'], ['WIN RATE', '▲', '#b8860b'],
  ['$ PROFIT', '▲', '#b8860b'], ['SL', '▼', '#2b2b2b'], ['SESSION', 'LONDON', '#2b2b2b'], ['STRATEGY', 'TESTER', '#b8860b'],
]

function Candle() {
  return (
    <svg viewBox="0 0 40 40" width="26" height="26" aria-hidden="true">
      <g strokeLinecap="round" strokeWidth="2.6">
        <path d="M11 6v28" stroke="#ffffff" /><rect x="7" y="13" width="8" height="12" rx="2" fill="#ffffff" stroke="none" />
        <path d="M22 9v26" stroke="#ffd84d" /><rect x="18" y="16" width="8" height="13" rx="2" fill="#ffd84d" stroke="none" />
        <path d="M33 3v26" stroke="#ffd84d" /><rect x="29" y="8" width="8" height="14" rx="2" fill="#ffd84d" stroke="none" />
      </g>
    </svg>
  )
}

// Everything that never changes lives here, so the 16 fps percent counter never re-renders it.
const Scene = memo(function Scene() {
  return (
    <>
      <div className="ssl-floor" aria-hidden="true"><div className="ssl-floor-grid" /></div>
      <div className="ssl-candles" aria-hidden="true">
        <div className="ssl-candles-track"><CandleStrip /><CandleStrip /><CandleStrip /></div>
        <div className="ssl-priceline" />
        <div className="ssl-live"><i />LIVE</div>
      </div>
      <svg className="ssl-chartline" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="ssl-lg" x1="0" x2="1">
            <stop offset="0" stopColor="#d4a017" stopOpacity="0" />
            <stop offset=".5" stopColor="#d4a017" />
            <stop offset="1" stopColor="#8a6b1a" />
          </linearGradient>
        </defs>
        <polyline pathLength="1" points="0,260 90,240 160,250 240,200 320,215 400,160 480,175 560,110 640,130 720,70 800,90 880,30 1000,10" fill="none" stroke="url(#ssl-lg)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <div className="ssl-notes" aria-hidden="true">
        {NOTES.map(([y, s, d, del, r, f], i) => (
          <div key={i} className="ssl-note" style={{ '--y': `${y}%`, '--s': s, '--dur': `${d}s`, '--del': `${del}s`, '--r': `${r}deg`, '--f': `${f}s` }}>
            <div className="ssl-note-in">
              <em>100</em><b>$</b><em>100</em>
            </div>
          </div>
        ))}
      </div>
      <div className="ssl-rain" aria-hidden="true">
        {RAIN.map((g, i) => (
          <i key={i} style={{ '--x': `${(i * 37 + 8) % 100}%`, '--dur': `${8 + ((i * 7) % 6)}s`, '--del': `${-((i * 1.7) % 11)}s`, '--s': `${15 + ((i * 5) % 17)}px`, '--b': i % 3 === 0 ? '1.5px' : '0px' }}>{g}</i>
        ))}
      </div>

      <div className="ssl-scene" aria-hidden="true">
        <div className="ssl-aura" />
        <div className="ssl-pad"><span /><span /><span /></div>

        <div className="ssl-orbit">
          <div className="ssl-orbit-ring" />
          <div className="ssl-orbit-spin">
            {CHIPS.map((c, i) => (
              <div key={c.k} className="ssl-chip" style={{ '--a': `${i * 45}deg`, '--col': c.c }}>
                <div className="ssl-chip-in">
                  <div className="ssl-chip-card">{c.k === 'candle' ? <Candle /> : c.k}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="ssl-coin-wrap">
          <div className="ssl-coin">
            {Array.from({ length: 9 }, (_, i) => <b key={i} className="ssl-slice" style={{ transform: `translateZ(${(i - 4) * 2}px)` }} />)}
            <div className="ssl-face ssl-front"><span>$</span></div>
            <div className="ssl-face ssl-back"><span>Au</span></div>
          </div>
        </div>

        {SPARKS.map((s, i) => <u key={i} className="ssl-spark" style={{ '--dx': `${s.dx}px`, '--dy': `${s.dy}px` }} />)}
      </div>
    </>
  )
})

const Ticker = memo(function Ticker() {
  const row = TICKER.map(([a, b, c], i) => (
    <span key={i} className="ssl-tk"><b style={{ color: c }}>{a}</b> <em style={{ color: c }}>{b}</em></span>
  ))
  return (
    <div className="ssl-ticker" aria-hidden="true">
      <div className="ssl-ticker-track">{row}{row}{row}{row}</div>
    </div>
  )
})

export default function ShareLoader({ done = false, onDone }) {
  const [pct, setPct] = useState(() => creep(performance.now() - T0))
  const [slow, setSlow] = useState(false)
  const [burst, setBurst] = useState(false)
  const [exit, setExit] = useState(false)
  const doneRef = useRef(done)
  const onDoneRef = useRef(onDone)
  doneRef.current = done
  onDoneRef.current = onDone

  useEffect(() => {
    const id = setInterval(() => {
      const el = performance.now() - T0
      if (el > 9000) setSlow(true)
      setPct((prev) => {
        if (doneRef.current) return prev >= 99.4 ? 100 : Math.min(100, prev + Math.max(1.3, (100 - prev) * 0.24))
        return prev + (creep(el) - prev) * 0.16
      })
    }, 60)
    return () => clearInterval(id)
  }, [])

  // Runs once when the bar reaches 100 %. The timers must NOT be cleared by the re-render
  // that `setBurst` causes, so they are tracked in a ref and only cleared on unmount.
  const finishing = useRef(null)
  useEffect(() => {
    if (pct < 100 || finishing.current) return
    setBurst(true)
    finishing.current = [setTimeout(() => setExit(true), 650), setTimeout(() => onDoneRef.current?.(), 1150)]
  }, [pct])
  useEffect(() => () => finishing.current?.forEach(clearTimeout), [])

  const shown = Math.min(100, Math.round(pct))
  const stage = burst ? 'Ready' : STAGES[Math.min(STAGES.length - 1, Math.floor(shown / 25))]

  return (
    <div className={`ssl-root${burst ? ' ssl-burst' : ''}${exit ? ' ssl-exit' : ''}`} role="status" aria-live="polite" aria-label="Loading shared strategy">
      <Scene />
      <div className="ssl-center">
        <p className="ssl-eyebrow">Strategy Tester · Shared</p>
        <p key={stage} className="ssl-caption">{stage}</p>
        <div className="ssl-pct" aria-hidden="true">{shown}<small>%</small></div>
        <div className="ssl-bar" aria-hidden="true"><div className="ssl-bar-fill" style={{ transform: `scaleX(${shown / 100})` }} /></div>
        <p className="ssl-hint" aria-hidden="true">{slow && !burst ? 'Slow network, still loading…' : burst ? 'Opening your strategy' : 'Loading trades, charts and win rate'}</p>
      </div>
      <Ticker />
    </div>
  )
}
