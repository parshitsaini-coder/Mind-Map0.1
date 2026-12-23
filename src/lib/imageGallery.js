import { useUiStore } from '../store/uiStore'
import { useStrategyTesterStore } from '../store/strategyTesterStore'
import { useTradeAnalysisStore } from '../store/tradeAnalysisStore'

// Strategy Tester only: open an image from the grid. The lightbox then walks either
// right (the other images of the SAME date row) or down (the SAME column, entry by
// entry), in the order shown on screen (respects the filters).
// Image buttons carry data-st-img (full URL) and, in the owner's grid, data-st-sid / -dk / -fid /
// -label so the other entries can be removed from the lightbox too.
function columnName(table, col, b) {
  const { stSid: sid, stFid: fid } = b.dataset
  if (sid && fid) {
    const st = useStrategyTesterStore.getState().strategies.find((s) => s.id === sid)
    const label = st?.fields.find((f) => f.id === fid)?.label
    if (label) return label
  }
  const head = table.tHead?.rows
  return head?.length === 1 ? head[0].cells[col]?.textContent.trim() || '' : ''
}

export function openColumnGallery(btn, url, onRemove) {
  const ui = useUiStore.getState()
  const td = btn?.closest?.('td')
  const table = btn?.closest?.('table')
  if (!td || !table) return ui.openImageLightbox(url, onRemove)
  const all = []
  let start = -1
  table.querySelectorAll('tbody tr').forEach((tr, r) => {
    Array.from(tr.cells).forEach((cell, c) => {
      const b = cell.querySelector('[data-st-img]')
      const full = b?.getAttribute('data-st-img')
      if (!full) return
      if (b === btn) start = all.length
      const { stSid: sid, stDk: dk, stFid: fid, stLabel: label } = b.dataset
      all.push({
        url: full,
        r,
        c,
        label: [label, columnName(table, c, b)].filter(Boolean).join(' · '),
        onRemove: b === btn ? onRemove : sid && dk && fid ? () => useStrategyTesterStore.getState().setCellValue(sid, dk, fid, null) : null,
      })
    })
  })
  if (all.length < 2 || start < 0) return ui.openImageLightbox(url, onRemove)
  ui.openImageGrid(all, start)
}

// Trade Journal: open one of a trade's images (Setup / Result / Order / P&L) so ‹ › walk through
// all the images that trade has, in that order. owner=false (share viewer, detail views) hides Remove.
const TRADE_IMG_KINDS = [
  { kind: 'setup', key: 'screenshotUrl', label: 'Setup' },
  { kind: 'result', key: 'resultImageUrl', label: 'Result' },
  { kind: 'order', key: 'orderImageUrl', label: 'Order' },
  { kind: 'pnl', key: 'pnlImageUrl', label: 'P&L' },
]
function removerFor(kind, id) {
  return () => {
    const st = useTradeAnalysisStore.getState()
    if (kind === 'setup') st.autosaveTrade(id, { screenshotUrl: null, screenshotHosted: false })
    else if (kind === 'result') st.updateTradeResultImage(id, null, false)
    else st.updateTradeExtraImage(id, kind, null, false)
  }
}
export function openTradeGallery(trade, kind, { owner = true } = {}) {
  const ui = useUiStore.getState()
  const items = TRADE_IMG_KINDS.filter((k) => trade?.[k.key]).map((k) => ({
    url: trade[k.key],
    label: k.label,
    kind: k.kind,
    onRemove: owner ? removerFor(k.kind, trade.id) : null,
  }))
  const start = Math.max(0, items.findIndex((i) => i.kind === kind))
  if (!items.length) return
  if (items.length < 2) return ui.openImageLightbox(items[0].url, items[0].onRemove)
  ui.openImageGallery(items, start)
}
