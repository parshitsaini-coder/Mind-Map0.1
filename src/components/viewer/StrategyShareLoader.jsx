import { useEffect, useRef, useState } from 'react'
import './StrategyShareLoader.css'

// Cartoon "Zack D. Films / stick-figure" style loader for ?strategyShare=…
// Pure SVG + CSS (no three.js) so the loader itself costs ~0 KB of bundle and
// starts animating on the very first frame. One 3.6 s loop: candles build up,
// a slow-mo wind-up, the big green candle SLAMS, red force ripple + sparks +
// camera shake, the trader cheers, gold coin spins. 1–3 word captions cycle.

const CAPTIONS = ['Loading strategy', 'Fetching trades', 'Crunching stats', 'Win rate…', 'Almost there!']
const MIN_MS = 1400 // at least one full "impact" beat, so it never just flashes
const EXIT_MS = 520
const REVEAL_MS = 750 // extra beat so a name that arrived with the data is actually seen

export default function StrategyShareLoader({ done = false, name, onGone }) {
  const [cap, setCap] = useState(0)
  const [pct, setPct] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const start = useRef(0)
  const doneAt = useRef(null)
  const firstName = useRef(name || null)
  const goneRef = useRef(onGone)
  const nameRef = useRef(name)
  useEffect(() => { nameRef.current = name })
  useEffect(() => { goneRef.current = onGone })

  // Captions: one beat every 1.8 s, in step with the impact.
  useEffect(() => {
    const t = setInterval(() => setCap((c) => (c + 1) % CAPTIONS.length), 1800)
    return () => clearInterval(t)
  }, [])

  // Progress: eases toward 92 % while loading, runs to 100 % once done.
  useEffect(() => {
    if (!start.current) start.current = performance.now()
    let raf
    const tick = (now) => {
      const t = (now - start.current) / 1000
      let p = 92 * (1 - Math.exp(-t / 1.4))
      if (done) {
        if (doneAt.current == null) {
          // Name only showed up with the data → give it a moment on screen.
          const late = !!nameRef.current && nameRef.current !== firstName.current
          doneAt.current = Math.max(now + (late ? REVEAL_MS : 0), start.current + MIN_MS)
        }
        if (now >= doneAt.current) p = Math.min(100, p + ((now - doneAt.current) / 260) * 100)
      }
      setPct(p)
      if (p < 100) raf = requestAnimationFrame(tick)
      else setLeaving(true)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [done])

  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => goneRef.current?.(), EXIT_MS)
    return () => clearTimeout(t)
  }, [leaving])

  return (
    <div className={`zl-root${leaving ? ' zl-leaving' : ''}`} role="status" aria-live="polite" aria-label="Loading shared strategy">
      <div className="zl-cloud zl-c1" />
      <div className="zl-cloud zl-c2" />
      <div className="zl-cloud zl-c3" />

      <div className={`zl-chip${name ? '' : ' zl-chip-wait'}`} key={name || '_'} title={name || undefined}>
        <span className="zl-dot" />
        {name ? <span className="zl-name">{name}</span> : <span className="zl-skel">Opening strategy…</span>}
      </div>

      <div className="zl-stage">
        <svg className="zl-svg" viewBox="0 0 400 260" aria-hidden="true">
          <g className="zl-cam">
            {/* floor */}
            <ellipse cx="200" cy="236" rx="190" ry="16" fill="#9fd36b" stroke="#16181d" strokeWidth="4" />

            {/* chart platform + candles */}
            <rect x="182" y="208" width="196" height="14" rx="7" fill="#2b2f3a" stroke="#16181d" strokeWidth="4" />
            <Candle x={204} h={40} up cls="zl-k1" />
            <Candle x={234} h={58} cls="zl-k2" />
            <Candle x={264} h={50} up cls="zl-k3" />
            <Candle x={294} h={76} up cls="zl-k4" />
            <Candle x={344} h={132} w={28} up cls="zl-hero" />

            {/* impact FX at hero top */}
            <g transform="translate(344 74)">
              <circle className="zl-ripple" r="18" />
              <circle className="zl-ripple zl-r2" r="18" />
              {[0, 50, 110, 170, 230, 300].map((a) => (
                <g key={a} transform={`rotate(${a})`}>
                  <line className="zl-spark" x1="22" y1="0" x2="36" y2="0" />
                </g>
              ))}
            </g>

            {/* trader */}
            <g transform="translate(112 0)">
              <ellipse className="zl-shadow" cx="0" cy="232" rx="32" ry="6" fill="#16181d" opacity=".22" />
              <g className="zl-body">
                <path d="M0 180 L-14 228 M0 180 L14 228" stroke="#16181d" strokeWidth="7" strokeLinecap="round" fill="none" />
                <path d="M-14 128 L-34 156 L-28 176" stroke="#16181d" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <rect x="-17" y="116" width="34" height="68" rx="15" fill="#ff6b4a" stroke="#16181d" strokeWidth="5" />
                <path className="zl-arm" d="M14 128 L42 142 L64 126" stroke="#16181d" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <g className="zl-head">
                  <circle cx="0" cy="84" r="32" fill="#fff" stroke="#16181d" strokeWidth="5" />
                  <ellipse className="zl-eye" cx="-10" cy="80" rx="4" ry="6" fill="#16181d" />
                  <ellipse className="zl-eye" cx="12" cy="80" rx="4" ry="6" fill="#16181d" />
                  <path className="zl-smile" d="M-10 96 Q1 106 12 96" stroke="#16181d" strokeWidth="4" strokeLinecap="round" fill="none" />
                  <ellipse className="zl-wow" cx="1" cy="100" rx="7" ry="8" fill="#16181d" />
                </g>
              </g>
              <g className="zl-coin">
                <circle cx="0" cy="22" r="15" fill="#f5b301" stroke="#16181d" strokeWidth="4" />
                <text x="0" y="27" textAnchor="middle" fontSize="13" fontWeight="900" fill="#16181d">Au</text>
              </g>
            </g>
          </g>
        </svg>
      </div>

      <div className="zl-caption" key={done ? 'ready' : cap}>{done ? 'Ready!' : CAPTIONS[cap]}</div>

      <div className="zl-bar" aria-hidden="true">
        <div className="zl-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="zl-pct">{Math.round(pct)}%</div>

      <div className="zl-vignette" />
    </div>
  )
}

function Candle({ x, h, w = 18, up = false, cls }) {
  const base = 208
  return (
    <g className={`zl-candle ${cls}`}>
      <line x1={x} y1={base - h - 10} x2={x} y2={base} stroke="#16181d" strokeWidth="4" strokeLinecap="round" />
      <rect x={x - w / 2} y={base - h} width={w} height={h} rx="4" fill={up ? '#2ecc71' : '#ff4d4d'} stroke="#16181d" strokeWidth="4" />
    </g>
  )
}
