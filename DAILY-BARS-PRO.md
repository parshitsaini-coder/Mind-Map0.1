# Profit and loss per day — animated chart (DailyBarsPro)

New: src/components/strategy-tester/DailyBarsPro.jsx
Edited: StrategySimulation.jsx (old plain-SVG DailyBars removed, DailyBarsPro used in its card; card gets its own contain-intrinsic-size)
No new dependencies (d3-scale, d3-shape, d3-array, framer-motion, animejs, lucide-react were already installed).

Libraries / skills used
- d3 (scaleBand, scaleLinear, line, area, curveMonotoneX, min/max/sum): all geometry.
- framer-motion: bars spring to new values, centre-out entrance, crosshair spring, tooltip, sliding mode pill, chip entrance.
- anime.js v5: createTimeline (grid draw, axis labels, running-total line draw, area fade, end dot pop, sheen sweep) and count-up numbers.
- Design tokens: primitive -> semantic -> component CSS variables (.dbx).
- JKQtPlotter is a C++/Qt desktop library and cannot run in a browser, so its ideas were rebuilt natively: zoom in / out / reset,
  Ctrl+scroll zoom, overview strip with draggable window, crosshair with value read-out.

Features
- Stat chips (best day, worst day, green days + streak, average) with count-up; best / worst chips jump to and pin that day.
- Views: Daily | Running total | Both (second axis). Bars collapse into the line and back.
- Hover or tap a day: dimming, crosshair, tooltip (P/L, trades, W/L bar, running total). Click / tap pins it.
- Keyboard: arrows, Home, End, Esc, + / -. Screen-reader live region.
- Phones / touch (LITE): no glow, sheen, pulses or line tween; touch-action pan-y so the page still scrolls; 32px buttons.
- prefers-reduced-motion: everything is instant.

Checked: vite build, oxlint, jsdom test (render, hover, pin, modes, zoom, keyboard, data change, empty).
NOT checked: a real browser (none available in the build sandbox) - please look at it once on desktop and on a phone.
