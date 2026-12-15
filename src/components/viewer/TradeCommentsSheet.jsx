import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Send, Trash2, MessagesSquare, Loader2, Check, Pencil } from 'lucide-react'
import { postComment, removeComment, getSavedCommentName, saveCommentName, COMMENT_MAX, NAME_MAX } from '../../lib/tradeComments'

const AVATAR_COLORS = ['#eb5e28', '#2a9d8f', '#6c5ce7', '#e17055', '#0984e3', '#d63384', '#5f8a52', '#b8860b']
const colorFor = (name) => {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}

function timeAgo(iso) {
  const sec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (sec < 45) return 'just now'
  if (sec < 3600) return `${Math.round(sec / 60)}m ago`
  if (sec < 86400) return `${Math.round(sec / 3600)}h ago`
  if (sec < 86400 * 7) return `${Math.round(sec / 86400)}d ago`
  return new Date(iso).toLocaleDateString()
}

// Comment thread for one trade card on a Public Opinion link. A bottom sheet on
// phones, a centred dialog from `sm` up. Visitors need no account — just a name.
export default function TradeCommentsSheet({ trade, shareId, comments, onClose, onPosted, onDeleted }) {
  // Name is remembered on this device (localStorage): typed once, then every later
  // visit shows "Commenting as <name> · Change" instead of an empty field.
  const [name, setName] = useState(getSavedCommentName)
  const [editingName, setEditingName] = useState(() => !getSavedCommentName())
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [deletingId, setDeletingId] = useState(null)
  const listRef = useRef(null)

  // Esc closes; background page doesn't scroll while the sheet is open.
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  // Jump to the newest comment when the sheet opens or a new one arrives.
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [comments.length])

  const canSend = !busy && name.trim().length > 0 && text.trim().length > 0

  const saveName = () => {
    const n = name.trim()
    if (!n) return
    setName(n)
    saveCommentName(n)
    setEditingName(false)
  }

  const send = async () => {
    if (!canSend) return
    setBusy(true)
    setErr('')
    const { data, error } = await postComment({ shareId, tradeId: trade.id, name: name.trim(), body: text.trim() })
    setBusy(false)
    if (error) { setErr(error); return }
    saveCommentName(name.trim())
    setEditingName(false)
    setText('')
    if (data) onPosted(data)
  }

  const del = async (id) => {
    if (deletingId) return
    setDeletingId(id)
    const { error, ok } = await removeComment(id)
    setDeletingId(null)
    if (error) { setErr(error); return }
    if (ok) onDeleted(id)
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 60, opacity: 0.6, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Comments on ${trade.pair}`}
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border shadow-2xl sm:max-h-[82vh] sm:max-w-[460px] sm:rounded-2xl"
        style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'var(--ta-slate)', color: 'var(--ta-ink)' }}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center gap-2 border-b px-3.5 py-2.5" style={{ borderColor: 'var(--ta-slate)' }}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-accent) 16%, transparent)', color: 'var(--ta-accent)' }}>
            <MessagesSquare size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-bold leading-tight">
              {trade.pair}{' '}
              <span className="text-[10px] font-semibold" style={{ color: trade.direction === 'Buy' ? '#16a34a' : '#dc2626' }}>{trade.direction}</span>
              <span className="ml-1 text-[10px] font-medium" style={{ color: 'var(--ta-slate)' }}>{trade.timeframe} · {trade.date}</span>
            </p>
            <p className="text-[10.5px]" style={{ color: 'var(--ta-slate)' }}>
              {comments.length === 0 ? 'No opinions yet — be the first' : `${comments.length} opinion${comments.length === 1 ? '' : 's'}`}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-black/10">
            <X size={17} />
          </button>
        </div>

        {/* Thread */}
        <div ref={listRef} className="ta-scroll min-h-[120px] flex-1 overflow-y-auto px-3.5 py-3">
          {comments.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 py-8 text-center">
              <span className="text-3xl">💬</span>
              <p className="text-[12px] font-semibold">Koi opinion nahi abhi tak</p>
              <p className="max-w-[240px] text-[11px]" style={{ color: 'var(--ta-slate)' }}>Is trade par apna opinion neeche likho — setup, entry, SL, kuch bhi.</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              <AnimatePresence initial={false}>
                {comments.map((c) => (
                  <motion.li
                    key={c.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex gap-2"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: colorFor(c.author_name) }}>
                      {c.author_name.trim().charAt(0).toUpperCase() || '?'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-[11px]">
                        <span className="truncate font-bold">{c.author_name}</span>
                        <span style={{ color: 'var(--ta-slate)' }} title={new Date(c.created_at).toLocaleString()}>{timeAgo(c.created_at)}</span>
                        {c.can_delete && (
                          <button
                            onClick={() => del(c.id)}
                            disabled={deletingId === c.id}
                            title="Delete comment"
                            aria-label="Delete comment"
                            className="ml-auto flex h-6 w-6 items-center justify-center rounded text-[#c1443c] hover:bg-[#c1443c]/10 disabled:opacity-50"
                          >
                            {deletingId === c.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                          </button>
                        )}
                      </p>
                      <p className="whitespace-pre-wrap break-words text-[12.5px] leading-snug">{c.body}</p>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </div>

        {/* Composer — 16px inputs on phones so iOS doesn't zoom the page */}
        <div className="shrink-0 border-t px-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5" style={{ borderColor: 'var(--ta-slate)' }}>
          {editingName ? (
            <div className="mb-1.5 flex items-center gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveName() } }}
                placeholder="Your name"
                aria-label="Your name"
                maxLength={NAME_MAX}
                className="h-10 min-w-0 flex-1 rounded-lg border bg-transparent px-2.5 text-[16px] outline-none focus:ring-1 sm:h-9 sm:text-[12.5px]"
                style={{ borderColor: 'var(--ta-slate)', color: 'var(--ta-ink)' }}
              />
              <button
                onClick={saveName}
                disabled={!name.trim()}
                className="flex h-10 shrink-0 items-center gap-1 rounded-lg px-3 text-[12px] font-semibold text-white disabled:opacity-40 sm:h-9"
                style={{ backgroundColor: 'var(--ta-accent)' }}
              >
                <Check size={14} /> Save name
              </button>
            </div>
          ) : (
            <div className="mb-1.5 flex h-10 items-center gap-2 rounded-lg px-1 sm:h-9">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: colorFor(name) }}>
                {name.trim().charAt(0).toUpperCase()}
              </span>
              <p className="min-w-0 flex-1 truncate text-[12px]">
                Commenting as <span className="font-bold">{name}</span>
              </p>
              <button onClick={() => setEditingName(true)} className="flex h-8 shrink-0 items-center gap-1 rounded-md px-2 text-[11px] font-semibold hover:bg-black/10" style={{ color: 'var(--ta-accent)' }}>
                <Pencil size={11} /> Change
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, COMMENT_MAX))}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send() } }}
              placeholder="Write your opinion…"
              aria-label="Your opinion"
              rows={2}
              className="min-h-[52px] max-h-32 flex-1 resize-none rounded-lg border bg-transparent px-2.5 py-2 text-[16px] outline-none focus:ring-1 sm:text-[12.5px]"
              style={{ borderColor: 'var(--ta-slate)', color: 'var(--ta-ink)' }}
            />
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={send}
              disabled={!canSend}
              aria-label="Send comment"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white disabled:opacity-40 sm:h-10 sm:w-10"
              style={{ background: 'linear-gradient(135deg, var(--ta-accent), color-mix(in srgb, var(--ta-accent) 72%, #000))' }}
            >
              {busy ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
            </motion.button>
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px]" style={{ color: 'var(--ta-slate)' }}>
            <span className={err ? 'text-[#c1443c]' : ''}>{err || (editingName ? 'Name is saved on this device — you won\u2019t need to type it again' : 'Public — everyone with this link can see it')}</span>
            <span>{text.length}/{COMMENT_MAX}</span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
