import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Camera, ClipboardPaste, Loader2 } from 'lucide-react'
import { uploadTradeImage } from '../../lib/imageUpload'
import { openColumnGallery } from '../../lib/imageGallery'
import { useUiStore } from '../../store/uiStore'
import { preloadFull, fallbackToOriginal } from '../../lib/fastImage'
import { LITE, thumbUrl, liteImgProps } from '../../lib/perfMode'

// Image cell for the Strategy Tester grid. Three ways in, on top of the
// original click-to-browse: drag a file straight onto the cell, or
// right-click for a small "Paste image" menu that reads whatever's on
// the system clipboard (a screenshot copied with Win+Shift+S / Cmd+Shift+4,
// or a copied image) — no need to save it to disk first.
export default function ImageCell({ value, onChange, strategyId, fieldId, dk, rowLabel, canRemove = true }) {
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [menu, setMenu] = useState(null) // { x, y } | null
  const fileRef = useRef(null)
  const wrapRef = useRef(null)
  const menuRef = useRef(null)
  const dragDepth = useRef(0)
  // Null hides "Remove image" in the full-screen viewer (share link).
  const remove = canRemove ? () => onChange(null) : null

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenu(null)
    }
    // Ctrl/Cmd+V while the menu is open also works (browsers without
    // clipboard.read(), e.g. Firefox, can still deliver the image this way).
    const onPaste = (e) => {
      const file = Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/'))
      if (!file) return
      e.preventDefault()
      setMenu(null)
      doUpload(file)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('paste', onPaste)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('blur', close)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu])

  // The menu is portaled into the themed overlay root and positioned with
  // fixed coords. Rendered in place it sat inside the table's scroll container
  // (`contain: layout paint`), which clips it and makes `position: fixed`
  // relative to the grid instead of the screen — so it never showed up.
  const getRoot = () => wrapRef.current?.closest('[data-ta-theme]') || document.body
  const [menuPos, setMenuPos] = useState(null)
  useLayoutEffect(() => {
    if (!menu) { setMenuPos(null); return }
    const root = getRoot().getBoundingClientRect()
    const W = 150
    const H = 66
    const left = Math.max(4, Math.min(menu.x, window.innerWidth - W - 4))
    const top = Math.max(4, Math.min(menu.y, window.innerHeight - H - 4))
    setMenuPos({ left: left - root.left, top: top - root.top })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu])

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

  const handlePasteFromClipboard = async () => {
    setMenu(null)
    try {
      if (!navigator.clipboard?.read) {
        useUiStore.getState().showToast('Clipboard paste isn\u2019t supported in this browser')
        return
      }
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'))
        if (type) {
          const blob = await item.getType(type)
          await doUpload(new File([blob], 'pasted-image.png', { type }))
          return
        }
      }
      useUiStore.getState().showToast('No image found on the clipboard')
    } catch {
      useUiStore.getState().showToast('Could not read clipboard \u2014 allow paste permission and try again')
    }
  }

  return (
    <div
      ref={wrapRef}
      className="relative flex h-full w-full items-center justify-center py-0.5"
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onContextMenu={(e) => {
        e.preventDefault()
        setMenu({ x: e.clientX, y: e.clientY })
      }}
    >
      <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />

      {uploading ? (
        <Loader2 size={11} className="animate-spin" style={{ color: 'var(--ta-accent)' }} />
      ) : value && LITE ? (
        // Phone / tablet: plain button + small Cloudinary thumbnail, decoded
        // off the main thread. Tap opens the full image exactly as before.
        <button
          key={value}
          type="button"
          onPointerEnter={() => preloadFull(value)} onPointerDown={() => preloadFull(value)}
          onClick={(e) => openColumnGallery(e.currentTarget, value, remove)}
          data-st-img={value} data-st-sid={strategyId} data-st-dk={dk} data-st-fid={fieldId} data-st-label={rowLabel}
          className="st-tap st-thumb h-5 w-7 shrink-0 overflow-hidden rounded-[3px] border"
          style={{ borderColor: dragOver ? 'var(--ta-accent)' : 'var(--tad-border)' }}
          title="View image"
        >
          <img src={thumbUrl(value, 96, 68)} onError={fallbackToOriginal(value)} alt="" width={28} height={20} draggable={false} loading="lazy" decoding="async" {...liteImgProps} className="h-full w-full object-cover" />
        </button>
      ) : !value && LITE ? (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          title="Tap to add an image"
          className="st-tap flex h-5 w-7 items-center justify-center rounded-[3px] border border-dashed"
          style={{ borderColor: 'var(--tad-border)', backgroundColor: 'transparent' }}
        >
          <Camera size={10} style={{ color: 'var(--ta-slate)', opacity: 0.6 }} />
        </button>
      ) : value ? (
        <motion.button
          key={value}
          type="button"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={dragOver ? { opacity: 1, scale: 1.1 } : { opacity: 1, scale: 1 }}
          whileHover={{ scale: 1.18, zIndex: 3 }}
          whileTap={{ scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 460, damping: 24 }}
          onPointerEnter={() => preloadFull(value)} onPointerDown={() => preloadFull(value)}
          onClick={(e) => openColumnGallery(e.currentTarget, value, remove)}
          data-st-img={value} data-st-sid={strategyId} data-st-dk={dk} data-st-fid={fieldId} data-st-label={rowLabel}
          className="h-5 w-7 shrink-0 overflow-hidden rounded-[3px] border"
          style={{
            borderColor: dragOver ? 'var(--ta-accent)' : 'var(--tad-border)',
            boxShadow: dragOver ? '0 0 0 2px color-mix(in srgb, var(--ta-accent) 35%, transparent)' : 'none',
          }}
          title="View image \u2014 drop a file or right-click to replace it"
        >
          <img src={thumbUrl(value, 96, 68)} onError={fallbackToOriginal(value)} alt="" decoding="async" draggable={false} className="h-full w-full object-cover" />
        </motion.button>
      ) : (
        <motion.button
          type="button"
          animate={dragOver ? { scale: 1.14 } : { scale: 1 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 500, damping: 26 }}
          onClick={() => fileRef.current?.click()}
          title="Click to browse, drop an image, or right-click to paste"
          className="flex h-5 w-7 items-center justify-center rounded-[3px] border border-dashed transition-colors hover:bg-black/5"
          style={{
            borderColor: dragOver ? 'var(--ta-accent)' : 'var(--tad-border)',
            backgroundColor: dragOver ? 'color-mix(in srgb, var(--ta-accent) 14%, transparent)' : 'transparent',
          }}
        >
          <Camera size={10} style={{ color: dragOver ? 'var(--ta-accent)' : 'var(--ta-slate)', opacity: dragOver ? 1 : 0.6 }} />
        </motion.button>
      )}

      {createPortal(
        <AnimatePresence>
          {menu && menuPos && (
            <motion.div
              ref={menuRef}
              initial={{ opacity: 0, scale: 0.92, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: -4 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              onMouseDown={(e) => e.stopPropagation()}
              onContextMenu={(e) => e.preventDefault()}
              className="ta-glass-popover fixed z-[220] flex flex-col gap-0.5 rounded-lg border p-1 shadow-xl"
              style={{
                left: menuPos.left,
                top: menuPos.top,
                backgroundColor: 'var(--ta-surface)',
                borderColor: 'var(--ta-slate)',
                color: 'var(--ta-ink)',
                transformOrigin: 'top left',
              }}
            >
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-left text-[10px] font-medium hover:bg-black/5"
                style={{ color: 'var(--ta-ink)' }}
              >
                <ClipboardPaste size={11} style={{ color: 'var(--ta-accent)' }} />
                Paste image
              </button>
              <button
                type="button"
                onClick={() => { setMenu(null); fileRef.current?.click() }}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-left text-[10px] font-medium hover:bg-black/5"
                style={{ color: 'var(--ta-ink)' }}
              >
                <Camera size={11} style={{ color: 'var(--ta-accent)' }} />
                Upload from device
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        getRoot()
      )}
    </div>
  )
}
