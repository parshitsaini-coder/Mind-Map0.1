// Loading quality for the full-screen image viewer. Cloudinary can send a
// smaller copy of the same picture; other hosts only have the original file.
const CLD = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i
const KEY = 'imgQuality'

export const QUALITY_LEVELS = [
  { id: 'low', label: 'Low', hint: 'Sabse fast, thodi halki', tx: 'w_1000,c_limit,q_auto:eco,f_auto' },
  { id: 'medium', label: 'Medium', hint: 'Fast aur saaf', tx: 'w_1600,c_limit,q_auto:good,f_auto' },
  { id: 'full', label: 'Original', hint: 'Full quality, sabse bhaari', tx: null },
]

export const canResize = (url) => typeof url === 'string' && CLD.test(url)

export function qualityUrl(url, id) {
  const tx = QUALITY_LEVELS.find((q) => q.id === id)?.tx
  const m = tx && typeof url === 'string' ? CLD.exec(url) : null
  return m ? `${m[1]}${tx}/${m[2]}` : url
}

export function savedQuality() {
  try {
    const v = localStorage.getItem(KEY)
    return QUALITY_LEVELS.some((q) => q.id === v) ? v : null
  } catch {
    return null
  }
}

export function saveQuality(id) {
  try { localStorage.setItem(KEY, id) } catch { /* storage blocked: asks again next visit */ }
}
