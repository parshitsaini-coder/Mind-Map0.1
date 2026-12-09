// Trade Analysis — selectable color themes. Each theme maps to the same
// five --ta-* tokens the feature already uses (see index.css), so picking
// a theme just overrides those CSS custom properties on the overlay's root
// element instead of touching any component styling.
//
// "classic" is the feature's original built-in palette; the other five
// come from coolors.co palettes supplied by the user. For each, `surface`
// is the lightest/most neutral swatch (cards, inputs), `bg` a slightly
// deeper neutral (page backdrop), `ink` the darkest swatch (primary text),
// `slate` a mid-tone (secondary text/borders), and `accent` the color with
// the most "pop" against surface (buttons, active states).
export const TRADE_THEMES = [
  {
    id: 'classic',
    name: 'Classic',
    colors: { bg: '#ccc5b9', surface: '#fffcf2', ink: '#252422', slate: '#2b2925', accent: '#eb5e28' },
  },
  {
    id: 'olive',
    name: 'Olive Fields',
    // coolors.co/palette/606c38-283618-fefae0-dda15e-bc6c25
    colors: { bg: '#dda15e', surface: '#fefae0', ink: '#283618', slate: '#606c38', accent: '#bc6c25' },
  },
  {
    id: 'ember',
    name: 'Ember Navy',
    // coolors.co/palette/000000-14213d-fca311-e5e5e5-ffffff
    colors: { bg: '#e5e5e5', surface: '#ffffff', ink: '#000000', slate: '#14213d', accent: '#fca311' },
  },
  {
    id: 'midnight',
    name: 'Midnight Tide',
    // coolors.co/palette/0d1b2a-1b263b-415a77-778da9-e0e1dd
    colors: { bg: '#778da9', surface: '#e0e1dd', ink: '#0d1b2a', slate: '#1b263b', accent: '#415a77' },
  },
  {
    id: 'sagewood',
    name: 'Sagewood',
    // coolors.co/palette/f0ead2-dde5b6-adc178-a98467-6c584c
    colors: { bg: '#dde5b6', surface: '#f0ead2', ink: '#6c584c', slate: '#a98467', accent: '#adc178' },
  },
  {
    id: 'terracotta',
    name: 'Terracotta',
    // coolors.co/palette/cb997e-ddbea9-ffe8d6-b7b7a4-a5a58d-6b705c
    colors: { bg: '#b7b7a4', surface: '#ffe8d6', ink: '#6b705c', slate: '#a5a58d', accent: '#cb997e' },
  },
  {
    id: 'nordicfrost',
    name: 'Nordic Frost',
    colors: { bg: '#a9c5d9', surface: '#f4f9fc', ink: '#1b2a41', slate: '#5c7a94', accent: '#2f80ed' },
  },
  {
    id: 'rosequartz',
    name: 'Rose Quartz',
    colors: { bg: '#f2b8c6', surface: '#fff6f7', ink: '#4a2338', slate: '#a4788a', accent: '#e63971' },
  },
  {
    id: 'forestcanopy',
    name: 'Forest Canopy',
    colors: { bg: '#9dbf94', surface: '#f4f8f1', ink: '#1f2e1a', slate: '#5c7a53', accent: '#2f9e44' },
  },
  {
    id: 'sunsetbloom',
    name: 'Sunset Bloom',
    colors: { bg: '#ffbfa0', surface: '#fff3ec', ink: '#4a1f3d', slate: '#a9738d', accent: '#f4478f' },
  },
  {
    id: 'goldenhour',
    name: 'Golden Hour',
    colors: { bg: '#f1c27d', surface: '#fff8ec', ink: '#4a2e04', slate: '#8a6a3d', accent: '#e8871e' },
  },
  {
    id: 'royalplum',
    name: 'Royal Plum',
    colors: { bg: '#c9a7e0', surface: '#f8f2fc', ink: '#2e1a4a', slate: '#6d5a8a', accent: '#8e44ad' },
  },
  {
    id: 'arcticmint',
    name: 'Arctic Mint',
    colors: { bg: '#a0e8cf', surface: '#f0fdf8', ink: '#0f3b2e', slate: '#4a7a6a', accent: '#0f9d70' },
  },
  {
    id: 'oceanblue',
    name: 'Ocean Blue',
    colors: { bg: '#dbeafe', surface: '#ffffff', ink: '#000000', slate: '#1e3a8a', accent: '#2563eb' },
  },
  {
    id: 'indigonight',
    name: 'Indigo Night',
    colors: { bg: '#e0e7ff', surface: '#ffffff', ink: '#000000', slate: '#312e81', accent: '#4f46e5' },
  },
  {
    id: 'violetstorm',
    name: 'Violet Storm',
    colors: { bg: '#ede9fe', surface: '#ffffff', ink: '#000000', slate: '#4c1d95', accent: '#7c3aed' },
  },
  {
    id: 'liquidglass',
    name: 'Liquid Glass',
    // Not a coolors.co palette like the others — this one is translucent
    // by design. `bg`/`surface`/`slate` all carry alpha (rgba) instead of
    // being opaque hex, so every existing `backgroundColor: var(--ta-bg)` /
    // `var(--ta-surface)` in the components automatically turns into a
    // frosted glass panel with zero component changes. `ink` and `accent`
    // stay fully opaque so text and buttons stay readable/vivid on top of
    // the frosted panels. Pairs with the `glass: true` flag below, which
    // TradeAnalysis.jsx checks to swap in the animated liquid-color
    // backdrop and turn on backdrop-blur globally (see index.css).
    glass: true,
    colors: {
      bg: 'rgba(255,255,255,0.22)',
      surface: 'rgba(255,255,255,0.5)',
      ink: '#161a2b',
      slate: 'rgba(22,26,43,0.55)',
      accent: '#000000',
    },
  },
  {
    id: 'claymorphism',
    name: 'Claymorphism',
    // Soft, inflated, "3D clay" style — every panel, card, button and input
    // reads like a puffy piece of molded plastic/clay rather than a flat
    // sheet. Like `glass` above, the parts that can't be expressed as a
    // plain color (the dual light/shadow inset that makes shapes look
    // inflated, the bigger border-radius, the pressed-in look on inputs)
    // live in index.css scoped to [data-ta-theme="claymorphism"]. The
    // `clay: true` flag below is what TradeAnalysis.jsx checks to turn on
    // that skin and swap in the soft pastel backdrop instead of plain white.
    clay: true,
    colors: {
      bg: '#f0ebd8',
      surface: '#f0ebd8',
      ink: '#2c2a4a',
      slate: '#746fa0',
      accent: '#252422',
    },
  },
  // ── Glow Glass family ────────────────────────────────────────────────
  // Three "full liquid glass" themes built WITHOUT backdrop-filter blur.
  // The glass look comes from: a vivid colour field behind everything
  // (.ta-lg-bg), translucent tinted fills, a bright specular rim along each
  // panel's top edge, a diagonal sheen, and a coloured outer glow. No blur
  // means text behind a panel never smears and scrolling stays cheap.
  // `liquid` holds the extra tokens the CSS recipe in index.css reads
  // (scoped to .ta-lg). `mode: 'dark'` also flips hover/field overrides.
  {
    id: 'auroraglass',
    name: 'Aurora Glass',
    liquid: {
      mode: 'dark',
      base: '#060a1c',
<<<<<<< HEAD
=======
<<<<<<< HEAD
=======
      blobs: ['#7c5cff', '#22d3ee', '#ec4899'],
>>>>>>> 7c1c40c5c0d062059e20a2dc7b3d29a015d974e7
>>>>>>> dc5a0cc5f8b6866aa51368d973cb736ff354e30c
      glow: '#8b7bff',
      glow2: '#22d3ee',
      pop: 'rgba(16,20,48,0.97)',
      head: '#141a3c',
      chip: '#1f2754',
    },
    colors: {
      bg: 'rgba(255,255,255,0.06)',
      surface: 'rgba(255,255,255,0.085)',
      ink: '#eef2ff',
      slate: 'rgba(199,210,254,0.68)',
      accent: '#7c6cff',
    },
  },
  {
    id: 'emeraldglass',
    name: 'Emerald Glass',
<<<<<<< HEAD
    // White & grey (no green, no black): light steel backdrop, clear
    // colourless glass cards, white rim + caustic, dark text. Same id as
    // before so saved choices still work.
    liquid: {
      mode: 'light',
      mono: true,
      base: '#c9ced6',
      glow: '#3f3f46',
      glow2: '#a1a1aa',
      pop: 'rgba(255,255,255,0.97)',
      head: '#f6f6f7',
      chip: '#e7e7ea',
    },
    colors: {
      // nearly clear: cards are glass, not white sheets
      bg: 'rgba(255,255,255,0.1)',
      surface: 'rgba(255,255,255,0.14)',
      ink: '#0a0a0a',
      slate: 'rgba(24,24,27,0.6)',
      accent: '#0a0a0a',
=======
    liquid: {
      mode: 'dark',
      base: '#03130e',
<<<<<<< HEAD
=======
      blobs: ['#10b981', '#a3e635', '#06b6d4'],
>>>>>>> 7c1c40c5c0d062059e20a2dc7b3d29a015d974e7
      glow: '#34d399',
      glow2: '#a3e635',
      pop: 'rgba(5,30,23,0.97)',
      head: '#0b2a20',
      chip: '#12392c',
    },
    colors: {
      bg: 'rgba(255,255,255,0.055)',
      surface: 'rgba(255,255,255,0.08)',
      ink: '#ecfdf5',
      slate: 'rgba(187,247,208,0.66)',
      accent: '#059669',
>>>>>>> dc5a0cc5f8b6866aa51368d973cb736ff354e30c
    },
  },
  {
    id: 'crystalglass',
    name: 'Crystal Glass',
    liquid: {
      mode: 'light',
      base: '#e9eefb',
<<<<<<< HEAD
=======
<<<<<<< HEAD
=======
      blobs: ['#93c5fd', '#f9a8d4', '#c4b5fd'],
>>>>>>> 7c1c40c5c0d062059e20a2dc7b3d29a015d974e7
>>>>>>> dc5a0cc5f8b6866aa51368d973cb736ff354e30c
      glow: '#60a5fa',
      glow2: '#f472b6',
      pop: 'rgba(255,255,255,0.97)',
      head: '#f4f7fe',
      chip: '#e3ebfc',
    },
    colors: {
<<<<<<< HEAD
      bg: 'rgba(255,255,255,0.3)',
      surface: 'rgba(255,255,255,0.42)',
=======
<<<<<<< HEAD
      bg: 'rgba(255,255,255,0.3)',
      surface: 'rgba(255,255,255,0.42)',
=======
      bg: 'rgba(255,255,255,0.38)',
      surface: 'rgba(255,255,255,0.58)',
>>>>>>> 7c1c40c5c0d062059e20a2dc7b3d29a015d974e7
>>>>>>> dc5a0cc5f8b6866aa51368d973cb736ff354e30c
      ink: '#0f172a',
      slate: 'rgba(30,41,59,0.62)',
      accent: '#2563eb',
    },
  },
<<<<<<< HEAD
=======
<<<<<<< HEAD
>>>>>>> dc5a0cc5f8b6866aa51368d973cb736ff354e30c
  {
    id: 'noirglass',
    name: 'Noir Glass',
    // Black & white: black backdrop, clear glass panels, white rim + glow.
    liquid: {
      mode: 'dark',
      mono: true,
      base: '#050505',
      glow: '#e4e4e7',
      glow2: '#a1a1aa',
      pop: 'rgba(14,14,14,0.97)',
      head: '#121212',
      chip: '#1f1f1f',
    },
    colors: {
      bg: 'rgba(255,255,255,0.05)',
      surface: 'rgba(255,255,255,0.075)',
      ink: '#fafafa',
      slate: 'rgba(228,228,231,0.64)',
      // graphite, not white: every accent fill in the app has white text
      accent: '#3f3f46',
    },
  },
  {
    id: 'ivoryglass',
    name: 'Ivory Glass',
    // White & black: white backdrop, frosted-white panels, black accents
    // and a soft graphite glow.
    liquid: {
      mode: 'light',
      mono: true,
      base: '#a9afb8',
      glow: '#3f3f46',
      glow2: '#a1a1aa',
      pop: 'rgba(255,255,255,0.97)',
      head: '#f6f6f7',
      chip: '#e7e7ea',
    },
    colors: {
      // nearly clear: the cards are glass, not white sheets
      bg: 'rgba(255,255,255,0.1)',
      surface: 'rgba(255,255,255,0.14)',
      ink: '#0a0a0a',
      slate: 'rgba(24,24,27,0.6)',
      accent: '#0a0a0a',
    },
  },
<<<<<<< HEAD
=======
=======
>>>>>>> 7c1c40c5c0d062059e20a2dc7b3d29a015d974e7
>>>>>>> dc5a0cc5f8b6866aa51368d973cb736ff354e30c
]

export const DEFAULT_TRADE_THEME_ID = 'classic'

export const getTradeTheme = (id) => TRADE_THEMES.find((t) => t.id === id) || TRADE_THEMES[0]

// Whether a theme id is the frosted/translucent "Liquid Glass" theme —
// TradeAnalysis.jsx uses this to switch on the animated liquid backdrop
// and the global backdrop-blur rules (see .ta-liquid-bg in index.css)
// instead of the plain white page background the other themes use.
export const isGlassTheme = (id) => !!getTradeTheme(id).glass

// Whether a theme id is the puffy/inflated "Claymorphism" theme —
// TradeAnalysis.jsx uses this to switch on the soft pastel clay backdrop
// and the global inflated-shadow skin (see [data-ta-theme="claymorphism"]
// in index.css) instead of the plain white page background.
export const isClayTheme = (id) => !!getTradeTheme(id).clay

// Whether a theme id is one of the blur-free "Glow Glass" themes above.
export const isLiquidTheme = (id) => !!getTradeTheme(id).liquid

// Whether the theme paints its own page backdrop (so the overlay root and
// the content area must NOT get the plain white background).
export const hasThemedBackdrop = (id) => {
  const t = getTradeTheme(id)
  return !!(t.glass || t.clay || t.liquid)
}

// Class names for the overlay root: the matching backdrop, plus the scope
// classes the Glow Glass CSS recipe hangs off (.ta-lg / .ta-lg-dark).
export const themeBackdropClass = (id) => {
  const t = getTradeTheme(id)
<<<<<<< HEAD
  if (t.liquid) return `ta-lg-bg ta-lg${t.liquid.mode === 'dark' ? ' ta-lg-dark' : ''}${t.liquid.mono ? ' ta-lg-mono' : ''}`
=======
<<<<<<< HEAD
  if (t.liquid) return `ta-lg-bg ta-lg${t.liquid.mode === 'dark' ? ' ta-lg-dark' : ''}${t.liquid.mono ? ' ta-lg-mono' : ''}`
=======
  if (t.liquid) return `ta-lg-bg ta-lg${t.liquid.mode === 'dark' ? ' ta-lg-dark' : ''}`
>>>>>>> 7c1c40c5c0d062059e20a2dc7b3d29a015d974e7
>>>>>>> dc5a0cc5f8b6866aa51368d973cb736ff354e30c
  if (t.glass) return 'ta-liquid-bg'
  if (t.clay) return 'ta-clay-bg'
  return ''
}

// CSS custom-property overrides for a theme, ready to spread into a React
// inline `style` object on the overlay root — cascades down to every
// var(--ta-*) reference in the feature without touching component code.
export const tradeThemeCssVars = (id) => {
  const { colors, liquid } = getTradeTheme(id)
  const vars = {
    '--ta-bg': colors.bg,
    '--ta-surface': colors.surface,
    '--ta-ink': colors.ink,
    '--ta-slate': colors.slate,
    '--ta-accent': colors.accent,
  }
  if (liquid) {
    vars['--lg-base'] = liquid.base
<<<<<<< HEAD
=======
<<<<<<< HEAD
=======
    vars['--lg-blob-1'] = liquid.blobs[0]
    vars['--lg-blob-2'] = liquid.blobs[1]
    vars['--lg-blob-3'] = liquid.blobs[2]
>>>>>>> 7c1c40c5c0d062059e20a2dc7b3d29a015d974e7
>>>>>>> dc5a0cc5f8b6866aa51368d973cb736ff354e30c
    vars['--lg-glow'] = liquid.glow
    vars['--lg-glow-2'] = liquid.glow2
    vars['--lg-pop'] = liquid.pop
  }
  return vars
}

// ── Strategy Tester header palette ─────────────────────────────────────
// The table header band and its column chips follow the active theme instead
// of fixed per-type colours. Everything is derived from the five --ta-*
// colours so a new theme gets a matching header for free, and the tones are
// nudged light enough (relative luminance) that the dark header text always
// stays readable on them.
const toRgb = (hex) => {
  const h = hex.replace('#', '')
  const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6)
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16))
}
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
// mix(a, b, t) → t of `a` over `b`
const mix = (a, b, t) => {
  const A = toRgb(a)
  const B = toRgb(b)
  return toHex(A.map((v, i) => v * t + B[i] * (1 - t)))
}
const luminance = (hex) => {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ensureLight = (color, surface, minLum) => {
  let c = color
  for (let i = 0; i < 24 && luminance(c) < minLum; i++) c = mix(surface, c, 0.15)
  return c
}

export const tradeHeaderCssVars = (id) => {
  const t = getTradeTheme(id)
  const { bg, surface, ink, accent, slate } = t.colors
  const headInk = '#0b0b10'
  // Frosted glass: translucent white header + soft white chips, dark text.
  if (t.glass) {
    return {
      '--st-head-bg': 'rgba(255,255,255,0.66)',
      '--st-head-bg-2': 'rgba(255,255,255,0.78)',
      '--st-chip-1': '#ffffff',
      '--st-chip-2': '#dfe4fb',
      '--st-head-ink': headInk,
    }
  }
  // Glow Glass: the sticky header sits over scrolling rows and there is no
  // blur, so it gets a solid tone from the theme instead of a translucent one.
  if (t.liquid) {
    return {
      '--st-head-bg': t.liquid.head,
      '--st-head-bg-2': t.liquid.head,
      '--st-chip-1': t.liquid.chip,
      '--st-chip-2': t.liquid.chip,
      '--st-head-ink': ink,
    }
  }
  // Themes whose accent is near-black (clay) tint with their slate instead.
  const tint = luminance(accent) < 0.08 ? slate : accent
  const headBg = ensureLight(mix(tint, bg, 0.22), surface, 0.55)
  const chip2 = ensureLight(mix(tint, surface, 0.6), surface, 0.5)
  return {
    '--st-head-bg': headBg,
    '--st-head-bg-2': mix(surface, headBg, 0.35),
    '--st-chip-1': mix(surface, chip2, 0.45),
    '--st-chip-2': chip2,
    // theme ink pushed most of the way to black: dark, but still theme-flavoured
    '--st-head-ink': mix(ink, '#000000', 0.35),
  }
}
