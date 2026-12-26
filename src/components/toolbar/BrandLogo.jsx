import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Brain } from 'lucide-react'

// Fog puffs that fall from the logo: [left %, size px, seconds, delay, drift px]
const PUFFS = [
  [8, 34, 3.6, 0, -8],
  [28, 46, 4.4, 1.1, 6],
  [48, 40, 3.9, 2.3, -4],
  [68, 50, 4.8, 0.6, 9],
  [88, 32, 4.1, 1.8, 7],
  [40, 28, 3.3, 3, -10],
]

const CSS = `
.brand{position:relative;isolation:isolate;overflow:hidden;align-items:center;gap:6px;height:28px;padding:0 12px 0 3px;border-radius:999px;background:linear-gradient(135deg,#050505,#242423);color:#fffcf2;box-shadow:0 6px 16px -4px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.14)}
.brand::after{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.28) 50%,transparent 65%);transform:translateX(-120%);animation:brand-shine 4.5s cubic-bezier(.23,1,.32,1) infinite;pointer-events:none}
.brand-orb{position:relative;display:flex;width:22px;height:22px;align-items:center;justify-content:center;border-radius:999px;background:var(--color-accent);color:#111}
.brand-orb::before{content:'';position:absolute;inset:-2px;border-radius:999px;border:1.5px solid transparent;border-top-color:#fffcf2;border-right-color:rgba(255,252,242,.35);animation:brand-spin 2.8s linear infinite}
.brand-fog{position:fixed;z-index:30;pointer-events:none;height:90px}
.brand-puff{position:absolute;top:-10px;border-radius:999px;background:radial-gradient(circle,rgba(0,0,0,.55) 0%,rgba(0,0,0,.26) 40%,transparent 70%);filter:blur(5px);opacity:0;animation:brand-fall linear infinite;will-change:transform,opacity}
@keyframes brand-shine{0%,60%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
@keyframes brand-spin{to{transform:rotate(360deg)}}
@keyframes brand-fall{0%{opacity:0;transform:translate(0,-8px) scale(.5)}20%{opacity:.85}100%{opacity:0;transform:translate(var(--drift),56px) scale(1.5)}}
@media (prefers-reduced-motion:reduce){.brand::after,.brand-orb::before{animation:none}.brand-puff{animation:none;opacity:.25}}
`

export default function BrandLogo({ onClick }) {
  const ref = useRef(null)
  const [box, setBox] = useState(null)
  const calm = useReducedMotion()

  // The fog is drawn outside the toolbar so the toolbar can't clip it.
  useEffect(() => {
    const place = () => {
      const r = ref.current?.getBoundingClientRect()
      setBox(r && r.width ? { left: r.left, top: r.bottom - 6, width: r.width } : null)
    }
    place()
    const watch = new ResizeObserver(place)
    watch.observe(ref.current)
    watch.observe(document.documentElement)
    window.addEventListener('scroll', place, true)
    return () => {
      watch.disconnect()
      window.removeEventListener('scroll', place, true)
    }
  }, [])

  return (
    <>
      <style>{CSS}</style>
      <motion.button
        ref={ref}
        type="button"
        onClick={onClick}
        title="Home — choose a workspace"
        aria-label="MindMap — home"
        className="brand hidden shrink-0 sm:flex"
        initial={calm ? false : { opacity: 0, x: -14, scale: 0.9 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        whileHover="hover"
        whileTap={{ scale: 0.95 }}
        transition={{ type: 'spring', duration: 0.5, bounce: 0.25 }}
      >
        <span className="brand-orb">
          <motion.span
            className="flex"
            variants={{ hover: { rotate: [0, -16, 12, -6, 0], scale: 1.15 } }}
            animate={calm ? undefined : { scale: [1, 1.12, 1] }}
            transition={{ scale: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }, rotate: { duration: 0.6 } }}
          >
            <Brain size={13} strokeWidth={2.4} />
          </motion.span>
        </span>
        <span className="flex text-[12px] font-extrabold" aria-hidden="true">
          {[...'MindMap'].map((ch, i) => (
            <motion.span
              key={i}
              className="inline-block"
              initial={calm ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              variants={{ hover: { y: [0, -3, 0], transition: { duration: 0.35, delay: i * 0.035 } } }}
              transition={{ duration: 0.25, delay: 0.15 + i * 0.04, ease: [0.23, 1, 0.32, 1] }}
            >
              {ch}
            </motion.span>
          ))}
        </span>
      </motion.button>
      {box && createPortal(
        <div className="brand-fog hidden sm:block" style={box} aria-hidden="true">
          {PUFFS.map(([left, size, dur, delay, drift], i) => (
            <span
              key={i}
              className="brand-puff"
              style={{ left: `calc(${left}% - ${size / 2}px)`, width: size, height: size, animationDuration: `${dur}s`, animationDelay: `${delay}s`, '--drift': `${drift}px` }}
            />
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
