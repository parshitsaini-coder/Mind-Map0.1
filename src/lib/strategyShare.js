import { supabase, isSupabaseConfigured } from './supabaseClient'
import { generateShareId, LIVE_EXPIRY_OPTIONS } from './liveShare'
import { ROWS_KEY } from '../utils/strategyRows'

export { LIVE_EXPIRY_OPTIONS }

const SETUP_HINT = 'Run the "strategy_shares" SQL from SUPABASE_SETUP.md (section 3c-3) in Supabase, then try again.'
const EDIT_SETUP_HINT = 'Run supabase-strategy-share-edit.sql (SUPABASE_SETUP.md, section 3c-3b) in Supabase to turn on viewer editing, then try again.'

function expiryToTimestamp(expiryValue) {
  const opt = LIVE_EXPIRY_OPTIONS.find((o) => o.value === expiryValue)
  if (!opt || opt.ms == null) return null
  return new Date(Date.now() + opt.ms).toISOString()
}

// `...?strategyShare=<id>` — the URL a visitor opens.
export function strategyShareUrl(id) {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('strategyShare', id)
  return url.toString()
}

// What a visitor needs, and nothing else: this ONE strategy (name + fields +
// options), its entries (all months, extra rows included) and the list of
// extra-row ids. Other strategies, mind maps and account data never leave.
// `hiddenFields` = field ids the owner chose to hide from viewers. They are
// removed from the column list AND from every row, so the data itself never
// leaves (the owner's own copy is untouched and can be shown again anytime).
export function buildStrategyPayload(strategy, entries, blurChartName = true, hiddenFields = []) {
  if (!strategy) return null
  const hide = new Set(hiddenFields || [])
  let own = entries?.[strategy.id] || {}
  let shared = strategy
  if (hide.size) {
    shared = { ...strategy, fields: strategy.fields.filter((f) => !hide.has(f.id)) }
    const stripped = {}
    for (const [rk, row] of Object.entries(own)) {
      if (!row || typeof row !== 'object') {
        stripped[rk] = row
        continue
      }
      const copy = {}
      for (const [fid, v] of Object.entries(row)) if (!hide.has(fid)) copy[fid] = v
      stripped[rk] = copy
    }
    own = stripped
  }
  return {
    blurChartName: blurChartName !== false,
    hiddenFields: [...hide].filter((id) => strategy.fields.some((f) => f.id === id)),
    strategy: shared,
    entries: own,
    rows: entries?.[ROWS_KEY]?.[strategy.id] || {},
  }
}

const mapError = (error) => {
  const m = error?.message || ''
  if (/allow_edit|edit_seq|edits_applied|edit_strategy_share/i.test(m)) return EDIT_SETUP_HINT
  if (/relation .* does not exist|schema cache|could not find the table/i.test(m)) return SETUP_HINT
  return m || 'Something went wrong.'
}

export async function createStrategyShare({ userId, strategy, entries, themeName, expiryValue, blurChartName = true, hiddenFields = [], allowEdit = false }) {
  if (!isSupabaseConfigured) return { error: 'Cloud save isn’t set up yet (missing Supabase keys) — see SUPABASE_SETUP.md.' }
  if (!userId) return { error: 'Log in first — a share link needs somewhere to save to.' }
  const id = generateShareId()
  const row = {
    id,
    user_id: userId,
    strategy_id: strategy.id,
    strategy_name: strategy.name,
    payload: buildStrategyPayload(strategy, entries, blurChartName, hiddenFields),
    theme_name: themeName,
    expires_at: expiryToTimestamp(expiryValue),
    ended_at: null,
    updated_at: new Date().toISOString(),
    // Only sent when ON, so creating a normal view-only link keeps working
    // even before the edit-mode SQL has been run.
    ...(allowEdit ? { allow_edit: true } : {}),
  }
  const { data, error } = await supabase.from('strategy_shares').insert(row).select('id, expires_at').single()
  if (error) return { error: mapError(error) }
  return { id: data.id, expiresAt: data.expires_at }
}

