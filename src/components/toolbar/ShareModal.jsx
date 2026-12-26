import { useEffect, useState } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import QRCode from 'qrcode'
import { X, Link2, Radio, Copy, Square, Check, QrCode, Users, Camera } from 'lucide-react'
import { useUiStore } from '../../store/uiStore'
import { useMapStore } from '../../store/mapStore'
import { useAuthStore } from '../../store/authStore'
import { useLiveShareStore } from '../../store/liveShareStore'
import { buildShareUrl } from '../../utils/exportShareLink'
import { LIVE_EXPIRY_OPTIONS } from '../../lib/liveShare'
import { isSupabaseConfigured } from '../../lib/supabaseClient'
import { PERMISSION_KEYS, DEFAULT_PERMISSIONS } from '../../lib/liveOps'

async function copyToClipboard(url) {
  try {
    await navigator.clipboard.writeText(url)
    return true
  } catch {
    window.prompt('Copy this link:', url)
    return false
  }
}

function liveShareUrl(id) {
  const url = new URL(window.location.href)
  url.search = ''
  url.searchParams.set('live', id)
  return url.toString()
}

const primary =
  'flex w-full items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold text-[var(--color-ink)] transition-transform duration-150 ease-out active:scale-[0.97] disabled:opacity-50'

function Switch({ checked, onChange, label, hint, strong }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 py-1.5 text-left"
    >
      <span>
        <span className={`block text-xs ${strong ? 'font-semibold' : 'font-medium'} text-[var(--color-ink)]`}>{label}</span>
        <span className="block text-[11px] leading-snug text-[var(--color-slate)]">{hint}</span>
      </span>
      <span
        className="relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150"
        style={{ backgroundColor: checked ? '#3fa66a' : 'var(--color-sage)' }}
      >
        <span
          className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
          style={{ transform: checked ? 'translateX(16px)' : 'translateX(0)' }}
        />
      </span>
    </button>
  )
}

function Permissions({ value, onChange }) {
  return (
    <div className="rounded-lg border px-3 py-1" style={{ borderColor: 'var(--color-sage)' }}>
      <Switch
        strong
        label="Allow editing"
        hint={value.edit ? 'Anyone with the link can change this map' : 'Visitors can only view'}
        checked={value.edit}
        onChange={(edit) => onChange({ ...value, edit })}
      />
      {value.edit && (
        <div className="border-t pt-1" style={{ borderColor: 'var(--color-sage)' }}>
          {PERMISSION_KEYS.map((p) => (
            <Switch key={p.key} label={p.label} hint={p.hint} checked={!!value[p.key]} onChange={(on) => onChange({ ...value, [p.key]: on })} />
          ))}
        </div>
      )}
    </div>
  )
}

function LinkBox({ url }) {
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState(null)
  const copy = async () => {
    if (await copyToClipboard(url)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    }
  }
  const toggleQr = async () => setQr(qr ? null : await QRCode.toDataURL(url, { width: 176, margin: 1 }))
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1 rounded-lg border p-1" style={{ borderColor: 'var(--color-sage)' }}>
        <input
          readOnly
          value={url}
          aria-label="Live link"
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 bg-transparent px-2 text-[11px] text-[var(--color-slate)] outline-none"
        />
        <button onClick={toggleQr} aria-label="Show QR code" aria-pressed={!!qr} className="rounded-md p-1.5 hover:bg-[var(--color-sage)]">
          <QrCode size={14} />
        </button>
        <button onClick={copy} className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold" style={{ backgroundColor: 'var(--color-accent)' }}>
          {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      {qr && <img src={qr} alt="QR code for the live link" className="mx-auto h-44 w-44 rounded-lg" />}
    </div>
  )
}

