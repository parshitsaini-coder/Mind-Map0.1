import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createTradeShare, endTradeShare, fetchTradeShareViewCounts, updateTradeShareData, fetchOwnActiveTradeShares, fetchOwnTradeShares, updateTradeShareMeta, deleteTradeShare, describeStoredFilters, LIVE_EXPIRY_OPTIONS } from '../lib/tradeShare'
import { fetchCommentCounts } from '../lib/tradeComments'
import { useUiStore } from './uiStore'
import { applyFilters } from '../utils/tradeFilters'

// Last payload pushed per link — skips network writes when nothing changed.
const lastSynced = new Map()
let warned = false

// Remembers every Trade Journal share link this browser has created — just
// the small pointer (id/expiry/summary), never the trade snapshot itself —
// so the Share popup can list "your active links" and end one, and the
// Share button can show a small live-count badge. Separate from
// liveShareStore (the mind-map's own live-link feature) since a person can
// have several of these alive at once instead of one-per-project.
export const useTradeShareStore = create(
  persist(
    (set, get) => ({
      // [{ id, expiryValue, expiresAt, endedAt, createdAt, summary }]
      links: [],

      activeLinks: () => {
        const now = Date.now()
        return get().links.filter(
          (l) => !l.endedAt && (!l.expiresAt || new Date(l.expiresAt).getTime() > now)
        )
      },

      create: async ({ userId, trades, validationRules, filters, themeName, expiryValue, summary }) => {
        // summary + trade count ride along inside `filters` so every device can title the link
        const stored = { ...filters, summary, tradeCount: trades.length }
        const result = await createTradeShare({ userId, trades, validationRules, filters: stored, themeName, expiryValue })
        if (result.error) return { error: result.error }
        set((s) => ({
          links: [
            {
              id: result.id,
              expiryValue,
              expiresAt: result.expiresAt,
              endedAt: null,
              createdAt: new Date().toISOString(),
              summary,
              filters: stored,
              viewCount: 0,
            },
            ...s.links,
          ],
        }))
        return { id: result.id }
      },

      // Keeps every active link in step with the owner's trades: re-applies
      // each link's saved filters to the current trades and uploads the
      // result when it changed. Called (debounced) from App on any edit.
      // Returns { found, updated, error } so callers (the "Sync now" button)
      // can tell the person exactly what happened.
      syncActiveLinks: async ({ userId, trades, validationRules, force = false }) => {
        const rows = await fetchOwnActiveTradeShares(userId)
        const result = { found: rows.length, updated: 0, error: null }
        for (const row of rows) {
          let shared = applyFilters(trades, row.filters || {})
          // "Validation details" off: remembered on the link itself. Older
          // links didn't store it, so fall back to what's already published
          // — a hidden link's trades carry no validationRuleIds key at all.
          const hideValidation =
            row.filters?.hideValidation ?? (row.first_trade ? !('validationRuleIds' in row.first_trade) : false)
          if (hideValidation) shared = shared.map(({ validationRuleIds, validationScore, ...rest }) => rest)
          const ruleIds = new Set(hideValidation ? [] : shared.flatMap((t) => t.validationRuleIds || []))
          const rules = validationRules.filter((r) => ruleIds.has(r.id))
          const payload = JSON.stringify([shared, rules])
          if (!force && lastSynced.get(row.id) === payload) continue
          const { error } = await updateTradeShareData(row.id, { trades: shared, validationRules: rules, filters: { ...(row.filters || {}), tradeCount: shared.length } })
          if (error) {
            console.warn('[trade share sync]', row.id, error)
            result.error = error
            if (!warned) { warned = true; useUiStore.getState().showToast(`Share link sync failed: ${error}`) }
          } else {
            lastSynced.set(row.id, payload)
            result.updated += 1
          }
        }
        return result
      },

      lastPulledAt: null,
      pulling: false,

      // Rebuilds the whole list from the server, so a link made on another device or browser shows up
      // here too. View + comment counts come in the same round trip.
      pullFromServer: async (userId) => {
        if (!userId || get().pulling) return false
        set({ pulling: true })
        const [rows, comments] = await Promise.all([fetchOwnTradeShares(userId), fetchCommentCounts(userId)])
        if (!rows) { set({ pulling: false }); return false }
        const local = new Map(get().links.map((l) => [l.id, l]))
        set({
          pulling: false,
          lastPulledAt: Date.now(),
          links: rows.map((r) => {
            const old = local.get(r.id)
            const f = r.filters || {}
            return {
              id: r.id,
              expiryValue: old?.expiryValue,
              expiresAt: r.expires_at,
              endedAt: r.ended_at,
              createdAt: r.created_at,
              summary: f.summary || old?.summary || describeStoredFilters(f),
              filters: f,
              viewCount: r.view_count || 0,
              commentCount: comments[r.id] || 0,
              tradeCount: f.tradeCount ?? null,
            }
          }),
        })
        return true
      },

      // Settings edits — written to the server first, local copy follows on success.
      updateSettings: async (id, patch) => {
        const link = get().links.find((l) => l.id === id)
        if (!link) return { error: 'Link not found' }
        const filters = { ...(link.filters || {}), ...patch }
        const { error } = await updateTradeShareMeta(id, { filters })
        if (error) return { error }
        set((s) => ({ links: s.links.map((l) => (l.id === id ? { ...l, filters, summary: filters.summary || l.summary } : l)) }))
        return {}
      },

      // value: an expiry preset value ('24h', '7d', '30d', 'never'). Extends from whichever is later: now or the current expiry.
      extendExpiry: async (id, value) => {
        const opt = LIVE_EXPIRY_OPTIONS.find((o) => o.value === value)
        if (!opt) return { error: 'Unknown expiry' }
        const link = get().links.find((l) => l.id === id)
        const base = Math.max(Date.now(), link?.expiresAt ? new Date(link.expiresAt).getTime() : 0)
        const expiresAt = opt.ms == null ? null : new Date(base + opt.ms).toISOString()
        const { error } = await updateTradeShareMeta(id, { expiresAt })
        if (error) return { error }
        set((s) => ({ links: s.links.map((l) => (l.id === id ? { ...l, expiresAt } : l)) }))
        return {}
      },

      // Brings an ended / expired link back to life (expiry preset counted from now).
      restore: async (id, value = '7d') => {
        const opt = LIVE_EXPIRY_OPTIONS.find((o) => o.value === value)
        const expiresAt = !opt || opt.ms == null ? null : new Date(Date.now() + opt.ms).toISOString()
        const { error } = await updateTradeShareMeta(id, { endedAt: null, expiresAt })
        if (error) return { error }
        set((s) => ({ links: s.links.map((l) => (l.id === id ? { ...l, endedAt: null, expiresAt } : l)) }))
        return {}
      },

      remove: async (id) => {
        const { error } = await deleteTradeShare(id)
        if (error) return { error }
        set((s) => ({ links: s.links.filter((l) => l.id !== id) }))
        return {}
      },

      end: async (id) => {
        await endTradeShare(id)
        set((s) => ({
          links: s.links.map((l) => (l.id === id ? { ...l, endedAt: new Date().toISOString() } : l)),
        }))
      },

      // Pulls the latest "who's viewed this" counts from Supabase and merges
      // them onto the locally-remembered links (view_count itself only ever
      // lives server-side — it climbs every time a visitor opens the link,
      // from any browser, so this browser's own copy would go stale
      // instantly without a refresh). Called when the Share popup opens.
      refreshViewCounts: async (userId) => {
        const [counts, comments] = await Promise.all([fetchTradeShareViewCounts(userId), fetchCommentCounts(userId)])
        if ((!counts || Object.keys(counts).length === 0) && Object.keys(comments).length === 0) return
        set((s) => ({
          links: s.links.map((l) => ({
            ...l,
            ...(l.id in counts ? { viewCount: counts[l.id] } : {}),
            commentCount: comments[l.id] || 0,
          })),
        }))
      },
    }),
    { name: 'trade-analysis-shares', partialize: (s) => ({ links: s.links }) }
  )
)
