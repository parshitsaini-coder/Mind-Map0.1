import Fog from './Fog'
import './fxBtn.css'
import { useId, useState, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

// Two "hero" toolbar buttons — Trade Journal (candles) and Strategy Tester
// (lab flask). Same props as the plain IconBtn (label, onClick, active) plus
// kind="trade" | "lab". Motion follows the apple-design rules: feedback on
// press (not release), springs for hover/press, only transform + opacity are
// animated, and reduced-motion turns everything off.

const SPRING = { type: 'spring', stiffness: 520, damping: 26, mass: 0.6 }

function TradeArt() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" className="fx-art">
      <g className="fx-candle" style={{ '--d': '0s' }}>
        <line x1="6" y1="3.5" x2="6" y2="20.5" stroke="#16a34a" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="3.6" y="8" width="4.8" height="8" rx="1.2" fill="#22c55e" />
      </g>
      <g className="fx-candle" style={{ '--d': '0.35s' }}>
        <line x1="12" y1="2.5" x2="12" y2="18.5" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="9.6" y="5.5" width="4.8" height="8" rx="1.2" fill="#ef4444" />
      </g>
      <g className="fx-candle" style={{ '--d': '0.7s' }}>
        <line x1="18" y1="5.5" x2="18" y2="21.5" stroke="#16a34a" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="15.6" y="9.5" width="4.8" height="8.5" rx="1.2" fill="#22c55e" />
      </g>
    </svg>
  )
}

function LabArt() {
  const gid = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" className="fx-art fx-flask">
      <defs>
        <linearGradient id={`fxl${gid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#52525b" />
          <stop offset="1" stopColor="#0a0a0a" />
        </linearGradient>
      </defs>
      <g className="fx-liquid">
        <path
          d="M7.1 15.4 5.3 18.4A1.5 1.5 0 0 0 6.6 20.6h10.8a1.5 1.5 0 0 0 1.3-2.2L16.9 15.4Q14.5 16.7 12 15.4T7.1 15.4Z"
          fill={`url(#fxl${gid})`}
        />
        <circle className="fx-bub" style={{ '--d': '0s' }} cx="10.2" cy="18" r="1" fill="#fff" />
        <circle className="fx-bub" style={{ '--d': '0.7s' }} cx="13.6" cy="18.4" r="0.8" fill="#fff" />
        <circle className="fx-bub" style={{ '--d': '1.4s' }} cx="12" cy="17" r="0.6" fill="#fff" />
      </g>
      <path
        d="M10 3.2v6L4.8 18.3A2 2 0 0 0 6.5 21.2h11a2 2 0 0 0 1.7-2.9L14 9.2v-6M8.8 3.2h6.4"
        fill="none"
        stroke="#0a0a0a"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function FxBtn({ kind = 'trade', label, onClick, active }) {
  const reduce = useReducedMotion()
  const [burst, setBurst] = useState(0)
  const ref = useRef(null)

  return (
    <>
    <motion.button
      ref={ref}
      type="button"
      data-tip={label}
      aria-label={label}
      data-kind={kind}
      data-active={active ? '1' : undefined}
      className="fx-btn"
      onClick={(e) => {
        if (!reduce) setBurst((n) => n + 1)
        onClick?.(e)
      }}
      whileHover={reduce ? undefined : { scale: 1.14, y: -1 }}
      whileTap={reduce ? undefined : { scale: 0.88 }}
      transition={SPRING}
    >
      <span className="fx-glow" aria-hidden="true" />
      {kind === 'lab' ? <LabArt /> : <TradeArt />}
      {burst > 0 && <span key={burst} className="fx-ring" aria-hidden="true" />}
    </motion.button>
    <Fog anchor={ref} />
    </>
  )
}
