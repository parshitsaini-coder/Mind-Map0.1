import { useEffect, useState } from 'react'

// Mobile / touch performance mode ("lite").
//
// Same breakpoint the CSS already uses for its mobile perf blocks
// (`@media (hover: none), (max-width: 1024px)`), so JS and CSS always agree on
// which devices get the light path. Read ONCE at load: a phone never turns into
// a mouse desktop mid-session, and a fixed value means components can switch
// between `motion.button` and a plain `<button>` without breaking hook order.
//
// Desktop with a mouse (wider than 1024px) gets LITE === false and every code
// path below returns exactly what it returned before.
export const LITE_QUERY = '(hover: none), (max-width: 1024px)'

export const LITE = typeof window !== 'undefined' && !!window.matchMedia?.(LITE_QUERY).matches

// Cloudinary delivery URL → small, auto-format, auto-quality thumbnail.
// A grid cell is ~28×20 CSS px but the stored URL is the full chart screenshot
// (often 1600–2500 px wide, 300 KB–1.5 MB). Downloading and decoding 50+ of
// those just to paint tiny cells is slow on every device, so all of them ask for
// a thumbnail (w/h are ~3x the CSS size, so it stays sharp; the full image is
// untouched). Any non-Cloudinary URL (Supabase, data:) comes back as-is.
const CLD = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i
export function thumbUrl(url, w, h) {
  if (typeof url !== 'string') return url
  const m = CLD.exec(url)
  if (!m) return url
  // Already transformed (first segment is a transform list, not v123 / a folder)
  if (/^[a-z]{1,3}_[^/]*,/.test(m[2]) || /^(c|w|h|q|f)_[^/]+\//.test(m[2])) return url
  const size = h ? `w_${Math.round(w)},h_${Math.round(h)},c_fill` : `w_${Math.round(w)},c_limit`
  return `${m[1]}${size},q_auto:best,f_auto/${m[2]}`
}

// Image attributes for thumbnails on LITE: lazy + async decode so a row of
// images never blocks a scroll frame. Desktop: no extra attributes.
export const liteImgProps = LITE ? { loading: 'lazy', decoding: 'async' } : {}

// Phone / tablet only: mount a long list of rows in a few per-frame batches
// instead of one blocking commit (first batch fills the screen). Fixed sizes on
// purpose: every commit re-lays-out the whole table, so many tiny batches
// measured slower than a few medium ones. Desktop (LITE false) returns
// Infinity = render everything at once, as before.
const FIRST = 16
const NEXT = 10
// `always` turns batching on for desktop too (used when a workspace opens).
export function useProgressiveCount(total, resetKey, always = false) {
  const on = LITE || always
  const [st, setSt] = useState(() => ({ key: resetKey, n: on ? FIRST : Infinity }))
  if (on && st.key !== resetKey) setSt({ key: resetKey, n: FIRST })
  const n = st.key === resetKey ? st.n : FIRST
  useEffect(() => {
    if (!on || n >= total) return undefined
    const id = requestAnimationFrame(() => setSt((p) => ({ key: p.key, n: p.n + NEXT })))
    return () => cancelAnimationFrame(id)
  }, [on, n, total])
  return on ? n : Infinity
}

// Phone / tablet only: zustand's `persist` re-serialises the WHOLE store and
// writes it to localStorage synchronously on every change — with a year of
// entries that is a multi-MB JSON.stringify + write in the middle of a tap.
// This storage coalesces writes into one idle-time write per ~700 ms and
// flushes immediately when the page is hidden / closed, so nothing is lost.
// Desktop keeps zustand's default storage (see `liteStorageOption`).
const pending = new Map()
let timer = 0
function flushPending() {
  timer = 0
  pending.forEach((v, k) => {
    try { localStorage.setItem(k, v) } catch { /* quota: same silent failure as before */ }
  })
  pending.clear()
}
if (LITE && typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPending)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPending() })
}
const deferredStorage = {
  getItem: (k) => (pending.has(k) ? pending.get(k) : localStorage.getItem(k)),
  setItem: (k, v) => {
    pending.set(k, v)
    if (!timer) timer = window.setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(flushPending, { timeout: 1500 }) : flushPending()), 700)
  },
  removeItem: (k) => { pending.delete(k); localStorage.removeItem(k) },
}
// Spread into persist options: `{ name, ...liteStorageOption(createJSONStorage) }`
export const liteStorageOption = (createJSONStorage) => (LITE ? { storage: createJSONStorage(() => deferredStorage) } : {})
