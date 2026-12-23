import { ArrowLeftRight, CalendarDays, CheckSquare, Clock, Crosshair, Hash, Image, IndianRupee, Link2, Scale, Star, StickyNote, Tag, Tags, Trophy, Type } from 'lucide-react'
import { FIELD_TYPE_MAP } from '../../utils/strategyTesterFields'

const ICONS = { ArrowLeftRight, CheckSquare, Clock, Crosshair, Hash, Image, IndianRupee, Link2, Scale, Star, StickyNote, Tag, Tags, Trophy, Type }

// One column heading of the shared table: its own box with the field's icon.
// No colours of its own, it takes the theme's text colour.
export default function ShareHeadChip({ type, label, i = 0 }) {
  const Icon = type === 'date' ? CalendarDays : ICONS[FIELD_TYPE_MAP[type]?.icon] || Tag
  return (
    <span className="ssv-hchip" style={{ '--i': Math.min(i, 12) }}>
      <Icon size={12} strokeWidth={2.6} aria-hidden />
      <span>{label}</span>
    </span>
  )
}
