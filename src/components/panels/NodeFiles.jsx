import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { FileText, Image as ImageIcon, Loader2, UploadCloud, X } from 'lucide-react'
import { useMapStore } from '../../store/mapStore'
import { attachFilesToNode, openNodeFile, MAX_FILE_MB } from '../../lib/nodeFiles'

const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil((b || 0) / 1024)} KB`)

export default function NodeFiles({ nodeId, data }) {
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const files = data.attachments || []

  const add = async (list) => {
    if (!list?.length || data.locked) return
    setBusy(true)
    await attachFilesToNode(nodeId, list)
    setBusy(false)
  }

  return (
    <div>
      <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-[var(--color-slate)]">Files</p>
      <motion.label
        animate={{ scale: over ? 1.03 : 1 }}
        transition={{ type: 'spring', duration: 0.3, bounce: 0.2 }}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files) }}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-[var(--color-slate)] px-2 py-3 text-[10px] ${over ? 'bg-[var(--color-sage)]' : 'hover:bg-[var(--color-sage)]/40'}`}
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : <UploadCloud size={18} />}
        <span className="font-semibold">{busy ? 'Uploading…' : 'Drop files or click to upload'}</span>
        <span className="opacity-60">Up to {MAX_FILE_MB} MB each</span>
        <input type="file" multiple className="hidden" disabled={data.locked} onChange={(e) => { add([...e.target.files]); e.target.value = '' }} />
      </motion.label>
      <ul className="mt-1 flex flex-col gap-1">
        <AnimatePresence initial={false}>
          {files.map((att, i) => {
            const Icon = att.type?.startsWith('image/') ? ImageIcon : FileText
            return (
              <motion.li key={att.url || att.fileId || `${att.name}-${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 16 }} transition={{ duration: 0.18 }} className="flex items-center gap-1.5 rounded-md bg-[var(--color-sage)]/40 px-2 py-1 text-[10px]">
                <Icon size={12} className="shrink-0" />
                <button type="button" onClick={() => openNodeFile(att)} title="Open file" className="min-w-0 flex-1 truncate text-left hover:underline">{att.name}</button>
                <span className="shrink-0 opacity-60">{size(att.size)}</span>
                <button type="button" aria-label={`Remove ${att.name}`} disabled={data.locked} onClick={() => useMapStore.getState().updateNodeData(nodeId, { attachments: files.filter((_, x) => x !== i) })}><X size={11} /></button>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
    </div>
  )
}
