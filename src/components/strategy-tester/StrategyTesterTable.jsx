import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, GripVertical, Trash2, Eye, EyeOff, Pencil } from 'lucide-react'
import { useStrategyTesterStore, ROWS_KEY } from '../../store/strategyTesterStore'
import {
  FIELD_TYPE_MAP,
  FIELD_HEADER_COLORS,
  DATE_HEADER_COLORS,
  optionTextStyle,
  defaultFieldWidth,
  DEFAULT_DATE_WIDTH,
  MIN_COL_WIDTH,
  MAX_COL_WIDTH,
  daysInMonth,
  dateKey,
  WEEKDAY_SHORT,
  WEEKDAY_COLORS,
} from '../../utils/strategyTesterFields'
import AddFieldMenu from './AddFieldMenu'
import FieldCell from './FieldCell'
import { beginColumnDrag } from './columnDrag'
import { EASE_OUT } from './motionBits'
import SelectOptionsPopup from './SelectOptionsPopup'
import WeekdayFilterPopup from './WeekdayFilterPopup'
import MonthPickerPopup from './MonthPickerPopup'
import DateRowMenu from './DateRowMenu'
import TableFilter from './TableFilter'
import { categoriesOf, rowHasOption, rowHasValue } from '../../utils/strategyBreakdown'
import StrategyRenamePopup from './StrategyRenamePopup'
import StrategySideImages from './StrategySideImages'
import ColumnVisibilityButton from './ColumnVisibility'
import ShareFilterStats from '../viewer/ShareFilterStats'
import { useProgressiveCount } from '../../lib/perfMode'


