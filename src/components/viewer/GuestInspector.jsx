import { X, Plus, Trash2, Bold, Italic, Underline, Minus } from 'lucide-react'
import { useMapStore } from '../../store/mapStore'
import { COLORS, NODE_SHAPES } from '../../theme/tokens'
import { MIN_FONT_SIZE, MAX_FONT_SIZE, DEFAULT_FONT_SIZE } from '../../utils/textStyle'

const FILLS = Object.values(COLORS)
const INKS = ['var(--color-ink)', 'var(--color-slate)', 'var(--color-accent)', 'var(--color-cream)', '#ffffff']
const CLEAR = { customBg: null, bgSize: null, glowColor: null, customBorder: null, animationClass: null }
const box = 'flex h-8 min-w-8 items-center justify-center rounded-md border border-[var(--color-sage)] text-xs'
const field = 'w-full rounded-md border border-[var(--color-sage)] bg-white/60 px-2 py-1.5 text-xs'

function Group({ title, children }) {
  return (
    <div>
      <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-[var(--color-slate)]">{title}</p>
      {children}
    </div>
  )
}

function Swatches({ colors, value, onPick }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {colors.map((c) => (
        <button
          key={c}
          onClick={() => onPick(c)}
          aria-label={c}
          className={`h-6 w-6 rounded-full border border-[var(--color-slate)] ${value === c ? 'ring-2 ring-[var(--color-accent)] ring-offset-1' : ''}`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  )
}

// The right-hand edit panel for someone who opened an editable live link.
export default function GuestInspector({ permissions, onClose }) {
  const node = useMapStore((s) => s.nodes.find((n) => n.selected && n.type === 'mindNode'))
  const update = useMapStore((s) => s.updateNodeData)
  const addChild = useMapStore((s) => s.addChildNode)
  const remove = useMapStore((s) => s.deleteNodeAnimated)

  if (!node) {
    return (
      <p className="text-xs leading-relaxed text-[var(--color-slate)]">
        Tap a node to edit it.{permissions.move ? ' Drag to move.' : ''}
        {permissions.connect ? ' Drag from a dot to another node to connect them.' : ''}
      </p>
    )
  }

  const d = node.data
  const set = (patch) => update(node.id, patch)
  const size = d.sizeScale || 1
  const font = d.fontSize || DEFAULT_FONT_SIZE
  const step = (delta) => set({ sizeScale: Math.min(2, Math.max(0.5, Math.round((size + delta) * 10) / 10)) })
  const locked = Boolean(d.locked)
  const canText = permissions.text && !locked
  const canStyle = permissions.style && !locked

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[var(--color-ink)]">Edit node</h2>
        <button onClick={onClose} aria-label="Close panel" className="rounded p-1 hover:bg-[var(--color-sage)]">
          <X size={14} />
        </button>
      </div>
      {locked && <p className="text-xs text-[var(--color-slate)]">This node is locked by the owner.</p>}

      <div className="flex gap-2">
        {permissions.add && (
          <button onClick={() => addChild(node.id)} className={`${box} flex-1 gap-1 bg-[var(--color-accent)]`}>
            <Plus size={13} /> Add child
          </button>
        )}
        {permissions.delete && !d.isRoot && !locked && (
          <button onClick={() => remove(node.id)} className={`${box} gap-1 px-2 text-[#c1443c]`}>
            <Trash2 size={13} /> Delete
          </button>
        )}
      </div>

      {canText && (
        <>
          <Group title="Text">
            <input className={field} value={d.label || ''} maxLength={500} onChange={(e) => set({ label: e.target.value })} />
          </Group>
          <Group title="Task">
            {d.task ? (
              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={!!d.task.done} onChange={(e) => set({ task: { ...d.task, done: e.target.checked } })} />
                  Done
                </label>
                <button onClick={() => set({ task: null })} className="underline">Remove task</button>
              </div>
            ) : (
              <button onClick={() => set({ task: { done: false, dueDate: '', assignee: '' } })} className={`${box} w-full border-dashed`}>
                + Turn into a to-do
              </button>
            )}
          </Group>
          <Group title="Date">
            <input type="date" className={field} value={d.date || ''} onChange={(e) => set({ date: e.target.value || null })} />
          </Group>
        </>
      )}

      {canStyle && (
        <>
          <Group title="Shape">
            <div className="flex flex-wrap gap-1">
              {NODE_SHAPES.map((s) => (
                <button
                  key={s}
                  onClick={() => set({ shape: s })}
                  className={`${box} px-2 capitalize ${d.shape === s ? 'bg-[var(--color-accent)]' : ''}`}
                >
                  {s.replace('-', ' ')}
                </button>
              ))}
            </div>
          </Group>
          <Group title="Size">
            <div className="flex items-center gap-2">
              <button onClick={() => step(-0.1)} className={box} aria-label="Smaller"><Minus size={12} /></button>
              <span className="w-10 text-center text-xs tabular-nums">{Math.round(size * 100)}%</span>
              <button onClick={() => step(0.1)} className={box} aria-label="Larger"><Plus size={12} /></button>
            </div>
          </Group>
          <Group title="Fill color">
            <Swatches colors={FILLS} value={d.color} onPick={(color) => set({ color, ...CLEAR })} />
          </Group>
          <Group title="Text color">
            <Swatches colors={INKS} value={d.textColor} onPick={(textColor) => set({ textColor })} />
          </Group>
          <Group title="Text style">
            <div className="flex gap-1">
              {[['bold', Bold], ['italic', Italic], ['underline', Underline]].map(([key, Icon]) => (
                <button key={key} onClick={() => set({ [key]: !d[key] })} aria-label={key} className={`${box} ${d[key] ? 'bg-[var(--color-accent)]' : ''}`}>
                  <Icon size={12} />
                </button>
              ))}
              <button onClick={() => set({ fontSize: Math.max(MIN_FONT_SIZE, font - 1) })} className={box} aria-label="Smaller text"><Minus size={12} /></button>
              <span className={`${box} border-0 tabular-nums`}>{font}</span>
              <button onClick={() => set({ fontSize: Math.min(MAX_FONT_SIZE, font + 1) })} className={box} aria-label="Bigger text"><Plus size={12} /></button>
            </div>
          </Group>
        </>
      )}
    </div>
  )
}
