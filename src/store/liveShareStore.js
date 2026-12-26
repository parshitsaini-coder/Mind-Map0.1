import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  upsertLiveShare,
  pushLiveShareUpdate,
  endLiveShare,
  readGuestOps,
  pushIfUnchanged,
  saveLiveSharePermissions,
} from '../lib/liveShare'
import { applyOps } from '../lib/liveOps'
import { useMapStore } from './mapStore'
import { useUiStore } from './uiStore'
import { buildSharePayload } from '../utils/exportShareLink'

// Remembers, per project, which live share link (if any) is currently
// active — just the small pointer (id/expiry/ended-at), not the map data
// itself, so this stays tiny in localStorage and survives page reloads on
// the owner's own browser (App.jsx's auto-sync effect reads it to know
// whether to push edits up to Supabase).
// Highest guest edit already applied here, per link.
const appliedSeq = {}
let queue = Promise.resolve()

// Brings guest edits into the owner's open map, then pushes the result. Runs
// one at a time so the timer and the autosave can't overlap.
async function syncEditable(projectId, linkId, forcePush, themeName) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await readGuestOps(linkId)
    if (!row) return false
    const map = useMapStore.getState()
    if ((map.activeProjectId || 'default') !== projectId) return true
    const fresh = (row.guest_ops || []).filter((op) => op.seq > (appliedSeq[linkId] || 0))
    if (!fresh.length && !forcePush && !row.guest_ops?.length) return true
    if (fresh.length) {
      map.pushSnapshot() // Ctrl+Z undoes a guest's change
      useMapStore.setState(applyOps(map, fresh))
      appliedSeq[linkId] = row.guest_seq
      const names = [...new Set(fresh.map((op) => op.by))].join(', ')
      useMapStore.getState().logActivity(`✏️ ${names} edited via the live link`)
      useUiStore.getState().showToast(`${names} edited your map — Ctrl+Z to undo`)
    }
    const { nodes, edges } = useMapStore.getState()
    if (await pushIfUnchanged(linkId, buildSharePayload(nodes, edges, themeName), row.guest_seq)) return true
  }
  return true
}

export const useLiveShareStore = create(
  persist(
    (set, get) => ({
      // { [projectId]: { id, expiryValue, expiresAt, endedAt } }
      links: {},

      // Null once expired/ended, even before the next Supabase round trip
      // confirms it — keeps the UI honest without waiting on a request.
      getActiveLink: (projectId) => {
        const link = get().links[projectId]
        if (!link || link.endedAt) return null
        if (link.expiresAt && new Date(link.expiresAt) < new Date()) return null
        return link
      },

      // Creates a new live link, or updates the existing one for this
      // project (new expiry, latest content) and keeps the same URL.
      createOrUpdate: async ({ userId, projectId, nodes, edges, expiryValue, themeName, permissions }) => {
        if (!projectId) return { error: 'Open a project first.' }
        const existing = get().links[projectId]
        const payload = buildSharePayload(nodes, edges, themeName)
        const result = await upsertLiveShare({
          userId,
          projectId,
          payload,
          expiryValue,
          existingId: existing && !existing.endedAt ? existing.id : null,
        })
        if (result.error) return { error: result.error }
        set((s) => ({
          links: {
            ...s.links,
            [projectId]: { id: result.id, expiryValue, expiresAt: result.expiresAt, endedAt: null },
          },
        }))
        // Always written (also when off), so a re-created link never keeps old rights.
        const saved = permissions ? await get().setPermissions(projectId, permissions) : {}
        return { id: result.id, warning: permissions?.edit ? saved.error : undefined }
      },

      // Debounced push from App.jsx on every map change — no-op unless this
      // project currently has an active (not ended/expired) live link.
      pushUpdate: async (projectId, nodes, edges, themeName) => {
        const link = get().getActiveLink(projectId)
        if (!link) return
        if (link.permissions?.edit) {
          queue = queue.then(() => syncEditable(projectId, link.id, true, themeName)).catch(() => {})
          return
        }
        await pushLiveShareUpdate(link.id, buildSharePayload(nodes, edges, themeName))
      },

      // Polled by App.jsx so guest edits show up while the owner is just looking.
      pullGuestEdits: (projectId, themeName) => {
        const link = get().getActiveLink(projectId)
        if (!link?.permissions?.edit) return
        queue = queue.then(() => syncEditable(projectId, link.id, false, themeName)).catch(() => {})
      },

      setPermissions: async (projectId, permissions) => {
        const link = get().getActiveLink(projectId)
        if (!link) return {}
        // Take in pending edits before editing is switched off.
        if (link.permissions?.edit) get().pullGuestEdits(projectId, useUiStore.getState().themeName)
        const result = await saveLiveSharePermissions(link.id, permissions)
        if (!result.error) {
          set((s) => ({ links: { ...s.links, [projectId]: { ...s.links[projectId], permissions } } }))
        }
        return result
      },

      endSession: async (projectId) => {
        const link = get().links[projectId]
        if (!link) return
        await endLiveShare(link.id)
        set((s) => ({
          links: { ...s.links, [projectId]: { ...link, endedAt: new Date().toISOString() } },
        }))
      },
    }),
    { name: 'mindmap-live-shares' }
  )
)
