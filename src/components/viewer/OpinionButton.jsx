import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import 'motion-icons-react/style.css'
import { MotionIcon } from 'motion-icons-react'
import { AnimatedNumber } from '../trade-analysis/motionKit'
import { OPINION_COPY } from '../../lib/opinionCopy'
import './OpinionButton.css'

const SPARKS = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2
  return { id: i, dx: Math.cos(a) * (34 + (i % 3) * 10), dy: Math.sin(a) * (20 + (i % 2) * 8) }
})

// Call-to-action under every card of a Public Opinion link.
// No comments yet  -> inviting outlined button with a running light on the border.
// Has comments     -> solid accent button that shows the live count.
export default function OpinionButton({ count = 0, onClick, idx = 0 }) {
  const reduce = useReducedMotion()
  const [rings, setRings] = useState([])
  const live = count > 0

  const fire = (e) => {
    if (!reduce) {
      const r = e.currentTarget.getBoundingClientRect()
      const id = Math.random()
      const x = e.clientX ? e.clientX - r.left : r.width / 2
      const y = e.clientY ? e.clientY - r.top : r.height / 2
      setRings((a) => [...a, { id, x, y, d: Math.max(r.width, r.height) * 2.4 }])
      setTimeout(() => setRings((a) => a.filter((q) => q.id !== id)), 700)
    }
    onClick?.()
  }

  return (
    <motion.button
      type="button"
      data-live={live}
      onClick={fire}
      aria-label={live ? `${count} ${OPINION_COPY.opinions(count)}. ${OPINION_COPY.join}` : OPINION_COPY.cta}
      className="vop-btn"
      initial={reduce ? false : { opacity: 0, y: 10, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26, delay: Math.min(idx, 10) * 0.04 + 0.25 }}
      whileHover={reduce ? undefined : { scale: 1.025 }}
      whileTap={reduce ? undefined : { scale: 0.95 }}
    >
      <span className="vop-beam" aria-hidden />
      <span className="vop-fill" aria-hidden />
      <span className="vop-shine" aria-hidden />

      {/* press ripple */}
      {rings.map((r) => (
        <motion.span
          key={r.id}
          aria-hidden
          className="pointer-events-none absolute z-[2] rounded-full"
          style={{ left: r.x - r.d / 2, top: r.y - r.d / 2, width: r.d, height: r.d, background: live ? 'rgba(255,255,255,0.35)' : 'color-mix(in srgb, var(--ta-accent) 30%, transparent)' }}
          initial={{ scale: 0, opacity: 0.8 }}
          animate={{ scale: 1, opacity: 0 }}
          transition={{ duration: 0.65, ease: 'easeOut' }}
        />
      ))}

      {/* sparkle burst from the centre on press */}
      <AnimatePresence>
        {rings.length > 0 &&
          SPARKS.map((s) => (
            <motion.span
              key={`${rings[rings.length - 1].id}-${s.id}`}
              aria-hidden
              className="pointer-events-none absolute left-1/2 top-1/2 z-[2] h-1.5 w-1.5 rounded-full"
              style={{ background: live ? '#fffcf2' : 'var(--ta-accent)' }}
              initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
              animate={{ x: s.dx, y: s.dy, scale: [0.4, 1.2, 0], opacity: [1, 1, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          ))}
      </AnimatePresence>

      <span className="vop-content">
        <span className="vop-icon"><MotionIcon name="MessagesSquare" size={16} animation={live ? 'heartbeat' : 'pulse'} animationDuration={live ? 1800 : 2800} /></span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={live ? 'live' : 'cta'}
            initial={reduce ? false : { opacity: 0, y: 8, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
            transition={{ duration: 0.22 }}
            className="whitespace-nowrap"
          >
            {live ? (
              <>
                <span className="tabular-nums"><AnimatedNumber value={count} /></span> {OPINION_COPY.opinions(count)}
                <span className="mx-1 opacity-60">·</span>
                {OPINION_COPY.join}
              </>
            ) : (
              OPINION_COPY.cta
            )}
          </motion.span>
        </AnimatePresence>
        <motion.span className="vop-arrow" animate={reduce ? undefined : { x: [0, 3, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut', repeatDelay: 1.2 }}>
          <ArrowRight size={14} strokeWidth={2.5} />
        </motion.span>
      </span>
    </motion.button>
  )
}
