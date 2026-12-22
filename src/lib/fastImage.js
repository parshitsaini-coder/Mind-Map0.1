// Makes chart images feel instant.
import { canResize, qualityUrl, savedQuality } from './imageQuality'

// Cloudinary may refuse on-the-fly transforms ("strict transformations"):
// fall back to the original so a thumbnail is never a broken image.
export function fallbackToOriginal(url) {
  return (e) => {
    const img = e.currentTarget
    if (img.dataset.fellBack) return
    img.dataset.fellBack = '1'
    img.src = url
  }
}

// Start downloading the image (in the chosen quality) as soon as the pointer is on (or a finger
// touches) its thumbnail, so the viewer opens with it already in cache.
const warmed = new Set()
export function preloadFull(url) {
  if (typeof url !== 'string' || !/^https?:/i.test(url)) return
  const quality = savedQuality()
  if (canResize(url) && !quality) return // nothing chosen yet: don't guess
  const src = qualityUrl(url, quality)
  if (warmed.has(src)) return
  warmed.add(src)
  const img = new Image()
  img.crossOrigin = 'anonymous' // same request mode as the viewer, so it is reused
  img.onerror = () => warmed.delete(src)
  img.decoding = 'async'
  img.src = src
}
