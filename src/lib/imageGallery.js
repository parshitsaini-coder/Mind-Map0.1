import { useUiStore } from '../store/uiStore'
import { useStrategyTesterStore } from '../store/strategyTesterStore'
import { useTradeAnalysisStore } from '../store/tradeAnalysisStore'

// Strategy Tester only: open an image from the grid so ‹ › in the lightbox walk through the
// SAME column, entry by entry, in the order the rows are shown (respects the filters).
// Image buttons carry data-st-img (full URL) and, in the owner's grid, data-st-sid / -dk / -fid /
// -label so the other entries can be removed from the lightbox too.
export function openColumnGallery(btn, url, onRemove) {
  const ui = useUiStore.getState()
  const td = btn?.closest?.('td')
  const table = btn?.closest?.('table')
  if (!td || !table) return ui.openImageLightbox(url, onRemove)
  const col = td.cellIndex
  const items = []
  let start = 0
  table.querySelectorAll('tbody tr').forEach((tr) => {
    const b = tr.cells[col]?.querySelector('[data-st-img]')
    const full = b?.getAttribute('data-st-img')
    if (!full) return
    if (b === btn) start = items.length
    const { stSid: sid, stDk: dk, stFid: fid, stLabel: label } = b.dataset
    items.push({
      url: full,
      label: label || '',
      onRemove: b === btn ? onRemove : sid && dk && fid ? () => useStrategyTesterStore.getState().setCellValue(sid, dk, fid, null) : null,
    })
  })
  if (items.length < 2) return ui.openImageLightbox(url, onRemove)
  ui.openImageGallery(items, start)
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
