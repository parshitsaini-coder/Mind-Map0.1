import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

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
.brand-fog{position:fixed;pointer-events:none;height:90px}
.brand-puff{position:absolute;top:-10px;border-radius:999px;background:radial-gradient(circle,rgba(0,0,0,.55) 0%,rgba(0,0,0,.26) 40%,transparent 70%);filter:blur(5px);opacity:0;animation:brand-fall linear infinite;will-change:transform,opacity}
@keyframes brand-fall{0%{opacity:0;transform:translate(0,-8px) scale(.5)}20%{opacity:.85}100%{opacity:0;transform:translate(var(--drift),56px) scale(1.5)}}
@media (prefers-reduced-motion:reduce){.brand-puff{animation:none;opacity:.25}}
`

// Black fog falling from under the element in `anchor`.
export default function Fog({ anchor, zIndex = 30, className = '' }) {
  const [box, setBox] = useState(null)

  // Drawn outside the toolbar so the toolbar can't clip it.
  useEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect()
      setBox(r && r.width ? { left: r.left, top: r.bottom - 6, width: r.width } : null)
    }
    place()
    // Screens that slide in are measured again once they have settled.
    const later = [400, 1000].map((ms) => setTimeout(place, ms))
    const watch = new ResizeObserver(place)
    watch.observe(anchor.current)
    watch.observe(document.documentElement)
    window.addEventListener('scroll', place, true)
    return () => {
      later.forEach(clearTimeout)
      watch.disconnect()
      window.removeEventListener('scroll', place, true)
    }
  }, [anchor])

  if (!box) return null
  const scale = Math.max(0.6, Math.min(1, box.width / 70)) // smaller puffs under small icons
  return createPortal(
    <div className={`brand-fog ${className}`} style={{ ...box, zIndex }} aria-hidden="true">
      <style>{CSS}</style>
      {PUFFS.map(([left, size, dur, delay, drift], i) => (
        <span
          key={i}
          className="brand-puff"
          style={{ left: `calc(${left}% - ${(size * scale) / 2}px)`, width: size * scale, height: size * scale, animationDuration: `${dur}s`, animationDelay: `${delay}s`, '--drift': `${drift * scale}px` }}
        />
      ))}
    </div>,
    document.body,
  )
}
