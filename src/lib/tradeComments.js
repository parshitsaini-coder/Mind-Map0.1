import { supabase, isSupabaseConfigured } from './supabaseClient'

// Public Opinion links: visitor-side comment API. Everything goes through the
// SECURITY DEFINER RPCs in supabase-trade-opinions.sql — no login needed.

const TOKEN_KEY = 'mm-tcomment-token'
const NAME_KEY = 'mm-tcomment-name'

// Random per-browser id. It is what lets a commenter delete their own comment
// later (and what the server rate-limits on). Not a secret worth protecting.
export function getCommentToken() {
  try {
    let t = localStorage.getItem(TOKEN_KEY)
    if (!t) {
      t = (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^a-zA-Z0-9-]/g, '')
      localStorage.setItem(TOKEN_KEY, t)
    }
    return t
  } catch {
    // Private mode: a per-page-load token still works, deleting later just won't.
    return `tmp-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
  }
}

export const getSavedCommentName = () => {
  try { return localStorage.getItem(NAME_KEY) || '' } catch { return '' }
}
export const saveCommentName = (n) => {
  try { localStorage.setItem(NAME_KEY, n) } catch { /* private mode */ }
}

export const COMMENT_MAX = 1000
export const NAME_MAX = 40

export async function fetchComments(shareId) {
  if (!isSupabaseConfigured || !shareId) return { error: 'not-configured' }
  const { data, error } = await supabase.rpc('get_trade_comments', { p_share_id: shareId, p_token: getCommentToken() })
  if (error) return { error: error.message }
  return { data: data || [] }
}

export async function postComment({ shareId, tradeId, name, body, parentId = null }) {
  if (!isSupabaseConfigured) return { error: 'Cloud is not set up.' }
  const { data, error } = await supabase.rpc('add_trade_comment', {
    p_share_id: shareId,
    p_trade_id: String(tradeId),
    p_name: name,
    p_body: body,
    p_token: getCommentToken(),
    // only sent for replies, so plain comments still work before supabase-trade-opinions-v2.sql is run
    ...(parentId ? { p_parent_id: parentId } : {}),
  })
  if (error) {
    const missing = /function .*add_trade_comment|schema cache|does not exist/i.test(error.message || '')
    return { error: missing ? 'Comments are not set up yet — owner must run supabase-trade-opinions.sql.' : error.message }
  }
  const row = Array.isArray(data) ? data[0] : data
  return { data: row }
}

export const REACTION_EMOJIS = ['👍', '❤️', '🔥', '😂', '😮', '🎯']

// Toggles my reaction; resolves { data: { '👍': { n, mine }, ... } } for that comment.
export async function toggleReaction(commentId, emoji) {
  if (!isSupabaseConfigured) return { error: 'Cloud is not set up.' }
  const { data, error } = await supabase.rpc('toggle_trade_reaction', { p_comment_id: commentId, p_emoji: emoji, p_token: getCommentToken() })
  if (error) {
    const missing = /function .*toggle_trade_reaction|schema cache|does not exist/i.test(error.message || '')
    return { error: missing ? 'Reactions are not set up yet — owner must run supabase-trade-opinions-v2.sql.' : error.message }
  }
  return { data: data || {} }
}

export async function removeComment(commentId) {
  if (!isSupabaseConfigured) return { error: 'Cloud is not set up.' }
  const { data, error } = await supabase.rpc('delete_trade_comment', { p_comment_id: commentId, p_token: getCommentToken() })
  if (error) return { error: error.message }
  return { ok: !!data }
}

// Owner side: how many comments each of my links has (RLS limits this to my own links).
export async function fetchCommentCounts(userId) {
  if (!isSupabaseConfigured || !userId) return {}
  const { data, error } = await supabase.from('trade_comments').select('share_id').limit(5000)
  if (error || !data) return {}
  const out = {}
  for (const r of data) out[r.share_id] = (out[r.share_id] || 0) + 1
  return out
}
