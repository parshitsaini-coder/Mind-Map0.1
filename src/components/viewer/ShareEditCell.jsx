import { memo, useCallback } from 'react'
import { FieldCellBare } from '../strategy-tester/FieldCell'
import { FIELD_TYPE_MAP } from '../../utils/strategyTesterFields'

// One editable cell on a shared strategy link (only rendered when the owner
// has "Allow viewers to edit" ON). It is the SAME cell the owner uses in the
// Strategy Tester — Buy/Sell, SL/Target, RRR, Select (type to add an option),
// checkbox, notes, image… — wired to the link instead of the owner's store.
// `viewerApi` makes Select / Checkbox cells skip the owner-only managers
// (recolour, delete, right-click) and create options through the link.
export default memo(function ShareEditCell({ strategyId, field, rk, value, rowLabel, onCell, viewerApi }) {
  const onChange = useCallback((v) => onCell(rk, field.id, v), [onCell, rk, field.id])
  const minW = Math.max(46, Math.min(FIELD_TYPE_MAP[field.type]?.width || 60, 110))
  return (
    <div className="flex min-h-[24px] w-full items-center justify-center" style={{ minWidth: minW }}>
      <FieldCellBare strategyId={strategyId} field={field} value={value} onChange={onChange} rowLabel={rowLabel} viewerApi={viewerApi} />
    </div>
  )
})
