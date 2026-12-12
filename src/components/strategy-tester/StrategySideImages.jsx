import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Camera, Loader2 } from 'lucide-react'
import { uploadTradeImage } from '../../lib/imageUpload'
import { useUiStore } from '../../store/uiStore'
import { thumbUrl } from '../../lib/perfMode'
import { useStrategyTesterStore } from '../../store/strategyTesterStore'

// Two image slots in a strategy's header: a green BUY chart and a red SELL
// chart. Click (or drop a file) to upload, click the thumbnail to view it in
// the zoom viewer. The colour is the meaning: green = Buy, red = Sell, and it
// glows softly so the two read apart at a glance.
const SIDES = [
  { key: 'buyImage', label: 'Buy', tag: 'B', c: '#16a34a', c2: '#4ade80' },
  { key: 'sellImage', label: 'Sell', tag: 'S', c: '#dc2626', c2: '#f87171' },
]
const SPRING = { type: 'spring', stiffness: 520, damping: 26 }

function Slot({ strategyId, side, value }) {
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const fileRef = useRef(null)

  const save = (url) => useStrategyTesterStore.getState().setStrategySideImage(strategyId, side.key, url)

  const upload = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      useUiStore.getState().showToast('Drop an image file here')
      return
    }
    setBusy(true)
    try {
      const { url } = await uploadTradeImage(file)
      save(url)
    } catch (err) {
      useUiStore.getState().showToast(err.message || 'Could not upload image')
    } finally {
      setBusy(false)
    }
  }

  const onPick = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    upload(f)
  }

  const open = () => {
    if (value) useUiStore.getState().openImageLightbox(value, () => save(null))
    else fileRef.current?.click()
  }

  return (
    <motion.button
      type="button"
      data-no-drag
      data-side={side.label.toLowerCase()}
      title={value ? `${side.label} chart — click to view` : `Upload ${side.label} chart image`}
      aria-label={value ? `View ${side.label} image` : `Upload ${side.label} image`}
      onClick={open}
      onDragOver={(e) => e.preventDefault()}
      onDragEnter={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        upload(Array.from(e.dataTransfer.files || [])[0])
      }}
      whileHover={{ scale: 1.12, y: -1 }}
      whileTap={{ scale: 0.9 }}
      animate={over ? { scale: 1.18 } : undefined}
      transition={SPRING}
      className={`st-side ${value ? 'is-set' : ''}`}
      style={{ '--sc': side.c, '--sc2': side.c2 }}
    >
      <input ref={fileRef} type="file" accept="image/*" onChange={onPick} className="hidden" onClick={(e) => e.stopPropagation()} />
      {busy ? (
        <Loader2 size={11} className="animate-spin" style={{ color: side.c }} />
      ) : value ? (
        <motion.img
          key={value}
          src={thumbUrl(value, 120, 72)}
          alt={`${side.label} chart`}
          draggable={false}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={SPRING}
          className="st-side-img"
        />
      ) : (
        <Camera size={11} strokeWidth={2.4} />
      )}
      <span className="st-side-tag">{value ? side.tag : side.label}</span>
    </motion.button>
  )
}

export default function StrategySideImages({ strategy }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5" onContextMenu={(e) => e.stopPropagation()}>
      {SIDES.map((side) => (
        <Slot key={side.key} strategyId={strategy.id} side={side} value={strategy[side.key]} />
      ))}
    </div>
  )
}
