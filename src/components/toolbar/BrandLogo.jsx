import { useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Brain } from 'lucide-react'
import Fog from './Fog'

const CSS = `
.brand{position:relative;isolation:isolate;overflow:hidden;align-items:center;gap:6px;height:28px;padding:0 12px 0 3px;border-radius:999px;background:linear-gradient(135deg,#050505,#242423);color:#fffcf2;box-shadow:0 6px 16px -4px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.14)}
.brand::after{content:'';position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.28) 50%,transparent 65%);transform:translateX(-120%);animation:brand-shine 4.5s cubic-bezier(.23,1,.32,1) infinite;pointer-events:none}
.brand-orb{position:relative;display:flex;flex-shrink:0;width:22px;height:22px;align-items:center;justify-content:center;border-radius:999px;background:var(--color-accent);color:#111}
.brand-orb::before{content:'';position:absolute;inset:-2px;border-radius:999px;border:1.5px solid transparent;border-top-color:#fffcf2;border-right-color:rgba(255,252,242,.35);animation:brand-spin 2.8s linear infinite}
@keyframes brand-shine{0%,60%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
@keyframes brand-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.brand::after,.brand-orb::before{animation:none}}
`

export default function BrandLogo({ onClick, text = 'MindMap', Icon = Brain, label = 'MindMap — home', hint = 'Home — choose a workspace', className = 'hidden sm:flex', height = 28, fogZ = 30 }) {
  const ref = useRef(null)
  const calm = useReducedMotion()

  return (
    <>
      <style>{CSS}</style>
      <motion.button
        ref={ref}
        type="button"
        onClick={onClick}
        title={hint}
        aria-label={label}
        className={`brand shrink-0 ${className}`}
        style={{ height }}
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
            <Icon size={height < 28 ? 11 : 13} strokeWidth={2.4} />
          </motion.span>
        </span>
        <span className="flex text-[12px] font-extrabold" aria-hidden="true">
          {[...text].map((ch, i) => (
            <motion.span
              key={i}
              className="inline-block whitespace-pre"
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
      <Fog anchor={ref} zIndex={fogZ} className={className.includes('hidden') ? 'hidden sm:block' : ''} />
    </>
  )
}
