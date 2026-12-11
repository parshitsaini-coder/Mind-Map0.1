import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion'

// Loading screen for shared Strategy links.
//
// Look: a dark trading-desk "terminal at night" — ink black, warm gold light
// (it's a gold / XAUUSD journal), emerald and red candles. One hero moment: a
// candlestick chart that builds itself, candle by candle, while a gold price
// line traces over it and a glowing marker rides the line. Around it: slow
// aurora light, a rotating ring, scanning line, drifting dust, corner brackets.
//
// Performance: every looping effect is transform / opacity only (compositor).
// Nothing is blurred with filter. Reduced-motion users get a calm static layout.
// `ready` = data arrived; the progress runs to 100 % and the parent unmounts
// this component, which plays the exit (scale + fade).

const EASE = [0.23, 1, 0.32, 1]

// Candle centres (x, y of the close). y grows downward, so smaller = higher.
const MID = [120, 112, 118, 100, 106, 92, 98, 84, 90, 74, 80, 66, 70, 56]
const CANDLES = MID.map((y, i) => {
  const x = 24 + i * 20.5
  const prev = i ? MID[i - 1] : y + 6
  const up = y <= prev
  const body = 9 + ((i * 7) % 9)
  const wick = 6 + ((i * 5) % 7)
  return { x, y, up, body, top: y - body / 2, wick }
})
const LINE = CANDLES.map((c, i) => `${i ? 'L' : 'M'}${c.x.toFixed(1)} ${c.y}`).join(' ')

const STAGES = [
  [0, 'Securing connection'],
  [18, 'Fetching the strategy'],
  [42, 'Reading every entry'],
  [66, 'Crunching win rate'],
  [86, 'Polishing the view'],
  [100, 'Ready'],
]
const stageAt = (v) => {
  let k = 0
  for (let i = 0; i < STAGES.length; i++) if (v >= STAGES[i][0]) k = i
  return k
}

const WORD = 'STRATEGY TESTER'.split('')

function Chart({ cycle }) {
  return (
    <svg key={cycle} viewBox="0 0 320 170" className="sl-chart" role="img" aria-label="Chart loading">
      <defs>
        <linearGradient id="slGold" x1="0" x2="1">
          <stop offset="0" stopColor="#f6d27a" />
          <stop offset="1" stopColor="#ffb02e" />
        </linearGradient>
        <linearGradient id="slFade" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffb02e" stopOpacity="0.22" />
          <stop offset="1" stopColor="#ffb02e" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* grid draws itself */}
      {[30, 62, 94, 126, 158].map((y, i) => (
        <line key={y} x1="8" x2="312" y1={y} y2={y} className="sl-grid" style={{ '--i': i }} />
      ))}
      {/* candles grow from their centre, one after another */}
      {CANDLES.map((c, i) => (
        <g key={i} className={`sl-candle ${c.up ? 'is-up' : 'is-down'}`} style={{ '--i': i }}>
          <line x1={c.x} x2={c.x} y1={c.top - c.wick} y2={c.top + c.body + c.wick} />
          <rect x={c.x - 4.2} y={c.top} width="8.4" height={c.body} rx="1.6" />
        </g>
      ))}
      {/* area under the line fades in as the line finishes */}
      <path d={`${LINE} L${CANDLES[CANDLES.length - 1].x} 166 L${CANDLES[0].x} 166 Z`} className="sl-area" fill="url(#slFade)" />
      {/* soft glow stroke + crisp stroke, both trace the same path */}
      <path d={LINE} pathLength="1" className="sl-line sl-line-glow" />
      <path d={LINE} pathLength="1" className="sl-line" stroke="url(#slGold)" />
      {/* marker riding the line */}
      <g className="sl-rider" style={{ offsetPath: `path('${LINE}')` }}>
        <circle r="9" className="sl-rider-halo" />
        <circle r="3.2" className="sl-rider-dot" />
      </g>
    </svg>
  )
}

