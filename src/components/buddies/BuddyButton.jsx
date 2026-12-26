import BuddyFace from './BuddyFace'
import { useBuddyStore } from '../../store/buddyStore'
import './buddies.css'

export default function BuddyButton() {
  const open = useBuddyStore((s) => s.open)
  const toggle = useBuddyStore((s) => s.toggle)
  return (
    <button className="buddy-launch" onClick={toggle} aria-pressed={open} aria-label="Emoji buddies" title="Emoji buddies — play with them!">
      <span>
        <BuddyFace kind="happy" mood={open ? 'joy' : 'idle'} />
      </span>
    </button>
  )
}
