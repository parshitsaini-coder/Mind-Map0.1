// Makes chart images feel instant without touching their quality.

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

// Start downloading the FULL image as soon as the pointer is on (or a finger
// touches) its thumbnail, so the viewer opens with it already in cache.
const warmed = new Set()
export function preloadFull(url) {
  if (typeof url !== 'string' || !/^https?:/i.test(url) || warmed.has(url)) return
  warmed.add(url)
  const img = new Image()
  img.crossOrigin = 'anonymous' // same request mode as the viewer, so it is reused
  img.onerror = () => warmed.delete(url)
  img.decoding = 'async'
  img.src = url
}
