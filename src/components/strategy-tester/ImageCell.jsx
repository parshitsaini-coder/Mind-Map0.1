import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Camera, Loader2 } from 'lucide-react'
import PasteImageMenu from '../trade-analysis/PasteImageMenu'
import { uploadTradeImage } from '../../lib/imageUpload'
import { useUiStore } from '../../store/uiStore'

// Image cell for the Strategy Tester grid. Three ways in, on top of the
// original click-to-browse: drag a file straight onto the cell, or
// right-click for a small "Paste image" menu that reads whatever's on
// the system clipboard (a screenshot copied with Win+Shift+S / Cmd+Shift+4,
// or a copied image) — no need to save it to disk first.
export default function ImageCell({ value, onChange }) {
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [menu, setMenu] = useState(null) // { x, y } | null
  const fileRef = useRef(null)
  const dragDepth = useRef(0)
  const closeMenu = useCallback(() => setMenu(null), [])
  const [hovered, setHovered] = useState(false)

  const doUpload = async (file) => {
    if (!file) return
    setUploading(true)
    try {
      const { url } = await uploadTradeImage(file)
      onChange(url)
    } catch (err) {
      useUiStore.getState().showToast(err.message || 'Could not upload image')
    } finally {
      setUploading(false)
    }
  }

  // Fallback for browsers that block clipboard.read(): hover the cell and
  // press Ctrl+V — the native paste event carries the image with no prompt.
  useEffect(() => {
    if (!hovered || uploading) return
    const onPaste = (e) => {
      const t = e.target
      if (t?.closest?.('input, textarea, [contenteditable="true"]')) return
      const file = Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/'))
      if (!file) return
      e.preventDefault()
      doUpload(file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [hovered, uploading]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    await doUpload(file)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
  }
  const handleDragEnter = (e) => {
    e.preventDefault()
    dragDepth.current += 1
    setDragOver(true)
  }
  const handleDragLeave = (e) => {
    e.preventDefault()
    dragDepth.current -= 1
    if (dragDepth.current <= 0) {
      dragDepth.current = 0
      setDragOver(false)
    }
  }
  const handleDrop = async (e) => {
    e.preventDefault()
    dragDepth.current = 0
    setDragOver(false)
    const file = Array.from(e.dataTransfer.files || []).find((f) => f.type.startsWith('image/'))
    if (file) await doUpload(file)
    else useUiStore.getState().showToast('Drop an image file here')
  }

  return (
    <div
      className="relative flex h-full w-full items-center justify-center py-0.5"
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (!uploading) setMenu({ x: e.clientX, y: e.clientY })
      }}
    >
      <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />

      {uploading ? (
        <Loader2 size={11} className="animate-spin" style={{ color: 'var(--ta-accent)' }} />
      ) : value ? (
        <motion.button
          key={value}
          type="button"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={dragOver ? { opacity: 1, scale: 1.1 } : { opacity: 1, scale: 1 }}
          whileHover={{ scale: 1.18, zIndex: 3 }}
          whileTap={{ scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 460, damping: 24 }}
          onClick={() => useUiStore.getState().openImageLightbox(value, () => onChange(null))}
          className="h-5 w-7 shrink-0 overflow-hidden rounded-[3px] border"
          style={{
            borderColor: dragOver ? 'var(--ta-accent)' : 'var(--tad-border)',
            boxShadow: dragOver ? '0 0 0 2px color-mix(in srgb, var(--ta-accent) 35%, transparent)' : 'none',
          }}
          title="View image \u2014 drop a file or right-click to replace it"
        >
          <img src={value} alt="" decoding="async" loading="lazy" className="h-full w-full object-cover" />
        </motion.button>
      ) : (
        <motion.button
          type="button"
          animate={dragOver ? { scale: 1.14 } : { scale: 1 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 500, damping: 26 }}
          onClick={() => fileRef.current?.click()}
          title="Click to browse, drop an image, right-click → Paste, or hover + Ctrl+V"
          className="flex h-5 w-7 items-center justify-center rounded-[3px] border border-dashed transition-colors hover:bg-black/5"
          style={{
            borderColor: dragOver ? 'var(--ta-accent)' : 'var(--tad-border)',
            backgroundColor: dragOver ? 'color-mix(in srgb, var(--ta-accent) 14%, transparent)' : 'transparent',
          }}
        >
          <Camera size={10} style={{ color: dragOver ? 'var(--ta-accent)' : 'var(--ta-slate)', opacity: dragOver ? 1 : 0.6 }} />
        </motion.button>
      )}

      {/* Portalled to <body>: the table scroller has `contain: layout paint`,
          which turns it into the containing block for position:fixed
          children and clips them — an inline menu never showed up. */}
      <PasteImageMenu pos={menu} onClose={closeMenu} onFile={doUpload} />
    </div>
  )
}