// Inline-editable label shared by strategy names and field labels — click
// the text to turn it into a small input, Enter/blur commits, Esc cancels.
function EditableLabel({ value, onCommit, className, inputClassName, placeholder, style, display }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const ref = useRef(null)

  if (editing) {
    return (
      <input
        ref={ref}
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={() => {
          setEditing(false)
          const next = draft.trim()
          if (next && next !== value) onCommit(next)
          else setDraft(value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            setDraft(value)
            setEditing(false)
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className={inputClassName}
      />
    )
  }
  return (
    <button
      type="button"
      title="Click to rename"
      onClick={() => {
        setDraft(value)
        setEditing(true)
      }}
      className={className}
      style={style}
    >
      {display || value || placeholder}
    </button>
  )
}

// Drag handle on a header cell's right edge. While dragging it writes the
// width straight onto the matching <col> (no React re-render per pixel, so
// it stays smooth) and saves to the store once on release. Double-click
// resets to the default width.
function ColResizer({ colId, onCommit, onReset }) {
  const onPointerDown = (e) => {
    e.preventDefault()
    e.stopPropagation()
    const handle = e.currentTarget
    const th = handle.parentElement
    const col = th.closest('table')?.querySelector(`col[data-col="${colId}"]`)
    if (!col) return
    const startX = e.clientX
    const startW = col.getBoundingClientRect().width || th.getBoundingClientRect().width
    let latest = Math.round(startW)
    handle.setPointerCapture(e.pointerId)
    handle.classList.add('is-dragging')
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    const move = (ev) => {
      latest = Math.round(Math.max(MIN_COL_WIDTH, Math.min(MAX_COL_WIDTH, startW + ev.clientX - startX)))
      col.style.width = `${latest}px`
    }
    const up = () => {
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', up)
      handle.removeEventListener('pointercancel', up)
      handle.classList.remove('is-dragging')
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      if (latest !== Math.round(startW)) onCommit(latest)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', up)
    handle.addEventListener('pointercancel', up)
  }

  return (
    <div
      className="st-resizer"
      title="Drag to resize · double-click to reset"
      onPointerDown={onPointerDown}
      onDoubleClick={(e) => {
        e.stopPropagation()
        onReset()
      }}
      onClick={(e) => e.stopPropagation()}
    />
  )
}

// Strategy title pill. Right-click (or double-click, or the pencil that fades
// in on hover) opens the rename popup. Letters rise in with a short stagger on
// mount and again whenever the name changes (keyed on the value).
function StrategyName({ strategy }) {
  const [menuAt, setMenuAt] = useState(null)
  const name = strategy.name || 'Strategy name'
  const open = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setMenuAt({ x: e.clientX, y: e.clientY })
  }
  const openFromPencil = (e) => {
    e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect()
    setMenuAt({ x: r.left, y: r.bottom + 4 })
  }
  return (
    <div className="flex min-w-0 items-center" onContextMenu={open}>
      <button
        type="button"
        onDoubleClick={open}
        title="Right-click to rename"
        className="st-name group/name min-w-0"
      >
        <span className="st-name-dot" aria-hidden="true" />
        <span key={name} className="st-name-text truncate" aria-label={name}>
          {Array.from(name).map((ch, i) => (
            <span key={i} className="st-name-ch" style={{ '--i': Math.min(i, 24) }} aria-hidden="true">
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </span>
        <span
          role="button"
          tabIndex={-1}
          title="Rename"
          onClick={openFromPencil}
          className="st-name-edit"
        >
          <Pencil size={8} />
        </span>
      </button>
      <AnimatePresence>
        {menuAt && (
          <StrategyRenamePopup
            value={strategy.name}
            x={menuAt.x}
            y={menuAt.y}
            onSave={(name) => useStrategyTesterStore.getState().renameStrategy(strategy.id, name)}
            onClose={() => setMenuAt(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function StrategyGroupHeader({ strategy, isOnly, isNew, statRows, statCats }) {
  const colSpan = strategy.fields.length || 1

  const handleRemove = () => {
    if (!window.confirm(`Remove "${strategy.name}" and all its data for every month? This can't be undone.`)) return
    useStrategyTesterStore.getState().removeStrategy(strategy.id)
  }

  const handleHide = () => useStrategyTesterStore.getState().toggleStrategyHidden(strategy.id)

  return (
    <th colSpan={colSpan} className={`st-th-group px-1.5 text-left align-middle ${isNew ? 'st-col-new' : ''}`}>
      <div className="flex items-center gap-1">
        <div className="st-group-lead flex min-w-0 flex-none items-center gap-2">
          <StrategyName strategy={strategy} />
          <StrategySideImages strategy={strategy} />
          {statRows && statRows.length > 0 && <ShareFilterStats compact rows={statRows} cats={statCats} />}
          <ColumnVisibilityButton strategy={strategy} />
        </div>
        <div className="min-w-0 flex-1" />
        <span style={{ color: 'var(--ta-ink)' }}>
          <AddFieldMenu
            compact
            onPick={(type, label) => useStrategyTesterStore.getState().addField(strategy.id, type, label)}
          />
        </span>
        <motion.button
          type="button"
          whileHover={{ scale: 1.15 }}
          whileTap={{ scale: 0.9 }}
          title="Hide this strategy's panel"
          onClick={handleHide}
          className="shrink-0 opacity-60 hover:opacity-100"
          style={{ color: 'var(--ta-slate)' }}
        >
          <EyeOff size={10} />
        </motion.button>
        {!isOnly && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            title="Remove this strategy"
            onClick={handleRemove}
            className="shrink-0 opacity-60 hover:opacity-100"
            style={{ color: 'var(--ta-slate)' }}
          >
            <Trash2 size={10} />
          </motion.button>
        )}
      </div>
    </th>
  )
}

// Small restore bar for hidden strategies — shown above the table so a
// hidden panel is never permanently lost, just tucked away.
// One grid row. Memoised: a cell edit only changes that row's `rowData`
// object (the store copies just the touched row), so every other row skips
// rendering — picking an option stays instant even with hundreds of rows.
const TableRow = memo(function TableRow({ strategy: st, dk, baseKey, id, n, day, wd, rowIdx, serial, isToday, rowData, showDate, fresh, showAddStrategy, onMenu }) {
  const rowLabel = n === 0 ? `${day} ${WEEKDAY_SHORT[wd]}` : `${day} ${WEEKDAY_SHORT[wd]} · entry ${n + 1}`
  return (
    <tr className={`st-row-in ${isToday ? 'st-today' : ''} ${n > 0 ? 'st-row-extra' : ''}`} style={{ '--i': rowIdx }}>
      <td
        className="st-td-date"
        style={{ '--wk': WEEKDAY_COLORS[wd] }}
        onContextMenu={(e) => {
          e.preventDefault()
          onMenu({ x: e.clientX, y: e.clientY, dk: baseKey, id, label: rowLabel })
        }}
        title="Right-click to add another entry on this date"
      >
        {(wd === 0 || wd === 6) && <span className="st-date-bg" aria-hidden="true" />}
        <div className="st-date">
          <span className="row-no" style={{ '--i': Math.min(serial - 1, 25) }}>{serial}</span>
          {n === 0 || showDate ? (
            <>
              <span className="st-date-num">{day}</span>
              <span className="st-wk">{WEEKDAY_SHORT[wd]}</span>
              {n > 0 && <span className="st-wk" style={{ opacity: 0.75 }}>#{n + 1}</span>}
            </>
          ) : (
            <span className="st-wk" style={{ opacity: 0.75 }}>↳ #{n + 1}</span>
          )}
        </div>
      </td>
      {st &&
        (st.fields.length > 0 ? (
          st.fields.map((f, fi) => (
            <td key={f.id} data-field-id={f.id} className={`text-center ${fi === 0 && f.type === 'image' ? 'st-frozen-td' : ''} ${fresh.has(f.id) || fresh.has(st.id) ? 'st-col-new' : ''}`}>
              <FieldCell strategyId={st.id} field={f} dk={dk} rowLabel={rowLabel} value={rowData?.[f.id]} />
            </td>
          ))
        ) : (
          <td key={st.id} />
        ))}
      {showAddStrategy && <td />}
      <td />
    </tr>
  )
})

// One-strategy-at-a-time picker above the grid.
export function StrategySwitcher({ strategies, activeId, filterNode }) {
  if (strategies.length === 0) return null
  return (
    <div
      className="mb-1 flex shrink-0 flex-wrap items-center gap-1 rounded-lg border px-1.5 py-1"
      style={{ borderColor: 'var(--tad-border-strong)', backgroundColor: 'var(--ta-surface)' }}
    >
      <span className="text-[8px] font-semibold uppercase tracking-wide opacity-60" style={{ color: 'var(--ta-ink)' }}>
        Strategy:
      </span>
      {strategies.map((st) => {
        const on = st.id === activeId
        return (
          <button
            key={st.id}
            type="button"
            onClick={() => useStrategyTesterStore.getState().setTableStrategyId(st.id)}
            className="rounded-full px-2.5 py-0.5 text-[9px] font-semibold transition-colors"
            style={
              on
                ? { backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }
                : { backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }
            }
          >
            {st.name}
          </button>
        )
      })}
      {filterNode}
    </div>
  )
}

function HiddenStrategiesBar({ hiddenStrategies }) {
  return (
    <AnimatePresence initial={false}>
      {hiddenStrategies.length > 0 && (
        <motion.div
          key="hidden-bar"
          initial={{ height: 0, opacity: 0, marginBottom: 0 }}
          animate={{ height: 'auto', opacity: 1, marginBottom: 4 }}
          exit={{ height: 0, opacity: 0, marginBottom: 0 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          className="shrink-0 overflow-hidden"
        >
          <div
            className="flex flex-wrap items-center gap-1 rounded-lg border px-1.5 py-1"
            style={{ borderColor: 'var(--tad-border-strong)', backgroundColor: 'var(--ta-surface)' }}
          >
            <span className="text-[8px] font-semibold uppercase tracking-wide opacity-60" style={{ color: 'var(--ta-ink)' }}>
              Hidden:
            </span>
            <AnimatePresence mode="popLayout" initial={false}>
              {hiddenStrategies.map((st) => (
                <motion.button
                  key={st.id}
                  layout
                  type="button"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.12 } }}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 480, damping: 30 }}
                  title={`Show "${st.name}" again`}
                  onClick={() => useStrategyTesterStore.getState().toggleStrategyHidden(st.id)}
                  className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-semibold"
                  style={{ backgroundColor: 'var(--ta-bg)', color: 'var(--ta-ink)' }}
                >
                  <Eye size={9} />
                  {st.name}
                </motion.button>
              ))}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function FieldHeaderCell({ strategy, field, index = 0, isNew, frozen = false, onColDragStart }) {
  const meta = FIELD_TYPE_MAP[field.type]
  const [menuAt, setMenuAt] = useState(null)
  const isSelect = ['select', 'multiselect', 'checkbox'].includes(field.type)
  // A Checkbox column with named checkboxes shows those names (with their
  // colours / text styles) in the header instead of the generic "Checkbox"
  // label. Rename the column to anything else and that name is shown instead.
  const items = field.type === 'checkbox' && field.label === 'Checkbox' ? field.options || [] : []
  const showItems = items.length > 0
  return (
    <th
      data-field-id={field.id}
      className={`st-th-field st-th-drag group px-1 py-0.5 text-center align-middle ${frozen ? 'st-frozen-th' : ''} ${isNew ? 'st-col-new' : ''}`}
      style={{ minWidth: meta?.width ?? 50 }}
      onPointerDown={onColDragStart}
      onContextMenu={
        isSelect
          ? (e) => {
              e.preventDefault()
              setMenuAt({ x: e.clientX, y: e.clientY })
            }
          : undefined
      }
    >
      <AnimatePresence>
        {menuAt && (
          <SelectOptionsPopup strategyId={strategy.id} fieldId={field.id} x={menuAt.x} y={menuAt.y} onClose={() => setMenuAt(null)} />
        )}
      </AnimatePresence>
      <ColResizer
        colId={field.id}
        onCommit={(w) => useStrategyTesterStore.getState().setFieldWidth(strategy.id, field.id, w)}
        onReset={() => {
          const col = document.querySelector(`col[data-col="${field.id}"]`)
          if (col) col.style.width = `${defaultFieldWidth(field.type)}px`
          useStrategyTesterStore.getState().setFieldWidth(strategy.id, field.id, undefined)
        }}
      />
      <GripVertical
        size={9}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 opacity-0 transition-opacity duration-150 group-hover:opacity-40"
        style={{ color: 'var(--ta-slate)' }}
      />
      <div className="flex items-center justify-center gap-0.5">
        <EditableLabel
          value={field.label}
          onCommit={(label) => useStrategyTesterStore.getState().renameField(strategy.id, field.id, label)}
          className={showItems ? 'flex min-w-0 flex-wrap items-center justify-center gap-0.5' : 'st-hd-chip st-hd-themed st-hd-in text-[8px] uppercase'}
          style={
            showItems
              ? undefined
              : {
                  '--i': index,
                  '--c1': (FIELD_HEADER_COLORS[field.type] || DATE_HEADER_COLORS)[0],
                  '--c2': (FIELD_HEADER_COLORS[field.type] || DATE_HEADER_COLORS)[1],
                }
          }
          display={
            showItems
              ? items.map((o) => (
                  <span
                    key={o.id}
                    className="st-hd-chip st-hd-in text-[8px] uppercase"
                    style={{
                      '--i': index,
                      '--c1': o.color,
                      '--c2': `color-mix(in srgb, ${o.color} 65%, black)`,
                      ...optionTextStyle(o),
                    }}
                  >
                    {o.label}
                  </span>
                ))
              : undefined
          }
          inputClassName="w-full rounded border bg-transparent px-0.5 text-center text-[8px] font-semibold outline-none"
        />
        <button
          type="button"
          title={`Remove ${field.label}`}
          data-no-drag
          onClick={() => useStrategyTesterStore.getState().removeField(strategy.id, field.id)}
          className="shrink-0 scale-75 opacity-0 transition-[opacity,transform] duration-150 group-hover:scale-100 group-hover:opacity-60 hover:!opacity-100 active:!scale-90"
          style={{ color: 'var(--ta-slate)' }}
        >
          ×
        </button>
      </div>
    </th>
  )
}

// Tracks which strategies / fields were just added (or just un-hidden) so
// their header + cells can play a short reveal instead of popping in. The
// very first render is never "new" — only changes after mount are.
function useFreshIds(ids) {
  const prev = useRef(null)
  const [fresh, setFresh] = useState(() => new Set())
  const sig = ids.join('|')
  useEffect(() => {
    let t
    if (prev.current) {
      const added = ids.filter((id) => !prev.current.has(id))
      if (added.length) {
        setFresh(new Set(added))
        t = setTimeout(() => setFresh(new Set()), 900)
      }
    }
    prev.current = new Set(ids)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])
  return fresh
}

export default function StrategyTesterTable() {
  const strategies = useStrategyTesterStore((s) => s.strategies)
  const entries = useStrategyTesterStore((s) => s.entries)
  const year = useStrategyTesterStore((s) => s.year)
  const month = useStrategyTesterStore((s) => s.month)
  const showAddStrategy = useStrategyTesterStore((s) => s.showAddStrategy)
  const visibleWeekdays = useStrategyTesterStore((s) => s.visibleWeekdays) || [0, 1, 2, 3, 4, 5, 6]
  const [dateMenuAt, setDateMenuAt] = useState(null)
  const [monthPickAt, setMonthPickAt] = useState(null)
  const [rowMenu, setRowMenu] = useState(null) // { x, y, dk, id|null, label }
  const dateColWidth = useStrategyTesterStore((s) => s.dateColWidth) || DEFAULT_DATE_WIDTH
  const scrollerRef = useRef(null)

  // The frozen Image column (and the strategy title) stick right after the Date
  // column, so they need its live width — also while it is being dragged.
  useLayoutEffect(() => {
    const sc = scrollerRef.current
    const corner = sc?.querySelector('.st-th-corner')
    if (!sc || !corner) return undefined
    const apply = () => sc.style.setProperty('--st-date-w', `${corner.getBoundingClientRect().width}px`)
    apply()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(apply)
    ro.observe(corner)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateColWidth])

  const numDays = daysInMonth(year, month)
  const rows = Array.from({ length: numDays }, (_, i) => i + 1).filter((d) =>
    visibleWeekdays.includes(new Date(year, month, d).getDay())
  )
  const dayFilterActive = visibleWeekdays.length < 7
  const today = new Date()
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month

  // One strategy at a time: the table shows only the picked strategy, with
  // its own Date column and its own extra entries.
  const tableStrategyId = useStrategyTesterStore((s) => s.tableStrategyId)
  const shownStrategies = strategies.filter((st) => !st.hidden)
  const activeStrategy = shownStrategies.find((st) => st.id === tableStrategyId) || shownStrategies[0]
  // Columns the user hid with the eye button: the table renders `fields` (visible only);
  // `allFields` keeps the full list for the popup. Stats / filters keep using activeStrategy.
  const hiddenFieldIds = useStrategyTesterStore((s) => (activeStrategy ? s.hiddenFields?.[activeStrategy.id] : undefined))
  const tableStrategy = useMemo(() => {
    if (!activeStrategy) return null
    const hide = new Set(hiddenFieldIds || [])
    const fields = hide.size ? activeStrategy.fields.filter((f) => !hide.has(f.id)) : activeStrategy.fields
    return { ...activeStrategy, fields: fields.length ? fields : activeStrategy.fields, allFields: activeStrategy.fields }
  }, [activeStrategy, hiddenFieldIds])
  const visibleStrategies = tableStrategy ? [tableStrategy] : []
  const extraRows = (activeStrategy && entries?.[ROWS_KEY]?.[activeStrategy.id]) || {}
  const tableFilters = useStrategyTesterStore((s) => s.tableFilters)
  const activeFilter = activeStrategy ? tableFilters?.[activeStrategy.id] : undefined
  const filterCats = useMemo(() => (activeStrategy ? categoriesOf(activeStrategy) : []), [activeStrategy])
  const filterActive = !!activeFilter && Object.keys(activeFilter).length > 0
  const rowPasses = (rowData) => {
    if (!filterActive) return true
    if (!rowData) return false
    return filterCats.every((cat) => {
      const picked = activeFilter[cat.fieldId]
      return !picked || picked.some((k) => rowHasOption(rowData, cat, k))
    })
  }
  const hiddenStrategies = strategies.filter((st) => st.hidden)

  const freshRaw = useFreshIds(visibleStrategies.flatMap((st) => [st.id, ...st.fields.map((f) => f.id)]))
  const freshSig = [...freshRaw].join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const freshStable = useMemo(() => freshRaw, [freshSig])
  const fresh = freshStable

  // Drag a field header left/right to reorder columns inside its strategy.
  const startColDrag = (e, strategy, field) =>
    beginColumnDrag(e, {
      fieldIds: strategy.fields.map((f) => f.id),
      fieldId: field.id,
      scroller: scrollerRef.current,
      // indexes are within the VISIBLE columns → translate to the full list (hidden ones keep their place)
      onReorder: (from, to) => {
        const full = (strategy.allFields || strategy.fields).map((f) => f.id)
        const a = full.indexOf(strategy.fields[from]?.id)
        const b = full.indexOf(strategy.fields[to]?.id)
        if (a >= 0 && b >= 0) useStrategyTesterStore.getState().reorderFields(strategy.id, a, b)
      },
    })

  // Soft shadow under the sticky header / beside the sticky date column
  // once content is scrolled beneath them. Toggles data attributes only
  // when the state actually flips — no React re-render per scroll event.
  const onScroll = (e) => {
    const el = e.currentTarget
    const y = el.scrollTop > 2 ? '1' : '0'
    const x = el.scrollLeft > 2 ? '1' : '0'
    if (el.dataset.stY !== y) el.dataset.stY = y
    if (el.dataset.stX !== x) el.dataset.stX = x
  }

  // Re-keying the body replays the row cascade whenever the month or the
  // weekday filter changes.
  // Rows matching the filter (main + extra rows), counted for the badge.
  let shownCount = 0
  if (filterActive && activeStrategy) {
    const own = entries?.[activeStrategy.id] || {}
    for (const day of rows) {
      const base = dateKey(year, month, day)
      for (const id of [null, ...(extraRows[base] || [])]) if (rowPasses(own[id ? `${base}#${id}` : base])) shownCount++
    }
  }
  // Live totals for the header: every filled row of the shown month/filter.
  const statRows = []
  if (activeStrategy) {
    const own = entries?.[activeStrategy.id] || {}
    for (const day of rows) {
      const base = dateKey(year, month, day)
      for (const id of [null, ...(extraRows[base] || [])]) {
        const rd = own[id ? `${base}#${id}` : base]
        if (rowPasses(rd) && rowHasValue(activeStrategy, rd)) statRows.push({ row: rd })
      }
    }
  }
  const bodyKey = `${activeStrategy?.id}-${year}-${month}-${visibleWeekdays.join('')}-${filterActive ? 'f' : ''}`

  let serial = 0 // running row number over the rows actually shown
  const bodyRows = rows.flatMap((day, rowIdx) => {
            const baseKey = dateKey(year, month, day)
            const isToday = isCurrentMonth && today.getDate() === day
            const wd = new Date(year, month, day).getDay()
            const ids = [null, ...(extraRows[baseKey] || [])]
            return ids.map((id, n) => {
              const dk = id ? `${baseKey}#${id}` : baseKey
              const rowData = entries?.[activeStrategy?.id]?.[dk]
              if (!rowPasses(rowData)) return null
              serial += 1
              return (
                <TableRow
                  key={dk}
                  strategy={tableStrategy}
                  dk={dk}
                  baseKey={baseKey}
                  id={id}
                  n={n}
                  day={day}
                  wd={wd}
                  rowIdx={rowIdx}
                  serial={serial}
                  isToday={isToday}
                  rowData={rowData}
                  showDate={filterActive}
                  fresh={freshStable}
                  showAddStrategy={showAddStrategy}
                  onMenu={setRowMenu}
                />
              )
            })
          }).filter(Boolean)
  const visibleCount = useProgressiveCount(bodyRows.length, bodyKey)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <StrategySwitcher
        strategies={shownStrategies}
        activeId={activeStrategy?.id}
        filterNode={
          activeStrategy && (
            <TableFilter strategyId={activeStrategy.id} categories={filterCats} filter={activeFilter} shownCount={shownCount} />
          )
        }
      />
      <HiddenStrategiesBar hiddenStrategies={hiddenStrategies} />
      <div
        ref={scrollerRef}
        onScroll={onScroll}
        data-st-x="0"
        data-st-y="0"
        className="st-scroller ta-scroll min-h-0 flex-1 overflow-auto rounded-lg border"
        style={{ borderColor: 'var(--tad-border-strong)' }}
      >
      <table className="st-table">
        <colgroup>
          <col data-col="date" style={{ width: Math.max(dateColWidth, 96) }} />
          {visibleStrategies.map((st) =>
            st.fields.length > 0 ? (
              st.fields.map((f) => <col key={f.id} data-col={f.id} style={{ width: f.width || defaultFieldWidth(f.type) }} />)
            ) : (
              <col key={st.id} style={{ width: 120 }} />
            )
          )}
          {showAddStrategy && <col style={{ width: 104 }} />}
          {/* filler: soaks up leftover width so the table still fills the screen */}
          <col />
        </colgroup>
        <thead>
          <tr>
            <th
              rowSpan={2}
              onContextMenu={(e) => {
                e.preventDefault()
                setDateMenuAt({ x: e.clientX, y: e.clientY })
              }}
              onClick={(e) => {
                if (e.target.closest('[data-st-resizer], .st-resizer')) return
                const r = e.currentTarget.getBoundingClientRect()
                setMonthPickAt({ x: r.left, y: r.bottom + 4 })
              }}
              title="Click to choose the month · Right-click to choose which days to show"
              className="st-th-corner min-w-[64px] cursor-pointer text-left align-middle"
            >
              <div className="st-corner">
                <span className="st-hd-chip st-hd-themed st-hd-in st-corner-chip" style={{ '--i': 0, '--c1': DATE_HEADER_COLORS[0], '--c2': DATE_HEADER_COLORS[1] }}>
                  <CalendarDays size={10} strokeWidth={2.6} />
                  Date
                </span>
                <AnimatePresence initial={false}>
                  {dayFilterActive && (
                    <motion.span
                      key="day-filter-badge"
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.1 } }}
                      transition={{ type: 'spring', stiffness: 520, damping: 26 }}
                      title={`Showing ${visibleWeekdays.length} of 7 weekdays — right-click to change`}
                      className="st-corner-badge"
                    >
                      {visibleWeekdays.length}/7 days
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
              <AnimatePresence>
                {dateMenuAt && <WeekdayFilterPopup x={dateMenuAt.x} y={dateMenuAt.y} onClose={() => setDateMenuAt(null)} />}
              </AnimatePresence>
              <AnimatePresence>
                {monthPickAt && <MonthPickerPopup x={monthPickAt.x} y={monthPickAt.y} onClose={() => setMonthPickAt(null)} />}
              </AnimatePresence>
              <ColResizer
                colId="date"
                onCommit={(w) => useStrategyTesterStore.getState().setDateColWidth(w)}
                onReset={() => {
                  const col = document.querySelector('col[data-col="date"]')
                  if (col) col.style.width = `${DEFAULT_DATE_WIDTH}px`
                  useStrategyTesterStore.getState().setDateColWidth(DEFAULT_DATE_WIDTH)
                }}
              />
            </th>
            {visibleStrategies.map((st) => (
              <StrategyGroupHeader key={st.id} strategy={st} isOnly={strategies.length === 1} isNew={fresh.has(st.id)} statRows={statRows} statCats={filterCats} />
            ))}
            {showAddStrategy && (
              <th rowSpan={2} className="st-th-group px-1 text-center align-middle">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                  onClick={() => useStrategyTesterStore.getState().addStrategy()}
                  title="Add another strategy to test"
                  className="whitespace-nowrap rounded-full px-2 py-0.5 text-[9px] font-semibold"
                  style={{ backgroundColor: 'var(--ta-accent)', color: '#fffcf2' }}
                >
                  + Strategy
                </motion.button>
              </th>
            )}
            <th rowSpan={2} className="st-th-group" />
          </tr>
          <tr>
            {visibleStrategies.map((st) => {
              // running column index across strategies → header stagger
              const base = visibleStrategies.slice(0, visibleStrategies.indexOf(st)).reduce((n, x) => n + Math.max(1, x.fields.length), 1)
              return st.fields.length > 0 ? (
                st.fields.map((f, fi) => (
                  <FieldHeaderCell
                    key={f.id}
                    strategy={st}
                    field={f}
                    index={base + fi}
                    isNew={fresh.has(f.id) || fresh.has(st.id)}
                    frozen={fi === 0 && f.type === 'image'}
                    onColDragStart={(e) => startColDrag(e, st, f)}
                  />
                ))
              ) : (
                <th key={st.id} className={`st-th-field px-1 py-0.5 text-center ${fresh.has(st.id) ? 'st-col-new' : ''}`}>
                  <span className="text-[8px] italic" style={{ color: 'var(--ta-slate)', opacity: 0.7 }}>
                    add a field →
                  </span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody key={bodyKey}>
          {bodyRows.slice(0, visibleCount)}
        </tbody>
      </table>
      </div>
      <AnimatePresence>
        {rowMenu && (
          <DateRowMenu
            key={`${rowMenu.dk}-${rowMenu.id}-${rowMenu.x}-${rowMenu.y}`}
            x={rowMenu.x}
            y={rowMenu.y}
            label={rowMenu.label}
            isExtra={!!rowMenu.id}
            onAdd={() => useStrategyTesterStore.getState().addExtraRow(activeStrategy.id, rowMenu.dk)}
            onClear={() => useStrategyTesterStore.getState().clearRow(activeStrategy.id, rowMenu.id ? `${rowMenu.dk}#${rowMenu.id}` : rowMenu.dk)}
            onDelete={() => useStrategyTesterStore.getState().removeExtraRow(activeStrategy.id, rowMenu.dk, rowMenu.id)}
            onClose={() => setRowMenu(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
