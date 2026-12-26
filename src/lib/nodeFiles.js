// Files attached to a mind map node. A multi-MB file must not live inside the
// node data (localStorage holds only about 5 MB), so it goes to Supabase
// Storage, or to this browser's IndexedDB when there is no cloud.
import { supabase, isSupabaseConfigured } from './supabaseClient'
import { useMapStore } from '../store/mapStore'

export const MAX_FILE_MB = 10
const BUCKET = 'mindmap-media'
const STORE = 'files'

function idb(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('mindmap-node-files', 1)
    open.onupgradeneeded = () => open.result.createObjectStore(STORE)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction(STORE, mode)
      const req = run(tx.objectStore(STORE))
      tx.oncomplete = () => { db.close(); resolve(req.result) }
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}

async function save(file) {
  const meta = { name: file.name, size: file.size, type: file.type }
  if (isSupabaseConfigured && supabase) {
    const ext = (file.name.split('.').pop() || 'bin').toLowerCase()
    const path = `files/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined })
    if (!error) return { ...meta, url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl }
    console.error('File upload failed, keeping it on this device:', error.message)
  }
  const fileId = crypto.randomUUID()
  await idb('readwrite', (s) => s.put(file, fileId))
  return { ...meta, fileId }
}

export async function attachFilesToNode(nodeId, fileList) {
  for (const file of Array.from(fileList)) {
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      window.alert(`"${file.name}" is bigger than ${MAX_FILE_MB} MB.`)
      continue
    }
    try {
      const att = await save(file)
      // Read the node again: other files may have been added while uploading.
      const node = useMapStore.getState().nodes.find((n) => n.id === nodeId)
      if (!node) return
      useMapStore.getState().updateNodeData(nodeId, { attachments: [...(node.data.attachments || []), att] })
    } catch (err) {
      console.error(err)
      window.alert(`Could not save "${file.name}".`)
    }
  }
}

export async function openNodeFile(att) {
  let href = att.url || att.dataUrl
  if (!href) {
    const blob = await idb('readonly', (s) => s.get(att.fileId)).catch(() => null)
    if (!blob) return window.alert('This file is only on the device where it was added.')
    href = URL.createObjectURL(blob)
    setTimeout(() => URL.revokeObjectURL(href), 60000)
  }
  const a = document.createElement('a')
  a.href = href
  a.download = att.name
  a.target = '_blank'
  a.rel = 'noopener'
  a.click()
}