// Owner side: push the latest DATA into an existing link. The link's settings
// (hidden columns, username blur, theme) were fixed when it was created and are
// never changed here; viewer editing is switched with setStrategyShareEditing.
export async function updateStrategyShareData(id, { strategy, entries }) {
  if (!isSupabaseConfigured || !id) return { error: 'not-configured' }
  const { data: cur, error: readError } = await supabase.from('strategy_shares').select('blur:payload->>blurChartName, hidden:payload->hiddenFields').eq('id', id).maybeSingle()
  // Without the link's own settings, pushing could expose hidden columns, so skip.
  if (readError || !cur) return { error: readError ? mapError(readError) : 'Link not found.' }
  const hidden = Array.isArray(cur.hidden) ? cur.hidden : []
  const { data, error } = await supabase
    .from('strategy_shares')
    .update({
      strategy_name: strategy.name,
      payload: buildStrategyPayload(strategy, entries, cur.blur !== 'false', hidden),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id')
  if (error) return { error: mapError(error) }
  if (!data || data.length === 0) return { error: 'Update blocked (0 rows) — check the strategy_shares RLS policy in SUPABASE_SETUP.md.' }
  return {}
}

// Owner side: change WHAT ONE EXISTING LINK SHOWS — which columns are hidden
// and whether the chart username is blurred — and push a rebuilt payload.
// Hidden columns are stripped from the data itself, so hiding takes effect for
// viewers on their next refresh; showing a column puts its data back.
export async function updateStrategyShareSettings(id, { strategy, entries, blurChartName, hiddenFields }) {
  if (!isSupabaseConfigured || !id) return { error: 'not-configured' }
  const { data, error } = await supabase
    .from('strategy_shares')
    .update({
      strategy_name: strategy.name,
      payload: buildStrategyPayload(strategy, entries, blurChartName, hiddenFields),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id')
  if (error) return { error: mapError(error) }
  if (!data || data.length === 0) return { error: 'Update blocked (0 rows) — check the strategy_shares RLS policy in SUPABASE_SETUP.md.' }
  return {}
}

// Every live link this account owns (optionally for one strategy), with its view count.
export async function fetchOwnStrategyShares(userId, strategyId) {
  if (!isSupabaseConfigured || !userId) return []
  const base = 'id, strategy_id, strategy_name, expires_at, ended_at, view_count, updated_at, created_at, blur:payload->>blurChartName, hidden:payload->hiddenFields'
  const run = async (cols) => {
    let q = supabase.from('strategy_shares').select(cols).eq('user_id', userId).is('ended_at', null).order('created_at', { ascending: false })
    if (strategyId) q = q.eq('strategy_id', strategyId)
    return q
  }
  // Newer columns first; if the edit-mode SQL hasn't been run yet, fall back to the old list.
  let { data, error } = await run(`${base}, allow_edit, edit_seq, edits_applied`)
  if (error) ({ data, error } = await run(base))
  if (error || !data) return []
  const now = Date.now()
  return data.filter((r) => !r.expires_at || new Date(r.expires_at).getTime() > now)
}

// Owner: switch viewer editing on / off for one link.
export async function setStrategyShareEditing(id, allow) {
  if (!isSupabaseConfigured || !id) return { error: 'not-configured' }
  const { data, error } = await supabase.from('strategy_shares').update({ allow_edit: !!allow }).eq('id', id).select('id')
  if (error) return { error: mapError(error) }
  if (!data || data.length === 0) return { error: 'Update blocked (0 rows) — check the strategy_shares RLS policy in SUPABASE_SETUP.md.' }
  return {}
}

// Owner: edits visitors made that haven't been merged into the owner's data yet.
export async function fetchPendingShareEdits(ids) {
  if (!isSupabaseConfigured || !ids?.length) return []
  const { data, error } = await supabase.from('strategy_shares').select('id, strategy_id, edit_seq, edits_applied, edits').in('id', ids)
  if (error || !data) return []
  return data
}
export async function markShareEditsApplied(id, seq) {
  if (!isSupabaseConfigured || !id) return
  await supabase.from('strategy_shares').update({ edits_applied: seq }).eq('id', id)
}

// Visitor: send one edit (only works while the owner has editing ON).
export async function editStrategyShare(id, op) {
  if (!isSupabaseConfigured || !id) return { error: 'not-configured' }
  const { data, error } = await supabase.rpc('edit_strategy_share', { share_id: id, op })
  if (error) {
    const m = error.message || ''
    if (/edit-disabled/.test(m)) return { error: 'disabled' }
    if (/ended/.test(m)) return { error: 'ended' }
    if (/too-large/.test(m)) return { error: 'too-large' }
    if (/does not exist|schema cache/i.test(m)) return { error: 'not-configured' }
    return { error: 'failed' }
  }
  return { seq: data }
}

export async function endStrategyShare(id) {
  if (!isSupabaseConfigured || !id) return
  await supabase.from('strategy_shares').update({ ended_at: new Date().toISOString() }).eq('id', id)
}

// Visitor side — through SECURITY DEFINER RPCs so the anon key only ever
// reaches the one row whose id it already has.
export async function fetchStrategyShare(id) {
  if (!isSupabaseConfigured || !id) return { error: 'not-configured' }
  const { data, error } = await supabase.rpc('get_strategy_share', { share_id: id })
  if (error) return { error: /does not exist|schema cache/i.test(error.message || '') ? 'not-configured' : 'not-found' }
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return { error: 'not-found' }
  if (row.ended_at) return { error: 'ended' }
  if (row.expires_at && new Date(row.expires_at) < new Date()) return { error: 'expired' }
  return { data: row }
}

// Share-link open speed: main.jsx calls this the moment it sees
// ?strategyShare=<id>, so the row is already on its way while the viewer's
// code downloads and parses. The viewer then takes it (once) instead of
// starting a second request.
let prefetched = null // { id, promise }
export function prefetchStrategyShare(id) {
  if (!id) return
  prefetched = { id, promise: fetchStrategyShare(id).catch(() => null) }
}
export function takePrefetchedStrategyShare(id) {
  if (!prefetched || prefetched.id !== id) return null
  const p = prefetched.promise
  prefetched = null
  return p
}

export async function registerStrategyShareView(id) {
  if (!isSupabaseConfigured || !id) return null
  const { data, error } = await supabase.rpc('increment_strategy_share_view', { share_id: id })
  if (error) return null
  return typeof data === 'number' ? data : null
}

export const expiryLabel = (expiresAt) => {
  if (!expiresAt) return 'No expiry'
  const ms = new Date(expiresAt).getTime() - Date.now()
  if (ms <= 0) return 'Expired'
  const m = Math.round(ms / 60000)
  if (m < 60) return `${m} min left`
  const h = Math.round(m / 60)
  if (h < 48) return `${h} h left`
  return `${Math.round(h / 24)} days left`
}