function OneTimeTab() {
  const nodes = useMapStore((s) => s.nodes)
  const edges = useMapStore((s) => s.edges)
  const themeName = useUiStore((s) => s.themeName)
  const showToast = useUiStore((s) => s.showToast)
  const [busy, setBusy] = useState(false)

  const handleCopy = async () => {
    setBusy(true)
    const result = buildShareUrl(nodes, edges, themeName)
    setBusy(false)
    if (result.error) {
      showToast(result.error)
      return
    }
    const copied = await copyToClipboard(result.url)
    showToast(result.warning || (copied ? 'View-only link copied to clipboard' : 'Link ready — copy it above'))
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs leading-snug text-[var(--color-slate)]">
        A snapshot of the map exactly as it is right now, encoded straight into the link — works for anyone, no
        account needed. Later edits you make here won't show up for people who already have this link.
      </p>
      <button
        onClick={handleCopy}
        disabled={busy}
        className="flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold text-[var(--color-ink)] hover:opacity-90 disabled:opacity-50"
        style={{ backgroundColor: 'var(--color-accent)' }}
      >
        <Copy size={13} /> {busy ? 'Building link…' : 'Copy one-time link'}
      </button>
    </div>
  )
}

function LiveTab() {
  const nodes = useMapStore((s) => s.nodes)
  const edges = useMapStore((s) => s.edges)
  const activeProjectId = useMapStore((s) => s.activeProjectId)
  const themeName = useUiStore((s) => s.themeName)
  const authUser = useAuthStore((s) => s.user)
  const toggleAuthModal = useUiStore((s) => s.toggleAuthModal)
  const showToast = useUiStore((s) => s.showToast)
  const getActiveLink = useLiveShareStore((s) => s.getActiveLink)
  const createOrUpdate = useLiveShareStore((s) => s.createOrUpdate)
  const endSession = useLiveShareStore((s) => s.endSession)
  // Subscribed only so this tab re-renders after create/end (getActiveLink
  // itself isn't reactive state) — value itself is unused.
  useLiveShareStore((s) => s.links)
  const [expiryValue, setExpiryValue] = useState('24h')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState(DEFAULT_PERMISSIONS)
  const setPermissions = useLiveShareStore((s) => s.setPermissions)

  const projectId = activeProjectId || 'default'
  const activeLink = getActiveLink(projectId)

  if (!isSupabaseConfigured) {
    return (
      <p className="text-xs leading-snug text-[var(--color-slate)]">
        Live links need cloud save set up (Supabase keys) — see <code>SUPABASE_SETUP.md</code>. Use the one-time
        link in the meantime.
      </p>
    )
  }

  if (!authUser) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-xs leading-snug text-[var(--color-slate)]">
          A live link stays in sync with your edits, so it needs somewhere to save to. Log in to create one.
        </p>
        <button
          onClick={() => {
            useUiStore.getState().toggleShareModal()
            toggleAuthModal()
          }}
          className="rounded-md border border-[var(--color-slate)] py-1.5 text-xs hover:bg-[var(--color-sage)]/40"
        >
          Log in / sign up
        </button>
      </div>
    )
  }

  const handleCreate = async () => {
    setBusy(true)
    const result = await createOrUpdate({ userId: authUser.id, projectId, nodes, edges, expiryValue, themeName, permissions: draft })
    setBusy(false)
    if (result.error) {
      showToast(result.error)
      return
    }
    const copied = await copyToClipboard(liveShareUrl(result.id))
    showToast(result.warning || (copied ? 'Live link copied — it updates as you edit' : 'Live link ready — copy it above'))
  }

  const changePermissions = async (next) => {
    const result = await setPermissions(projectId, next)
    if (result.error) showToast(result.error)
  }

  const handleEnd = async () => {
    if (!window.confirm('End this live link? Anyone with it will see "link ended" from now on.')) return
    setBusy(true)
    await endSession(projectId)
    setBusy(false)
    showToast('Live link ended')
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs leading-snug text-[var(--color-slate)]">
        A short link to the latest version of this map. Turn on editing to let people work on it with you.
      </p>

      {activeLink ? (
        <>
          <div
            className="flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium"
            style={{ borderColor: 'var(--color-sage)', color: 'var(--color-ink)' }}
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#3fa66a] opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#3fa66a]" />
            </span>
            Live —{' '}
            {activeLink.expiresAt
              ? `expires ${new Date(activeLink.expiresAt).toLocaleString()}`
              : 'no expiry'}
          </div>
          <LinkBox url={liveShareUrl(activeLink.id)} />
          <Permissions value={{ ...DEFAULT_PERMISSIONS, ...activeLink.permissions }} onChange={changePermissions} />
          <button
            onClick={handleEnd}
            disabled={busy}
            className="flex items-center justify-center gap-1.5 rounded-md border border-[#c1443c] py-1.5 text-xs text-[#c1443c] hover:bg-[#c1443c]/10 disabled:opacity-50"
          >
            <Square size={11} /> End live session
          </button>
        </>
      ) : (
        <>
          <Permissions value={draft} onChange={setDraft} />
          <div>
            <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-[var(--color-slate)]">Expires after</p>
            <div className="flex flex-wrap gap-1.5">
              {LIVE_EXPIRY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setExpiryValue(opt.value)}
                  aria-pressed={expiryValue === opt.value}
                  className="rounded-full border px-3 py-1 text-[11px] transition-colors duration-150"
                  style={{
                    borderColor: expiryValue === opt.value ? 'var(--color-ink)' : 'var(--color-sage)',
                    backgroundColor: expiryValue === opt.value ? 'var(--color-ink)' : 'transparent',
                    color: expiryValue === opt.value ? 'var(--color-cream)' : 'var(--color-ink)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={handleCreate}
            disabled={busy}
            className={primary}
            style={{ backgroundColor: 'var(--color-accent)' }}
          >
            <Radio size={13} /> {busy ? 'Creating…' : 'Create live link'}
          </button>
        </>
      )}
    </div>
  )
}

export default function ShareModal() {
  const open = useUiStore((s) => s.shareModalOpen)
  const toggle = useUiStore((s) => s.toggleShareModal)
  const [tab, setTab] = useState('live') // 'once' | 'live'
  const reduce = useReducedMotion()
  const closed = { opacity: 0, transform: reduce ? 'scale(1)' : 'scale(0.96)' }
  const ease = [0.23, 1, 0.32, 1]

  useEffect(() => {
    if (!open) return undefined
    const esc = (e) => e.key === 'Escape' && toggle()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open, toggle])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={toggle}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Share mind map"
            initial={closed}
            animate={{ opacity: 1, transform: 'scale(1)' }}
            exit={closed}
            transition={{ duration: 0.22, ease }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border shadow-2xl"
            style={{ backgroundColor: 'var(--color-cream)', borderColor: 'var(--color-sage)' }}
          >
            <div className="flex items-center justify-between px-5 pb-3 pt-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>
                <span className="rounded-lg p-1.5" style={{ backgroundColor: 'var(--color-accent)' }}>
                  <Link2 size={14} />
                </span>
                Share mind map
              </h2>
              <button onClick={toggle} aria-label="Close" className="rounded-full p-1.5 hover:bg-[var(--color-sage)]">
                <X size={15} />
              </button>
            </div>

            <div className="relative mx-5 flex rounded-lg p-1 text-xs" style={{ backgroundColor: 'var(--color-sage)' }}>
              <span
                aria-hidden
                className="absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-md shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.77,0,0.175,1)] motion-reduce:transition-none"
                style={{ backgroundColor: 'var(--color-cream)', transform: tab === 'live' ? 'translateX(100%)' : 'translateX(0)' }}
              />
              {[['once', 'Snapshot', Camera], ['live', 'Live & collaborate', Users]].map(([key, label, Icon]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  aria-pressed={tab === key}
                  className="relative flex flex-1 items-center justify-center gap-1.5 py-1.5 font-medium text-[var(--color-ink)]"
                >
                  <Icon size={12} /> {label}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto px-5 py-4">{tab === 'once' ? <OneTimeTab /> : <LiveTab />}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
