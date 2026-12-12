import { useEffect, useState } from 'react'
import './ShareLoader.css'

// Full-screen loading page for ?strategyShare= links.
// Pure SVG + CSS keyframes (no animation library, no WebGL) so it can ship in
// the tiny entry chunk and paint before the viewer's JS has even arrived.
// Time lives at module level, so the Suspense fallback and the in-component
// "loading" state show ONE continuous progress bar / caption sequence.
const T0 = typeof performance !== 'undefined' ? performance.now() : 0
const CAPTIONS = ['Opening strategy', 'Fetching trades', 'Drawing charts', 'Counting wins', 'Almost there']

// candle: [centre x, body bottom, body height, green?]
const CANDLES = [
  [184, 222, 20, 1],
  [209, 214, 24, 0],
  [234, 210, 16, 1],
  [259, 198, 26, 1],
  [284, 190, 22, 0],
  [309, 176, 34, 1],
  [334, 162, 40, 1],
]
const TREND = CANDLES.map(([x, b, h]) => `${x},${b - h - 14}`).join(' ')

export default function ShareLoader() {
  const [elapsed, setElapsed] = useState(() => performance.now() - T0)
  useEffect(() => {
    const id = setInterval(() => setElapsed(performance.now() - T0), 120)
    return () => clearInterval(id)
  }, [])

  const pct = Math.round(94 * (1 - Math.exp(-elapsed / 4200)))
  const cap = Math.floor(elapsed / 1700) % CAPTIONS.length
  const slow = elapsed > 9000

  return (
    <div className="ssl-root" role="status" aria-live="polite" aria-label="Loading shared strategy">
      {/* Sky */}
      <div className="ssl-sun" aria-hidden="true" />
      <Cloud className="ssl-cloud ssl-c1" />
      <Cloud className="ssl-cloud ssl-c2" />
      <Cloud className="ssl-cloud ssl-c3" />
      <div className="ssl-vignette" aria-hidden="true" />

      <div className="ssl-stage">
        <svg className="ssl-svg" viewBox="0 50 420 400" aria-hidden="true">
          <defs>
            <linearGradient id="ssl-shirt" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#60a5fa" />
              <stop offset="1" stopColor="#2563eb" />
            </linearGradient>
            <linearGradient id="ssl-board" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="1" stopColor="#eaf3ff" />
            </linearGradient>
            <radialGradient id="ssl-coin" cx=".35" cy=".3" r=".8">
              <stop offset="0" stopColor="#fff3b0" />
              <stop offset="1" stopColor="#f5b301" />
            </radialGradient>
          </defs>

          {/* floor + shadows */}
          <ellipse cx="210" cy="440" rx="196" ry="13" fill="rgba(255,255,255,.55)" />
          <ellipse className="ssl-shadow" cx="82" cy="438" rx="44" ry="8" fill="rgba(20,33,61,.22)" />

          {/* ── easel + chart board ── */}
          <g stroke="#14213d" strokeWidth="5" strokeLinecap="round" fill="none">
            <path d="M205 250 L186 428" />
            <path d="M322 250 L342 428" />
            <path d="M264 250 L264 410" />
          </g>
          <g className="ssl-board">
            <rect x="150" y="80" width="225" height="172" rx="16" fill="url(#ssl-board)" stroke="#14213d" strokeWidth="5" />
            <rect x="150" y="80" width="225" height="26" rx="14" fill="#dbeafe" stroke="#14213d" strokeWidth="5" />
            <circle cx="166" cy="93" r="4" fill="#ef4444" />
            <circle cx="180" cy="93" r="4" fill="#f59e0b" />
            <circle cx="194" cy="93" r="4" fill="#22c55e" />
            <g stroke="#14213d" strokeOpacity=".12" strokeWidth="1.5">
              <path d="M166 140H360M166 166H360M166 192H360M166 218H360" />
            </g>

            {CANDLES.map(([x, b, h, up], i) => (
              <g key={x} className="ssl-candle" style={{ '--i': i }}>
                <line x1={x} x2={x} y1={b - h - 9} y2={b + 6} stroke="#14213d" strokeWidth="2.4" strokeLinecap="round" />
                <rect x={x - 7.5} y={b - h} width="15" height={h} rx="3.5" fill={up ? '#22c55e' : '#ef4444'} stroke="#14213d" strokeWidth="2.6" />
              </g>
            ))}

            <polyline className="ssl-trend" points={TREND} fill="none" stroke="#2563eb" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />

            <g className="ssl-flag">
              <rect x="308" y="100" width="50" height="22" rx="11" fill="#22c55e" stroke="#14213d" strokeWidth="3" />
              <text x="333" y="116" textAnchor="middle" fontSize="12" fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">TP</text>
            </g>
          </g>

          {/* red force ripple (the signature beat) */}
          <circle className="ssl-ripple" cx="334" cy="140" r="8" fill="none" stroke="#ff3b3b" strokeWidth="5" />
          <circle className="ssl-ripple ssl-ripple2" cx="334" cy="140" r="8" fill="none" stroke="#ff3b3b" strokeWidth="3" />

          {/* coins */}
          {[
            [372, 270, 0],
            [392, 300, 1.1],
            [356, 296, 2.2],
            [128, 120, 1.6],
          ].map(([x, y, d], i) => (
            <g key={i} className="ssl-coin" style={{ '--d': `${d}s` }}>
              <circle cx={x} cy={y} r="11" fill="url(#ssl-coin)" stroke="#14213d" strokeWidth="2.6" />
              <text x={x} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="800" fill="#92400e" fontFamily="system-ui, sans-serif">$</text>
            </g>
          ))}

          {/* ── the trader ── */}
          <g className="ssl-man">
            {/* legs + shoes */}
            <rect x="60" y="364" width="17" height="62" rx="7" fill="#1e3a5f" stroke="#14213d" strokeWidth="4" />
            <rect x="86" y="364" width="17" height="62" rx="7" fill="#1e3a5f" stroke="#14213d" strokeWidth="4" />
            <ellipse cx="66" cy="430" rx="17" ry="8" fill="#fff" stroke="#14213d" strokeWidth="4" />
            <ellipse cx="97" cy="430" rx="17" ry="8" fill="#fff" stroke="#14213d" strokeWidth="4" />

            {/* left arm: waving */}
            <g className="ssl-arm-l">
              <path d="M54 292 L30 250" stroke="#14213d" strokeWidth="19" strokeLinecap="round" />
              <path d="M54 292 L30 250" stroke="#3b82f6" strokeWidth="12" strokeLinecap="round" />
              <circle cx="28" cy="244" r="10" fill="#ffd2a8" stroke="#14213d" strokeWidth="4" />
            </g>

            {/* torso */}
            <rect x="48" y="266" width="68" height="106" rx="24" fill="url(#ssl-shirt)" stroke="#14213d" strokeWidth="4.5" />
            <path d="M82 270 L70 284 L82 292 L94 284 Z" fill="#fff" stroke="#14213d" strokeWidth="3" strokeLinejoin="round" />
            <path d="M82 292 L76 312 L82 336 L88 312 Z" fill="#ef4444" stroke="#14213d" strokeWidth="3" strokeLinejoin="round" />

            {/* right arm: pointing at the chart */}
            <g className="ssl-arm-r">
              <path d="M110 292 L148 262" stroke="#14213d" strokeWidth="19" strokeLinecap="round" />
              <path d="M110 292 L148 262" stroke="#3b82f6" strokeWidth="12" strokeLinecap="round" />
              <path d="M148 262 L206 206" stroke="#14213d" strokeWidth="7" strokeLinecap="round" />
              <path d="M148 262 L206 206" stroke="#d97706" strokeWidth="3.4" strokeLinecap="round" />
              <circle cx="206" cy="206" r="4.4" fill="#ef4444" stroke="#14213d" strokeWidth="2" />
              <circle cx="150" cy="260" r="10" fill="#ffd2a8" stroke="#14213d" strokeWidth="4" />
            </g>

            {/* head */}
            <g className="ssl-head">
              <rect x="72" y="248" width="20" height="22" rx="8" fill="#f5b98c" stroke="#14213d" strokeWidth="4" />
              <circle cx="38" cy="214" r="9" fill="#ffd2a8" stroke="#14213d" strokeWidth="4" />
              <circle cx="126" cy="214" r="9" fill="#ffd2a8" stroke="#14213d" strokeWidth="4" />
              <circle cx="82" cy="212" r="46" fill="#ffd2a8" stroke="#14213d" strokeWidth="4.5" />
              {/* hair */}
              <path d="M36 204 C32 160 66 150 86 158 C112 150 134 176 128 204 C118 184 102 178 82 180 C62 180 46 186 36 204 Z" fill="#2b1b17" stroke="#14213d" strokeWidth="4" strokeLinejoin="round" />
              {/* brows */}
              <g className="ssl-brows" stroke="#14213d" strokeWidth="4" strokeLinecap="round" fill="none">
                <path d="M56 194 Q66 188 76 194" />
                <path d="M92 194 Q102 188 112 194" />
              </g>
              {/* eyes */}
              <g className="ssl-eyes">
                <ellipse cx="66" cy="212" rx="11" ry="13" fill="#fff" stroke="#14213d" strokeWidth="3.4" />
                <ellipse cx="102" cy="212" rx="11" ry="13" fill="#fff" stroke="#14213d" strokeWidth="3.4" />
                <g className="ssl-pupils">
                  <circle cx="68" cy="214" r="5.6" fill="#14213d" />
                  <circle cx="104" cy="214" r="5.6" fill="#14213d" />
                  <circle cx="70" cy="211.5" r="1.9" fill="#fff" />
                  <circle cx="106" cy="211.5" r="1.9" fill="#fff" />
                </g>
              </g>
              {/* cheeks + mouth */}
              <circle cx="52" cy="234" r="7" fill="#ff8a8a" opacity=".5" />
              <circle cx="116" cy="234" r="7" fill="#ff8a8a" opacity=".5" />
              <g className="ssl-mouth">
                <path d="M70 236 Q84 262 98 236 Z" fill="#7f1d1d" stroke="#14213d" strokeWidth="3.4" strokeLinejoin="round" />
                <path d="M74 244 Q84 252 94 244 Q84 248 74 244 Z" fill="#fb7185" />
              </g>
            </g>
          </g>
        </svg>

        <p key={cap} className="ssl-caption">{CAPTIONS[cap]}</p>

        <div className="ssl-bar" aria-hidden="true">
          <div className="ssl-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="ssl-meta" aria-hidden="true">
          <span>{slow ? 'Slow network, still loading…' : 'Loading shared strategy'}</span>
          <b>{pct}%</b>
        </div>
      </div>
    </div>
  )
}

function Cloud({ className }) {
  return (
    <svg className={className} viewBox="0 0 160 70" aria-hidden="true">
      <path d="M26 62 C6 62 4 38 24 36 C24 14 52 8 64 24 C72 6 104 8 108 30 C130 24 148 40 138 56 C136 61 130 62 126 62 Z" fill="#fff" stroke="#14213d" strokeOpacity=".18" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  )
}
