import { useId } from 'react'

export const KINDS = {
  happy: { name: 'Happy', light: '#ffe98a', base: '#ffc629', dark: '#d98a00' },
  cool: { name: 'Cool', light: '#a8e6ff', base: '#47b7f0', dark: '#1673b8' },
  love: { name: 'Lovey', light: '#ffc1d6', base: '#ff6f9f', dark: '#c92f66' },
  silly: { name: 'Silly', light: '#c9f7a8', base: '#7bd148', dark: '#3f8f1f' },
  sleepy: { name: 'Sleepy', light: '#ddc9ff', base: '#a77bf3', dark: '#6b42bd' },
}
const INK = '#3b2418'
const line = { fill: 'none', stroke: INK, strokeWidth: 4.5, strokeLinecap: 'round' }

function Eyes({ kind, mood }) {
  if (mood === 'dizzy') {
    return [33, 67].map((x) => <path key={x} d={`M${x - 7} 38 l14 14 M${x + 7} 38 l-14 14`} {...line} />)
  }
  if (mood === 'joy') {
    return [33, 67].map((x) => <path key={x} d={`M${x - 9} 49 q9 -13 18 0`} {...line} />)
  }
  if (kind === 'sleepy' && mood === 'idle') {
    return [33, 67].map((x) => <path key={x} d={`M${x - 9} 45 q9 8 18 0`} {...line} />)
  }
  if (kind === 'cool' && mood !== 'surprised') {
    return (
      <g>
        <path d="M17 38 h29 l-3 13 q-11 9 -22 0 z M54 38 h29 l-4 13 q-11 9 -22 0 z" fill={INK} />
        <path d="M44 40 h12" {...line} />
        <path d="M24 42 l8 0 M61 42 l8 0" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".55" />
      </g>
    )
  }
  if (kind === 'love' && mood === 'idle') {
    return [33, 67].map((x) => (
      <path key={x} d={`M${x} 54 c-16 -10 -12 -22 -5 -21 c3 0 5 3 5 5 c0 -2 2 -5 5 -5 c7 -1 11 11 -5 21z`} fill="#d3123f" />
    ))
  }
  const big = mood === 'surprised'
  return [33, 67].map((x) => (
    <g key={x} className="buddy-blink">
      <ellipse cx={x} cy="44" rx={big ? 10 : 8} ry={big ? 12 : 10} fill="#fff" />
      <g className="buddy-pupil">
        <circle cx={x} cy="45" r={big ? 4.5 : 5.5} fill={INK} />
        <circle cx={x + 2} cy="42.5" r="1.9" fill="#fff" />
      </g>
    </g>
  ))
}

function Mouth({ kind, mood }) {
  if (mood === 'dizzy') return <path d="M32 71 q5 -7 9 0 t9 0 t9 0 t9 0" {...line} />
  if (mood === 'surprised') return <ellipse cx="50" cy="71" rx="8" ry="10" fill={INK} />
  if (mood === 'joy' || kind === 'happy') {
    return (
      <g>
        <path d="M30 63 q20 30 40 0 z" fill={INK} />
        <path d="M40 74 q10 -7 20 0 q-10 9 -20 0z" fill="#ff6b6b" />
      </g>
    )
  }
  if (kind === 'silly') {
    return (
      <g>
        <path d="M45 70 q4 22 14 16 q7 -5 2 -18z" fill="#ff6b6b" stroke={INK} strokeWidth="2.5" />
        <path d="M32 66 q18 12 36 0" {...line} />
      </g>
    )
  }
  if (kind === 'sleepy') return <circle cx="50" cy="71" r="5" fill={INK} />
  return <path d="M34 67 q16 15 32 -1" {...line} />
}

// A shaded ball plus a face. The face is its own layer so it can slide over the
// ball towards the pointer, which is what gives the 2.5D look.
export default function BuddyFace({ kind, mood = 'idle' }) {
  const id = useId()
  const c = KINDS[kind]
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" overflow="visible" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}b`} cx="36%" cy="28%" r="80%">
          <stop offset="0" stopColor={c.light} />
          <stop offset=".55" stopColor={c.base} />
          <stop offset="1" stopColor={c.dark} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill={`url(#${id}b)`} />
      <ellipse cx="34" cy="19" rx="17" ry="9" fill="#fff" opacity=".55" transform="rotate(-24 34 19)" />
      <path d="M14 74 q36 34 72 0" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".25" />
      <g className="buddy-look">
        <ellipse cx="21" cy="62" rx="8" ry="5" fill="#ff5d73" opacity=".4" />
        <ellipse cx="79" cy="62" rx="8" ry="5" fill="#ff5d73" opacity=".4" />
        <Eyes kind={kind} mood={mood} />
        <Mouth kind={kind} mood={mood} />
      </g>
    </svg>
  )
}
