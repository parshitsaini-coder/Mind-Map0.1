// Shared performance helpers (mobile / 120 Hz work).
//
// 1. debouncedLocalStorage — zustand `persist` normally calls
//    localStorage.setItem(JSON.stringify(wholeState)) SYNCHRONOUSLY on every
//    set(). With a month of rows (and any base64 screenshots) that is
//    megabytes of stringify + disk write per tap, which blocks the main
//    thread for tens of ms on a phone — one dropped frame at 120 Hz is 8.3 ms.
//    This wrapper coalesces writes (trailing, ~400 ms) and flushes on
//    pagehide / tab-hidden so nothing is ever lost.
// 2. thumbUrl — table cells show a 28×20 px thumbnail; never decode a
//    full-resolution screenshot for that. Cloudinary URLs are rewritten to a
//    small, auto-format copy; anything else is returned untouched.

const WRITE_DELAY_MS = 400

export function createDebouncedStorage(delay = WRITE_DELAY_MS) {
  /** @type {Map<string, string>} latest unsaved value per key */
  const pending = new Map()
  let timer = 0

  const flush = () => {
    clearTimeout(timer)
    timer = 0
    for (const [key, value] of pending) {
      try {
        localStorage.setItem(key, value)
      } catch {
        /* quota exceeded / storage blocked — same silent behaviour as before */
      }
    }
    pending.clear()
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush()
    })
  }

  return {
    getItem: (key) => {
      // a not-yet-flushed value is always newer than what is on disk
      if (pending.has(key)) return pending.get(key)
      try {
        return localStorage.getItem(key)
      } catch {
        return null
      }
    },
    setItem: (key, value) => {
      pending.set(key, value)
      clearTimeout(timer)
      timer = setTimeout(flush, delay)
    },
    removeItem: (key) => {
      pending.delete(key)
      try {
        localStorage.removeItem(key)
      } catch {
        /* ignore */
      }
    },
    flush,
  }
}

const CLOUDINARY_RE = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!.*\b(?:w_|c_))(.+)$/

/**
 * Small copy of a hosted image for tiny thumbnails.
 * @param {string} url original image URL (or data: URL)
 * @param {number} [w=120] target width in CSS px (2× is requested for sharp DPR)
 */
export function thumbUrl(url, w = 120) {
  if (typeof url !== 'string') return url
  const m = CLOUDINARY_RE.exec(url)
  if (!m) return url
  return `${m[1]}c_fill,w_${w * 2},h_${w * 2},q_auto:low,f_auto/${m[2]}`
}
