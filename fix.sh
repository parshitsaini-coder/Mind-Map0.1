#!/bin/bash
# One-shot fix: merge GitHub changes, keep Emerald Glass light theme + scroll speed-up.
# Run from the project folder:  bash fix.sh
cd "$(git rev-parse --show-toplevel)" || exit 1

echo "1/6 merge band karke dobara merge (conflict mein GitHub ka version)"
git merge --abort 2>/dev/null
git pull --no-rebase -X theirs origin main --no-edit || { echo "PULL FAILED - ye output mujhe bhejo"; exit 1; }

echo "2/6 Emerald Glass theme (light, blobs ke saath)"
cat > /tmp/fix_theme.mjs <<'EOF'
import fs from 'fs'
const p = 'src/theme/tradeAnalysisThemes.js'
let s = fs.readFileSync(p, 'utf8')
const a = s.lastIndexOf('{', s.indexOf("id: 'emeraldglass'"))
const b = s.lastIndexOf('{', s.indexOf("id: 'crystalglass'"))
if (a < 0 || b < 0 || b < a) throw new Error('emerald block not found')
const block = `{
    id: 'emeraldglass',
    name: 'Emerald Glass',
    liquid: {
      mode: 'light',
      mono: true,
      base: '#c9ced6',
      blobs: ['#ffffff', '#e4e4e7', '#a1a1aa'],
      glow: '#3f3f46',
      glow2: '#a1a1aa',
      pop: 'rgba(255,255,255,0.97)',
      head: '#f6f6f7',
      chip: '#e7e7ea',
    },
    colors: {
      bg: 'rgba(255,255,255,0.1)',
      surface: 'rgba(255,255,255,0.14)',
      ink: '#0a0a0a',
      slate: 'rgba(24,24,27,0.6)',
      accent: '#0a0a0a',
    },
  },
  `
fs.writeFileSync(p, s.slice(0, a) + block + s.slice(b))
EOF
node /tmp/fix_theme.mjs || exit 1

echo "3/6 scroll hook"
mkdir -p src/hooks
cat > src/hooks/useScrollingFlag.js <<'EOF'
import { useEffect } from 'react'

// While the user is scrolling (wheel, touch, scrollbar drag) set
// data-scrolling="1" on the Trade Analysis root and clear it ~140 ms after the
// last scroll event. CSS uses it to switch off hover effects, transitions and
// looping backdrop animations, so scrolling only has to paint, never restyle.
// One passive, capturing listener on the document — scroll doesn't bubble, so
// this catches every scroller inside Analysis without wiring each one.
export function useScrollingFlag(active) {
  useEffect(() => {
    if (!active) return undefined
    let timer = 0
    let root = null
    const onScroll = (e) => {
      const el = root && root.isConnected ? root : (root = document.querySelector('[data-ta-theme]'))
      if (!el || !el.contains(e.target)) return
      if (el.dataset.scrolling !== '1') el.dataset.scrolling = '1'
      clearTimeout(timer)
      timer = setTimeout(() => { delete el.dataset.scrolling }, 140)
    }
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true })
      clearTimeout(timer)
      if (root) delete root.dataset.scrolling
    }
  }, [active])
}
EOF
cat > /tmp/fix_jsx.mjs <<'EOF'
import fs from 'fs'
const p = 'src/components/trade-analysis/TradeAnalysis.jsx'
let s = fs.readFileSync(p, 'utf8')
if (!s.includes('useScrollingFlag')) {
  s = s.replace("import { useIsMobile } from '../../hooks/useIsMobile'\n", "import { useIsMobile } from '../../hooks/useIsMobile'\nimport { useScrollingFlag } from '../../hooks/useScrollingFlag'\n")
  s = s.replace('  const isOpen = useTradeAnalysisStore((s) => s.isOpen)\n', '  const isOpen = useTradeAnalysisStore((s) => s.isOpen)\n  useScrollingFlag(isOpen)\n')
  fs.writeFileSync(p, s)
}
EOF
node /tmp/fix_jsx.mjs

echo "4/6 scroll CSS"
if ! grep -q "scroll performance pass" src/index.css; then
cat >> src/index.css <<'EOF'

/* ── Trade Analysis: scroll performance pass (phone / tablet / PC) ─────────
   Goal: while scrolling, the browser should only move already-painted layers.
   1. data-scrolling (set by useScrollingFlag) freezes hover, transitions and
      looping backdrop animations, so cards passing under the pointer or finger
      never trigger restyles and repaints.
   2. Scrollers get momentum scrolling, no scroll chaining and paint
      containment, so scrolling never relayouts the rest of the page.
   3. On touch / small screens the costly glass layers (mask-composite rim,
      wide blurred glow shadows, lift on hover) become one cheap inset rim and
      a single small shadow. Desktop with a mouse keeps the full look. */
.ta-scroll-area,
.ta-scroll {
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}
.ta-scroll-area {
  contain: layout paint;
  will-change: scroll-position;
  -webkit-tap-highlight-color: transparent;
}
.ta-scroll { scroll-behavior: auto; }

[data-scrolling="1"] .ta-card-glow,
[data-scrolling="1"] .ta-pro-card,
[data-scrolling="1"] .ta-trade-card,
[data-scrolling="1"] .ta-thumb {
  pointer-events: none;
  transition: none !important;
}
[data-scrolling="1"] .ta-card-glow::before,
[data-scrolling="1"] .ta-card-glow::after,
[data-scrolling="1"] .ta-pro-card::before,
[data-scrolling="1"] .ta-pro-card::after { transition: none !important; }
[data-scrolling="1"].ta-liquid-bg,
[data-scrolling="1"].ta-clay-bg,
[data-scrolling="1"] .ta-liquid-bg,
[data-scrolling="1"] .ta-clay-bg { animation-play-state: paused !important; }

@media (hover: none), (max-width: 1024px) {
  .ta-trade-card:hover,
  .ta-lg .ta-card-glow:hover,
  .ta-lg .ta-pro-card:hover { transform: none; }
  .ta-lg .ta-card-glow::before,
  .ta-lg .ta-pro-card::before { display: none; }
  .ta-lg .ta-card-glow,
  .ta-lg .ta-pro-card {
    border-color: var(--lg-rim) !important;
    transition: none;
    box-shadow:
      inset 0 1px 0 var(--lg-spec),
      inset 0 0 14px rgba(255, 255, 255, 0.12),
      0 8px 16px -12px rgba(0, 0, 0, 0.45) !important;
  }
  .ta-lg .ta-card-glow:hover,
  .ta-lg .ta-pro-card:hover {
    box-shadow:
      inset 0 1px 0 var(--lg-spec),
      inset 0 0 14px rgba(255, 255, 255, 0.12),
      0 8px 16px -12px rgba(0, 0, 0, 0.45) !important;
  }
}
EOF
fi

echo "5/6 conflict markers check"
if grep -n "^<<<<<<<\|^>>>>>>>\|^=======" src/index.css src/theme/tradeAnalysisThemes.js src/components/trade-analysis/TradeAnalysis.jsx; then
  echo "MARKERS MILE (upar ki lines) - ye output mujhe bhejo, push mat karo"; exit 1
fi

echo "6/6 build"
npm run build || { echo "BUILD FAILED - error mujhe bhejo, push mat karo"; exit 1; }

git add -A
git commit -m "merge remote, Emerald Glass light theme, smoother scroll"
echo "SAB THEEK. Ab chalao:  git push"
