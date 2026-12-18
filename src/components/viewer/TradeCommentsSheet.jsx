import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion'
import { ZoomIn, CornerDownRight, SmilePlus, X, Send, Trash2, MessagesSquare, Loader2, Check, Pencil } from 'lucide-react'
import { useUiStore } from '../../store/uiStore'
import { postComment, removeComment, toggleReaction, REACTION_EMOJIS, getSavedCommentName, saveCommentName, COMMENT_MAX, NAME_MAX } from '../../lib/tradeComments'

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


// Apple-style critically damped springs: no wobble for UI that just moves, a touch of
// bounce only where the user's own tap caused it (reaction pop).
const SHEET_SPRING = { type: 'spring', stiffness: 460, damping: 42, mass: 0.85 }
const POP_SPRING = { type: 'spring', stiffness: 620, damping: 26 }
const ROW_SPRING = { type: 'spring', stiffness: 520, damping: 40 }

// One reaction chip: emoji + count. Count rolls up/down when it changes.
function ReactionChip({ emoji, n, mine, onTap, reduce }) {
  return (
    <motion.button
      type="button"
      layout={!reduce}
      onClick={onTap}
      aria-pressed={mine}
      aria-label={`${emoji} ${n}`}
      initial={reduce ? false : { scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
      whileTap={reduce ? undefined : { scale: 0.86 }}
      transition={POP_SPRING}
      className="flex h-6 items-center gap-1 rounded-full border px-1.5 text-[11px] font-semibold"
      style={{
        borderColor: mine ? 'var(--ta-accent)' : 'color-mix(in srgb, var(--ta-slate) 40%, transparent)',
        backgroundColor: mine ? 'color-mix(in srgb, var(--ta-accent) 16%, transparent)' : 'transparent',
        color: mine ? 'var(--ta-accent)' : 'var(--ta-ink)',
      }}
    >
      <span className="text-[13px] leading-none">{emoji}</span>
      <span className="relative inline-flex h-[14px] min-w-[8px] items-center overflow-hidden tabular-nums">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={n}
            initial={reduce ? false : { y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { y: -10, opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            {n}
          </motion.span>
        </AnimatePresence>
      </span>
    </motion.button>
  )
}

function CommentRow({ c, isReply, reduce, deletingId, onDelete, onReply, onReact }) {
  const [picker, setPicker] = useState(false)
  const reactions = c.reactions || {}
  const keys = Object.keys(reactions).filter((k) => reactions[k]?.n > 0)
  return (
    <motion.li
      layout={reduce ? false : 'position'}
      initial={reduce ? false : { opacity: 0, y: 14, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0, marginTop: 0 }}
      transition={ROW_SPRING}
      className="flex gap-2"
    >
      <span className={`mt-0.5 flex shrink-0 items-center justify-center rounded-full font-bold text-white ${isReply ? 'h-6 w-6 text-[10px]' : 'h-7 w-7 text-[11px]'}`} style={{ backgroundColor: colorFor(c.author_name) }}>
        {c.author_name.trim().charAt(0).toUpperCase() || '?'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[11px]">
          <span className="truncate font-bold">{c.author_name}</span>
          <span style={{ color: 'var(--ta-slate)' }} title={new Date(c.created_at).toLocaleString()}>{timeAgo(c.created_at)}</span>
          {c.can_delete && (
            <button
              onClick={() => onDelete(c.id)}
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

        <div className="relative mt-1 flex flex-wrap items-center gap-1">
          <AnimatePresence initial={false}>
            {keys.map((k) => (
              <ReactionChip key={k} emoji={k} n={reactions[k].n} mine={!!reactions[k].mine} reduce={reduce} onTap={() => onReact(c.id, k)} />
            ))}
          </AnimatePresence>

          <motion.button
            type="button"
            whileTap={reduce ? undefined : { scale: 0.88 }}
            onClick={() => setPicker((v) => !v)}
            aria-label="Add reaction"
            aria-expanded={picker}
            className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-black/10"
            style={{ color: 'var(--ta-slate)' }}
          >
            <SmilePlus size={14} />
          </motion.button>
          <button
            type="button"
            onClick={() => onReply(c)}
            className="flex h-6 items-center gap-1 rounded-full px-1.5 text-[11px] font-semibold hover:bg-black/10"
            style={{ color: 'var(--ta-slate)' }}
          >
            <CornerDownRight size={12} /> Reply
          </button>

        </div>
        {/* Emoji picker — unfolds in the flow (never clipped by the scroll area) */}
        <AnimatePresence initial={false}>
          {picker && (
            <motion.div
              initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
              animate={reduce ? { opacity: 1 } : { height: 38, opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
              transition={ROW_SPRING}
              className="overflow-hidden"
            >
              <div className="mt-1 inline-flex gap-0.5 rounded-full border p-0.5" style={{ backgroundColor: 'var(--ta-bg)', borderColor: 'color-mix(in srgb, var(--ta-slate) 40%, transparent)' }}>
                {REACTION_EMOJIS.map((e, i) => (
                  <motion.button
                    key={e}
                    type="button"
                    initial={reduce ? false : { opacity: 0, y: 8, scale: 0.6 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ ...POP_SPRING, delay: reduce ? 0 : i * 0.025 }}
                    whileHover={reduce ? undefined : { scale: 1.2, y: -2 }}
                    whileTap={reduce ? undefined : { scale: 0.85 }}
                    onClick={() => { setPicker(false); onReact(c.id, e) }}
                    aria-label={`React ${e}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[18px] leading-none"
                  >
                    {e}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.li>
  )
}

// Comment thread for one trade card on a Public Opinion link. A bottom sheet on
// phones, a centred dialog from `sm` up. Visitors need no account — just a name.
export default function TradeCommentsSheet({ trade, shareId, comments, onClose, onPosted, onDeleted, onReactionsChanged, maskCorner = true }) {
  // Name is remembered on this device (localStorage): typed once, then every later
  // visit shows "Commenting as <name> · Change" instead of an empty field.
  const [name, setName] = useState(getSavedCommentName)
  const [editingName, setEditingName] = useState(() => !getSavedCommentName())
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [deletingId, setDeletingId] = useState(null)
  const listRef = useRef(null)
  const taRef = useRef(null)
  const reduce = useReducedMotion()
  const dragControls = useDragControls()
  const [replyTo, setReplyTo] = useState(null) // { id, name }

  // Threads: roots in time order, replies (one level) under their root.
  const { roots, repliesOf } = useMemo(() => {
    const ids = new Set(comments.map((c) => c.id))
    const map = new Map()
    const rs = []
    for (const c of comments) {
      if (c.parent_id && ids.has(c.parent_id)) {
        if (!map.has(c.parent_id)) map.set(c.parent_id, [])
        map.get(c.parent_id).push(c)
      } else rs.push(c)
    }
    return { roots: rs, repliesOf: map }
  }, [comments])
  // Chart images of this trade (setup + result), tap to open the zoom viewer.
  const charts = [
    { url: trade.screenshotUrl, label: 'Setup' },
    { url: trade.resultImageUrl, label: 'Result' },
  ].filter((c) => c.url)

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

  // Optimistic: the chip flips instantly, then the server's answer replaces it (revert on error).
  const react = async (id, emoji) => {
    const cur = comments.find((c) => c.id === id)
    if (!cur) return
    const before = cur.reactions || {}
    const had = !!before[emoji]?.mine
    const nextN = Math.max(0, (before[emoji]?.n || 0) + (had ? -1 : 1))
    const next = { ...before }
    if (nextN === 0) delete next[emoji]
    else next[emoji] = { n: nextN, mine: !had }
    onReactionsChanged?.(id, next)
    const { data, error } = await toggleReaction(id, emoji)
    if (error) { onReactionsChanged?.(id, before); setErr(error); return }
    onReactionsChanged?.(id, data)
  }

  const startReply = (c) => {
    setReplyTo({ id: c.id, name: c.author_name })
    setTimeout(() => taRef.current?.focus(), 30)
  }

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
    const { data, error } = await postComment({ shareId, tradeId: trade.id, name: name.trim(), body: text.trim(), parentId: replyTo?.id || null })
    setBusy(false)
    if (error) { setErr(error); return }
    saveCommentName(name.trim())
    setEditingName(false)
    setText('')
    setReplyTo(null)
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
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={reduce ? { opacity: 0 } : { y: '100%' }}
        animate={reduce ? { opacity: 1 } : { y: 0 }}
        exit={reduce ? { opacity: 0 } : { y: '100%' }}
        transition={SHEET_SPRING}
        // Pull the grabber / header down to dismiss: follows the finger 1:1, then the
        // release velocity decides (projected landing point), like a native sheet.
        drag={reduce ? false : 'y'}
        dragListener={false}
        dragControls={dragControls}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.7 }}
        dragMomentum={false}
        onDragEnd={(_, info) => { if (info.offset.y + info.velocity.y * 0.2 > 140) onClose() }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Comments on ${trade.pair}`}
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border shadow-2xl sm:max-h-[82vh] sm:max-w-[460px] sm:rounded-2xl"
        // Always the liquid-glass look, whatever the theme: translucent surface + blur + bright top edge.
        style={{
          backgroundColor: 'color-mix(in srgb, var(--ta-surface) 72%, transparent)',
          backdropFilter: 'blur(26px) saturate(180%)',
          WebkitBackdropFilter: 'blur(26px) saturate(180%)',
          borderColor: 'color-mix(in srgb, var(--ta-slate) 55%, transparent)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.55), 0 -10px 40px rgba(0,0,0,0.25)',
          color: 'var(--ta-ink)',
        }}
      >
        {/* Header (also the drag handle on phones) */}
        <div
          onPointerDown={(e) => { if (!reduce && !e.target.closest('button')) dragControls.start(e) }}
          className="shrink-0 touch-none border-b" style={{ borderColor: 'var(--ta-slate)' }}
        >
          <span aria-hidden className="mx-auto mt-1.5 block h-1 w-9 rounded-full sm:hidden" style={{ backgroundColor: 'color-mix(in srgb, var(--ta-slate) 50%, transparent)' }} />
        <div className="flex items-center gap-2 px-3.5 py-2.5">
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
        </div>

        {/* Chart image(s) — tap to open the full-screen zoom viewer */}
        {charts.length > 0 && (
          <div className="ta-scroll flex shrink-0 justify-center gap-2 overflow-x-auto border-b px-3.5 py-2" style={{ borderColor: 'var(--ta-slate)', backgroundColor: 'var(--ta-bg)' }}>
            {charts.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => (charts.length > 1 ? useUiStore.getState().openImageGallery(charts.map((x) => ({ url: x.url, label: x.label })), charts.findIndex((x) => x.label === c.label)) : useUiStore.getState().openImageLightbox(c.url))}
                title={`Zoom ${c.label.toLowerCase()} chart`}
                aria-label={`Zoom ${c.label} chart`}
                className="group relative inline-block shrink-0 cursor-zoom-in overflow-hidden rounded-lg border"
                style={{ borderColor: 'var(--ta-slate)' }}
              >
                <img src={c.url} alt={`${c.label} chart`} className="block max-h-[17dvh] max-w-full object-contain" style={{ maxWidth: charts.length > 1 ? '60vw' : '100%' }} />
                {maskCorner && (
                  <span aria-hidden className="pointer-events-none absolute left-0 top-0 h-[6%] w-[16%] backdrop-blur-[6px]" style={{ background: 'rgba(150,150,150,0.4)' }} />
                )}
                <span className="absolute left-1 bottom-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">{c.label}</span>
                <span className="absolute bottom-1 right-1 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold text-white"><ZoomIn size={10} /> Zoom</span>
              </button>
            ))}
          </div>
        )}

        {/* Thread */}
        <div ref={listRef} className="ta-scroll min-h-[120px] flex-1 overflow-y-auto px-3.5 py-3">
          {comments.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 py-8 text-center">
              <span className="text-3xl">💬</span>
              <p className="text-[12px] font-semibold">Koi opinion nahi abhi tak</p>
              <p className="max-w-[240px] text-[11px]" style={{ color: 'var(--ta-slate)' }}>Is trade par apna opinion neeche likho — setup, entry, SL, kuch bhi.</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3.5">
              <AnimatePresence initial={false}>
                {roots.map((c) => {
                  const kids = repliesOf.get(c.id) || []
                  return (
                    <li key={c.id} className="list-none">
                      <ul className="flex flex-col gap-2.5">
                        <CommentRow c={c} reduce={reduce} deletingId={deletingId} onDelete={del} onReply={startReply} onReact={react} />
                        {kids.length > 0 && (
                          <li className="ml-3.5 border-l-2 pl-2.5" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 30%, transparent)' }}>
                            <ul className="flex flex-col gap-2.5">
                              <AnimatePresence initial={false}>
                                {kids.map((k) => (
                                  <CommentRow key={k.id} c={k} isReply reduce={reduce} deletingId={deletingId} onDelete={del} onReply={startReply} onReact={react} />
                                ))}
                              </AnimatePresence>
                            </ul>
                          </li>
                        )}
                      </ul>
                    </li>
                  )
                })}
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
          <AnimatePresence initial={false}>
            {replyTo && (
              <motion.div
                key="replying"
                initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                animate={reduce ? { opacity: 1 } : { height: 28, opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                transition={ROW_SPRING}
                className="mb-1 flex items-center gap-1.5 overflow-hidden rounded-lg px-2 text-[11px]"
                style={{ backgroundColor: 'color-mix(in srgb, var(--ta-accent) 12%, transparent)', color: 'var(--ta-accent)' }}
              >
                <CornerDownRight size={12} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">Replying to <b>{replyTo.name}</b></span>
                <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply" className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-black/10"><X size={12} /></button>
              </motion.div>
            )}
          </AnimatePresence>
          <div className="flex items-end gap-2">
            <textarea
              ref={taRef}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, COMMENT_MAX))}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send() } }}
              placeholder={replyTo ? `Reply to ${replyTo.name}…` : 'Write your opinion…'}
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
