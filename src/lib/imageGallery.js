import { useUiStore } from '../store/uiStore'
import { useStrategyTesterStore } from '../store/strategyTesterStore'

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