export default function ShareLoader({ ready = false }) {
  const reduce = useReducedMotion()
  const progress = useMotionValue(0)
  const barScale = useTransform(progress, [0, 100], [0, 1])
  const pctRef = useRef(null)
  const [stage, setStage] = useState(0)
  const [cycle, setCycle] = useState(0)

  // eased fake progress: fast start, crawls toward 90 and waits for the data
  useEffect(() => {
    const c = animate(progress, 90, { duration: reduce ? 0.01 : 7, ease: [0.12, 0.8, 0.2, 1] })
    return () => c.stop()
  }, [progress, reduce])
  useEffect(() => {
    if (!ready) return
    const c = animate(progress, 100, { duration: 0.4, ease: EASE })
    return () => c.stop()
  }, [ready, progress])
  useEffect(
    () =>
      progress.on('change', (v) => {
        if (pctRef.current) pctRef.current.textContent = String(Math.round(v))
        const k = stageAt(v)
        setStage((s) => (s === k ? s : k))
      }),
    [progress]
  )
  // replay the chart build every ~6.4 s while we are still waiting
  useEffect(() => {
    if (reduce) return undefined
    const t = setInterval(() => setCycle((n) => n + 1), 6400)
    return () => clearInterval(t)
  }, [reduce])

  const dust = useMemo(
    () => Array.from({ length: 16 }, (_, i) => ({ left: (i * 37 + 11) % 100, d: 6 + ((i * 13) % 9), delay: -((i * 17) % 11), s: 1 + (i % 3) })),
    []
  )

  return (
    <motion.div
      className={`sl-root ${ready ? 'is-ready' : ''}`}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05, transition: { duration: 0.55, ease: EASE } }}
      role="status"
      aria-live="polite"
      aria-label="Loading shared strategy"
    >
      {/* atmosphere */}
      <div className="sl-aurora sl-a1" />
      <div className="sl-aurora sl-a2" />
      <div className="sl-aurora sl-a3" />
      <div className="sl-gridbg" />
      <div className="sl-scan" />
      <div className="sl-dust" aria-hidden="true">
        {dust.map((p, i) => (
          <i key={i} style={{ left: `${p.left}%`, animationDuration: `${p.d}s`, animationDelay: `${p.delay}s`, '--s': p.s }} />
        ))}
      </div>

      {/* corner HUD */}
      <motion.div className="sl-hud sl-hud-l" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3, duration: 0.5, ease: EASE }}>
        <span className="sl-blink" /> SECURE LINK
      </motion.div>
      <motion.div className="sl-hud sl-hud-r" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4, duration: 0.5, ease: EASE }}>
        READ-ONLY VIEW
      </motion.div>

      <div className="sl-center">
        {/* chart stage */}
        <motion.div className="sl-stage" initial={{ opacity: 0, scale: 0.92, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}>
          <div className="sl-ring" />
          <div className="sl-ring sl-ring-2" />
          <i className="sl-br sl-br-tl" />
          <i className="sl-br sl-br-tr" />
          <i className="sl-br sl-br-bl" />
          <i className="sl-br sl-br-br" />
          <div className="sl-cycle" key={`c${cycle}`}>
            <Chart cycle={cycle} />
          </div>
        </motion.div>

        {/* wordmark: letters rise through a mask, then a gold sheen sweeps */}
        <h1 className="sl-word" aria-label="Strategy Tester">
          {WORD.map((ch, i) => (
            <span key={i} className="sl-wc" aria-hidden="true">
              <span style={{ '--i': i }}>{ch === ' ' ? '\u00A0' : ch}</span>
            </span>
          ))}
        </h1>

        {/* status line */}
        <div className="sl-status">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={stage}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE }}
            >
              {STAGES[stage][1]}
              {stage < STAGES.length - 1 && <b className="sl-dots"><i /><i /><i /></b>}
            </motion.span>
          </AnimatePresence>
        </div>

        {/* progress */}
        <div className="sl-bar" aria-hidden="true">
          <motion.i className="sl-bar-fill" style={{ scaleX: barScale }} />
          <span className="sl-bar-sheen" />
        </div>
        <div className="sl-pct" aria-hidden="true">
          <span ref={pctRef}>0</span>
          <small>%</small>
        </div>
      </div>

      {/* bottom marquee */}
      <div className="sl-marquee" aria-hidden="true">
        <div>
          {[0, 1].map((k) => (
            <span key={k}>
              TABLE <em>◆</em> ANALYSIS <em>◆</em> WIN RATE <em>◆</em> LIVE SYNC <em>◆</em> MONTHLY VIEW <em>◆</em> FILTERS <em>◆</em> CHARTS <em>◆</em>
            </span>
          ))}
        </div>
      </div>
    </motion.div>
  )
}
