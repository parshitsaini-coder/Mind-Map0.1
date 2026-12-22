import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

// 3D "profit landscape 2.0". Every simulated trade is a column: green rises
// above the floor, red sinks below it. Babylon.js loads only when this tab
// opens, so the rest of the dashboard stays light.
//
// What is new vs. the first version:
//  • cinematic intro (camera fly-in, columns rise in a wave, beam on the best trade)
//  • glow, soft shadows, colour depth by size of the trade, ambient motes
//  • three layouts that MORPH into each other: Calendar · Timeline · Equity
//  • Wins / Losses filter, jump to Best / Worst trade, click a column to fly to it
//  • live stats HUD, rich tooltip, auto-rotate, reset view, snapshot, fullscreen
//
// Props: trades = result of simulate().trades, money = (n) => '+$12'.

const H = 4 // tallest column in scene units
const LAYOUTS = [['calendar', 'Calendar'], ['timeline', 'Timeline'], ['equity', 'Equity']]
const FILTERS = [['all', 'All'], ['win', 'Wins'], ['loss', 'Losses']]
const GREEN_TIERS = ['#8be3a8', '#4cd07f', '#21b45f', '#0e8f47']
const RED_TIERS = ['#ff9f9f', '#ff6b6b', '#e83e3e', '#b92222']

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const easeOutBack = (x) => {
  const c1 = 1.5
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const fmt = (n) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 })

function Ico({ d, size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.map((p, i) => <path key={i} d={p} />)}
    </svg>
  )
}
const ICONS = {
  play: ['M6 4l14 8-14 8z'],
  pause: ['M7 4v16', 'M17 4v16'],
  reset: ['M3 12a9 9 0 1 0 3-6.7', 'M3 4v5h5'],
  camera: ['M4 8h3l2-3h6l2 3h3v11H4z', 'M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z'],
  full: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  star: ['M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z'],
  warn: ['M12 3l10 18H2z', 'M12 10v5', 'M12 18h.01'],
}

function CountUp({ value, format }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (calm) {
      const id = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(id)
    }
    let raf
    const t0 = performance.now()
    const tick = (t) => {
      const k = clamp((t - t0) / 1100)
      setShown(value * (1 - Math.pow(1 - k, 4)))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <>{format(shown)}</>
}

const glass = {
  background: 'color-mix(in srgb, var(--ta-surface) 78%, transparent)',
  border: '1px solid color-mix(in srgb, var(--ta-slate) 26%, transparent)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
  color: 'var(--ta-ink)',
}

function Seg({ id, value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="relative inline-flex rounded-full p-0.5" style={glass}>
      {options.map(([v, text]) => {
        const on = value === v
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            className="relative isolate rounded-full px-2.5 py-1 text-[10px] font-bold outline-none focus-visible:ring-2"
            style={{ color: on ? 'var(--ta-surface)' : 'var(--ta-ink)', transition: 'color .2s ease' }}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 -z-10 rounded-full"
                style={{ background: 'var(--ta-ink)' }}
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
              />
            )}
            {text}
          </button>
        )
      })}
    </div>
  )
}

function IconBtn({ icon, label, onClick, active }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      whileTap={{ scale: 0.9 }}
      whileHover={{ y: -1 }}
      className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[10px] font-bold outline-none focus-visible:ring-2"
      style={{ ...glass, ...(active ? { background: 'var(--ta-ink)', color: 'var(--ta-surface)' } : null) }}
    >
      <Ico d={ICONS[icon]} />
    </motion.button>
  )
}

function Chip({ icon, text, onClick, tint }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.94 }}
      whileHover={{ y: -1 }}
      className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[10px] font-bold outline-none focus-visible:ring-2"
      style={glass}
    >
      <span style={{ color: tint }}><Ico d={ICONS[icon]} /></span>
      {text}
    </motion.button>
  )
}

export default function SimulationScene3D({ trades, money }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const tipRef = useRef(null)
  const labelsRef = useRef(null)
  const apiRef = useRef(null)
  const moneyRef = useRef(money)
  const [state, setState] = useState('loading') // loading | ready | error
  const [layout, setLayout] = useState('calendar')
  const [filter, setFilter] = useState('all')
  const [rotate, setRotate] = useState(true)
  const [selected, setSelected] = useState(null) // { t, idx }
  const ctrl = useRef({ layout: 'calendar', filter: 'all', rotate: true })

  useEffect(() => {
    moneyRef.current = money
  })
  useEffect(() => {
    ctrl.current.layout = layout
    ctrl.current.filter = filter
    ctrl.current.rotate = rotate
    apiRef.current?.apply?.()
  }, [layout, filter, rotate])

  const stats = useMemo(() => {
    let wins = 0
    let losses = 0
    let net = 0
    let best = null
    let worst = null
    trades.forEach((t, idx) => {
      if (t.result === 'win') wins++
      else if (t.result === 'loss') losses++
      net += t.pnl
      if (!best || t.pnl > best.t.pnl) best = { t, idx }
      if (!worst || t.pnl < worst.t.pnl) worst = { t, idx }
    })
    return { n: trades.length, wins, losses, net, best, worst, rate: trades.length ? (wins / trades.length) * 100 : 0 }
  }, [trades])

  useEffect(() => {
    let disposed = false
    let cleanup = () => {}
    const canvas = canvasRef.current
    if (!canvas || !trades.length) return undefined
    ;(async () => {
      try {
        const [
          { Engine }, { Scene }, { ArcRotateCamera }, { Vector3, Matrix }, { Color3, Color4 },
          { HemisphericLight }, { DirectionalLight }, { ShadowGenerator }, { GlowLayer },
          { MeshBuilder }, { StandardMaterial }, { DynamicTexture }, { Texture }, { ParticleSystem },
        ] = await Promise.all([
          import('@babylonjs/core/Engines/engine'),
          import('@babylonjs/core/scene'),
          import('@babylonjs/core/Cameras/arcRotateCamera'),
          import('@babylonjs/core/Maths/math.vector'),
          import('@babylonjs/core/Maths/math.color'),
          import('@babylonjs/core/Lights/hemisphericLight'),
          import('@babylonjs/core/Lights/directionalLight'),
          import('@babylonjs/core/Lights/Shadows/shadowGenerator'),
          import('@babylonjs/core/Layers/glowLayer'),
          import('@babylonjs/core/Meshes/meshBuilder'),
          import('@babylonjs/core/Materials/standardMaterial'),
          import('@babylonjs/core/Materials/Textures/dynamicTexture'),
          import('@babylonjs/core/Materials/Textures/texture'),
          import('@babylonjs/core/Particles/particleSystem'),
        ])
        await Promise.all([
          import('@babylonjs/core/Culling/ray'),
          import('@babylonjs/core/Rendering/outlineRenderer'),
          import('@babylonjs/core/Meshes/Builders/boxBuilder'),
          import('@babylonjs/core/Meshes/Builders/groundBuilder'),
          import('@babylonjs/core/Meshes/Builders/cylinderBuilder'),
          import('@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent'),
          import('@babylonjs/core/Layers/effectLayerSceneComponent'),
          import('@babylonjs/core/Particles/particleSystemComponent'),
        ])
        if (disposed) return

        const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        const engine = new Engine(canvas, true, { antialias: true, alpha: true, preserveDrawingBuffer: true }, true)
        const scene = new Scene(engine)
        scene.clearColor = new Color4(0, 0, 0, 0)

        // ── data ───────────────────────────────────────────────────────
        const perDay = new Map()
        const cells = trades.map((t, i) => {
          const day = Number(String(t.date).slice(8, 10)) || 1
          const n = perDay.get(t.date) || 0
          perDay.set(t.date, n + 1)
          return { t, i, day, n }
        })
        const total = cells.length
        const maxAbs = Math.max(1, ...trades.map((t) => Math.abs(t.pnl)))
        const maxZ = Math.max(1, ...cells.map((c) => c.n))
        const minX = Math.min(...cells.map((c) => c.day))
        const maxX = Math.max(...cells.map((c) => c.day))
        const span = maxX - minX + 1
        const eq0 = (trades[0].equity ?? 0) - trades[0].pnl
        const maxEq = Math.max(1, ...trades.map((t) => Math.abs((t.equity ?? 0) - eq0)))
        const bestIdx = stats.best?.idx ?? 0

        // ── layouts: where every column wants to be ────────────────────
        const gap = 1.25
        const makeLayout = (name) => {
          if (name === 'calendar') {
            const cx = ((minX - 1 + (maxX - 1)) * gap) / 2
            const cz = (maxZ * gap) / 2
            const items = cells.map((c) => ({
              x: (c.day - 1) * gap - cx,
              z: c.n * gap - cz,
              h: (c.t.pnl >= 0 ? 1 : -1) * Math.max(0.08, (Math.abs(c.t.pnl) / maxAbs) * H),
              w: 0.9,
            }))
            const seen = new Set()
            const labels = []
            for (const c of cells) {
              if (seen.has(c.day)) continue
              seen.add(c.day)
              labels.push({ x: (c.day - 1) * gap - cx, z: -cz - gap, text: String(c.day) })
            }
            return { items, floorW: span * gap + 2, floorD: (maxZ + 1) * gap + 2, radius: Math.max(12, span * 1.05 + maxZ), alpha: -Math.PI / 2.3, beta: Math.PI / 3.4, labels }
          }
          const step = clamp(26 / total, 0.2, 1.25)
          const w = step * 0.8
          const x0 = (total - 1) / 2
          const items = cells.map((c) => {
            const raw = name === 'equity' ? (((c.t.equity ?? 0) - eq0) / maxEq) * H * 1.5 : (c.t.pnl / maxAbs) * H
            const sign = raw >= 0 ? 1 : -1
            return { x: (c.i - x0) * step, z: 0, h: sign * Math.max(0.08, Math.abs(raw)), w }
          })
          const every = Math.max(1, Math.ceil(total / 9))
          const labels = []
          cells.forEach((c) => {
            if (c.i % every === 0) labels.push({ x: (c.i - x0) * step, z: -1.6, text: String(c.t.date).slice(5) })
          })
          const reach = total * step
          return { items, floorW: reach + 3, floorD: 4, radius: clamp(reach * 0.6 + 7, 10, 40), alpha: -Math.PI / 2, beta: Math.PI / 3.1, labels }
        }
        const layouts = { calendar: makeLayout('calendar'), timeline: makeLayout('timeline'), equity: makeLayout('equity') }

        // ── materials ──────────────────────────────────────────────────
        const mk = (name, hex, glowK) => {
          const m = new StandardMaterial(name, scene)
          const c = Color3.FromHexString(hex)
          m.diffuseColor = c
          m.emissiveColor = c.scale(glowK)
          m.specularColor = new Color3(0.35, 0.35, 0.35)
          m.specularPower = 48
          return m
        }
        const greens = GREEN_TIERS.map((h, i) => mk(`g${i}`, h, 0.06 + i * 0.05))
        const reds = RED_TIERS.map((h, i) => mk(`r${i}`, h, 0.06 + i * 0.05))
        const flat = mk('flat', '#8a94a6', 0.1)
        const tierOf = (pnl) => {
          const k = Math.abs(pnl) / maxAbs
          return k < 0.25 ? 0 : k < 0.5 ? 1 : k < 0.75 ? 2 : 3
        }

        // ── floor with a soft grid ─────────────────────────────────────
        const gridTex = new DynamicTexture('grid', { width: 128, height: 128 }, scene, true)
        {
          const g = gridTex.getContext()
          g.fillStyle = '#eef0f4'
          g.fillRect(0, 0, 128, 128)
          g.strokeStyle = 'rgba(95,105,122,0.55)'
          g.lineWidth = 3
          g.strokeRect(0, 0, 128, 128)
          gridTex.update()
          gridTex.wrapU = Texture.WRAP_ADDRESSMODE
          gridTex.wrapV = Texture.WRAP_ADDRESSMODE
        }
        const floor = MeshBuilder.CreateGround('floor', { width: 1, height: 1 }, scene)
        floor.position.y = -0.02
        const fm = new StandardMaterial('fm', scene)
        fm.diffuseColor = new Color3(0.86, 0.88, 0.92)
        fm.specularColor = new Color3(0, 0, 0)
        fm.diffuseTexture = gridTex
        fm.alpha = 0.6
        floor.material = fm
        floor.isPickable = false
        floor.receiveShadows = true

        // ── columns ────────────────────────────────────────────────────
        const items = cells.map((c) => {
          const mesh = MeshBuilder.CreateBox(`t${c.i}`, { size: 1 }, scene)
          mesh.material = c.t.pnl === 0 ? flat : c.t.pnl > 0 ? greens[tierOf(c.t.pnl)] : reds[tierOf(c.t.pnl)]
          mesh.metadata = { idx: c.i }
          mesh.outlineColor = new Color3(0.1, 0.1, 0.12)
          mesh.outlineWidth = 0.045
          return { c, mesh, cur: { x: 0, z: 0, h: 0, w: 0.9, hm: 1, vis: 1, hov: 0 }, tgt: { x: 0, z: 0, h: 0, w: 0.9, hm: 1, vis: 1 }, delay: 0, morphDelay: 0 }
        })

        // ── lights, shadows, glow ──────────────────────────────────────
        const hemi = new HemisphericLight('h', new Vector3(0, 1, 0.3), scene)
        hemi.intensity = 0.8
        hemi.groundColor = new Color3(0.55, 0.57, 0.62)
        const sun = new DirectionalLight('s', new Vector3(-0.5, -1, -0.45), scene)
        sun.position = new Vector3(14, 22, 12)
        sun.intensity = 0.7
        if (total <= 700) {
          const sg = new ShadowGenerator(1024, sun)
          sg.useBlurExponentialShadowMap = true
          sg.blurKernel = 18
          sg.darkness = 0.42
          items.forEach((it) => sg.addShadowCaster(it.mesh))
        }
        const glow = new GlowLayer('glow', scene, { blurKernelSize: 36, mainTextureFixedSize: 512 })
        glow.intensity = 0.38
        glow.addExcludedMesh(floor)

        // ── beam on the best trade ─────────────────────────────────────
        const beam = MeshBuilder.CreateCylinder('beam', { diameter: 0.12, height: 4, tessellation: 16 }, scene)
        const bm = new StandardMaterial('bm', scene)
        bm.diffuseColor = new Color3(1, 0.85, 0.35)
        bm.emissiveColor = new Color3(1, 0.8, 0.25)
        bm.alpha = 0
        bm.disableLighting = true
        beam.material = bm
        beam.isPickable = false
        beam.setEnabled(!!stats.best && stats.best.t.pnl > 0)

        // ── particles: ambient motes + click burst ─────────────────────
        const dotTex = new DynamicTexture('dot', { width: 64, height: 64 }, scene, false)
        {
          const g = dotTex.getContext()
          const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
          grd.addColorStop(0, 'rgba(255,255,255,1)')
          grd.addColorStop(0.35, 'rgba(255,255,255,0.7)')
          grd.addColorStop(1, 'rgba(255,255,255,0)')
          g.fillStyle = grd
          g.fillRect(0, 0, 64, 64)
          dotTex.hasAlpha = true
          dotTex.update()
        }
        let motes = null
        let burst = null
        if (!calm) {
          motes = new ParticleSystem('motes', 90, scene)
          motes.particleTexture = dotTex
          motes.emitter = new Vector3(0, 0.2, 0)
          motes.minEmitBox = new Vector3(-12, 0, -8)
          motes.maxEmitBox = new Vector3(12, 5, 8)
          motes.direction1 = new Vector3(-0.05, 0.25, -0.05)
          motes.direction2 = new Vector3(0.05, 0.5, 0.05)
          motes.color1 = new Color4(1, 0.82, 0.4, 0.55)
          motes.color2 = new Color4(0.55, 0.85, 0.8, 0.45)
          motes.colorDead = new Color4(1, 1, 1, 0)
          motes.minSize = 0.05
          motes.maxSize = 0.16
          motes.minLifeTime = 4
          motes.maxLifeTime = 8
          motes.emitRate = 14
          motes.minEmitPower = 0.2
          motes.maxEmitPower = 0.5
          motes.blendMode = ParticleSystem.BLENDMODE_STANDARD
          motes.start()

          burst = new ParticleSystem('burst', 140, scene)
          burst.particleTexture = dotTex
          burst.emitter = new Vector3(0, 0, 0)
          burst.minEmitBox = new Vector3(-0.3, 0, -0.3)
          burst.maxEmitBox = new Vector3(0.3, 0.2, 0.3)
          burst.direction1 = new Vector3(-1.4, 2.4, -1.4)
          burst.direction2 = new Vector3(1.4, 4.2, 1.4)
          burst.gravity = new Vector3(0, -7, 0)
          burst.minSize = 0.08
          burst.maxSize = 0.26
          burst.minLifeTime = 0.5
          burst.maxLifeTime = 1.15
          burst.emitRate = 0
          burst.minEmitPower = 1.2
          burst.maxEmitPower = 3.2
          burst.colorDead = new Color4(1, 1, 1, 0)
          burst.blendMode = ParticleSystem.BLENDMODE_STANDARD
          burst.start()
        }
        const fire = (x, y, z, kind) => {
          if (!burst) return
          burst.emitter.set(x, y, z)
          if (kind === 'loss') {
            burst.color1 = new Color4(1, 0.45, 0.4, 1)
            burst.color2 = new Color4(0.8, 0.15, 0.2, 1)
          } else if (kind === 'gold') {
            burst.color1 = new Color4(1, 0.9, 0.4, 1)
            burst.color2 = new Color4(1, 0.65, 0.15, 1)
          } else {
            burst.color1 = new Color4(0.5, 1, 0.65, 1)
            burst.color2 = new Color4(0.1, 0.8, 0.45, 1)
          }
          burst.manualEmitCount = 46
        }

        // ── camera ─────────────────────────────────────────────────────
        const camera = new ArcRotateCamera('cam', -Math.PI / 2.3, Math.PI / 3.4, 20, Vector3.Zero(), scene)
        camera.lowerRadiusLimit = 5
        camera.upperRadiusLimit = 80
        camera.lowerBetaLimit = 0.15
        camera.upperBetaLimit = Math.PI / 2.05
        camera.wheelPrecision = 30
        camera.panningSensibility = 0
        camera.inertia = 0.88
        camera.attachControl(canvas, true)
        camera.useAutoRotationBehavior = false

        let now = 0 // seconds since scene start
        let lastTouch = -99
        let tween = null
        const tmpT = new Vector3()
        const home = () => {
          const L = layouts[ctrl.current.layout]
          return { alpha: L.alpha, beta: L.beta, radius: L.radius, tx: 0, ty: 0.3, tz: 0 }
        }
        const flyTo = (to, ms = 1000) => {
          const from = { alpha: camera.alpha, beta: camera.beta, radius: camera.radius, tx: camera.target.x, ty: camera.target.y, tz: camera.target.z }
          let da = to.alpha - from.alpha
          da = Math.atan2(Math.sin(da), Math.cos(da))
          const dest = { ...to, alpha: from.alpha + da }
          if (calm) {
            camera.alpha = dest.alpha
            camera.beta = dest.beta
            camera.radius = dest.radius
            camera.setTarget(new Vector3(dest.tx, dest.ty, dest.tz))
            return
          }
          tween = { t0: now, ms, from, to: dest }
        }
        const h0 = home()
        if (calm) {
          camera.alpha = h0.alpha
          camera.beta = h0.beta
          camera.radius = h0.radius
          camera.setTarget(new Vector3(0, 0.3, 0))
        } else {
          camera.alpha = h0.alpha - 1.1
          camera.beta = 0.55
          camera.radius = h0.radius * 1.9
          camera.setTarget(new Vector3(0, 0.3, 0))
          flyTo(h0, 2100)
        }
        const stopTween = () => { tween = null }
        canvas.addEventListener('pointerdown', stopTween)
        canvas.addEventListener('wheel', stopTween, { passive: true })

        // ── layout / filter targets ────────────────────────────────────
        let floorCur = { w: layouts.calendar.floorW, d: layouts.calendar.floorD }
        let floorTgt = { ...floorCur }
        let labelsKey = ''
        const rebuildLabels = (L, name) => {
          const host = labelsRef.current
          if (!host) return
          labelsKey = name
          host.textContent = ''
          L.labels.slice(0, 40).forEach((lb) => {
            const el = document.createElement('span')
            el.className = 'sim3d-label'
            el.textContent = lb.text
            el._p = lb
            host.appendChild(el)
          })
        }
        const apply = () => {
          const { layout: name, filter: f } = ctrl.current
          const L = layouts[name]
          const stagger = name === 'calendar' ? 0.012 : 0.006
          items.forEach((it, i) => {
            Object.assign(it.tgt, L.items[i])
            const keep = f === 'all' || (f === 'win' && it.c.t.result === 'win') || (f === 'loss' && it.c.t.result === 'loss')
            it.tgt.hm = keep ? 1 : 0.03
            it.tgt.vis = keep ? 1 : 0.14
            it.mesh.isPickable = keep
            it.morphDelay = calm ? 0 : now + Math.min(0.7, i * stagger)
          })
          floorTgt = { w: L.floorW, d: L.floorD }
          if (labelsKey !== name) rebuildLabels(L, name)
          if (apiRef.current?.homeOnApply) {
            apiRef.current.homeOnApply = false
            flyTo(home(), 1100)
          }
        }
        // First placement: jump, so the intro rise starts from the real spot.
        {
          const L = layouts[ctrl.current.layout]
          items.forEach((it, i) => {
            Object.assign(it.cur, { x: L.items[i].x, z: L.items[i].z, h: L.items[i].h, w: L.items[i].w })
            it.delay = calm ? 0 : clamp(L.items[i].x / Math.max(1, L.floorW) + 0.5) * 0.9 + it.c.n * 0.05
          })
          floorCur = { w: L.floorW, d: L.floorD }
        }
        apply()

        // ── selection + hover ──────────────────────────────────────────
        let hovered = null
        let selIdx = -1
        let down = null
        const tip = tipRef.current
        const onMove = (e) => {
          const rect = canvas.getBoundingClientRect()
          const pick = scene.pick(e.clientX - rect.left, e.clientY - rect.top, (m) => !!m.metadata && m.isPickable)
          const hit = pick?.hit ? pick.pickedMesh : null
          if (hit !== hovered) {
            if (hovered) hovered.renderOutline = false
            hovered = hit
            if (hovered) hovered.renderOutline = true
            canvas.style.cursor = hovered ? 'pointer' : 'grab'
          }
          if (!tip) return
          if (hit) {
            const t = trades[hit.metadata.idx]
            const win = t.result === 'win'
            const loss = t.result === 'loss'
            tip.innerHTML =
              `<b>${t.date}</b> <span style="opacity:.7">· ${win ? 'WIN' : loss ? 'LOSS' : 'BE'}${t.r ? ` · ${t.r > 0 ? '+' : ''}${t.r}R` : ''}</span><br/>` +
              `<span style="font-size:12px">${moneyRef.current(t.pnl)}</span><span style="opacity:.65"> · equity ${fmt(t.equity ?? 0)}</span>`
            tip.style.opacity = '1'
            const tw = tip.offsetWidth || 120
            const x = Math.min(e.clientX - rect.left + 14, rect.width - tw - 6)
            tip.style.transform = `translate3d(${Math.max(6, x)}px, ${Math.max(6, e.clientY - rect.top + 14)}px, 0)`
          } else tip.style.opacity = '0'
        }
        const onLeave = () => {
          if (tip) tip.style.opacity = '0'
          if (hovered) hovered.renderOutline = false
          hovered = null
        }
        const onDown = (e) => {
          down = { x: e.clientX, y: e.clientY, t: performance.now() }
          lastTouch = now
        }
        const select = (idx) => {
          selIdx = idx
          if (idx < 0) {
            setSelected(null)
            flyTo(home(), 900)
            return
          }
          const it = items[idx]
          const L = layouts[ctrl.current.layout]
          const p = L.items[idx]
          setSelected({ t: trades[idx], idx })
          flyTo({ alpha: camera.alpha, beta: Math.min(camera.beta, Math.PI / 3.2), radius: Math.max(7, L.radius * 0.5), tx: p.x, ty: Math.max(0, p.h) / 2, tz: p.z }, 950)
          fire(p.x, Math.max(0, p.h), p.z, it.c.t.pnl > 0 ? 'win' : it.c.t.pnl < 0 ? 'loss' : 'gold')
        }
        const onUp = (e) => {
          if (!down) return
          const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y)
          const quick = performance.now() - down.t < 350
          down = null
          if (moved > 5 || !quick) return
          const rect = canvas.getBoundingClientRect()
          const pick = scene.pick(e.clientX - rect.left, e.clientY - rect.top, (m) => !!m.metadata && m.isPickable)
          if (pick?.hit) select(pick.pickedMesh.metadata.idx)
          else if (selIdx >= 0) select(-1)
        }
        canvas.addEventListener('pointermove', onMove)
        canvas.addEventListener('pointerleave', onLeave)
        canvas.addEventListener('pointerdown', onDown)
        canvas.addEventListener('pointerup', onUp)
        canvas.style.cursor = 'grab'

        // ── per-frame ──────────────────────────────────────────────────
        const lp = new Vector3()
        const proj = new Vector3()
        let beamLive = false
        scene.onBeforeRenderObservable.add(() => {
          const dt = Math.min(engine.getDeltaTime(), 50) / 1000
          now += dt
          const kk = calm ? 1 : 1 - Math.exp(-dt * 7)

          // camera tween / auto-rotate
          if (tween) {
            const k = clamp((now - tween.t0) / (tween.ms / 1000))
            const e = easeInOutCubic(k)
            const { from, to } = tween
            camera.alpha = from.alpha + (to.alpha - from.alpha) * e
            camera.beta = from.beta + (to.beta - from.beta) * e
            camera.radius = from.radius + (to.radius - from.radius) * e
            tmpT.set(from.tx + (to.tx - from.tx) * e, from.ty + (to.ty - from.ty) * e, from.tz + (to.tz - from.tz) * e)
            camera.setTarget(tmpT)
            if (k >= 1) tween = null
          } else if (!calm && ctrl.current.rotate && selIdx < 0 && !hovered && !down && now - lastTouch > 3 && now > 2.4) {
            camera.alpha += dt * 0.11
          }

          // floor morph
          floorCur.w += (floorTgt.w - floorCur.w) * kk
          floorCur.d += (floorTgt.d - floorCur.d) * kk
          floor.scaling.set(floorCur.w, 1, floorCur.d)
          gridTex.uScale = floorCur.w / gap
          gridTex.vScale = floorCur.d / gap

          // columns
          for (const it of items) {
            const { cur, tgt, mesh } = it
            const mk2 = calm || now >= it.morphDelay ? kk : 0
            cur.x += (tgt.x - cur.x) * mk2
            cur.z += (tgt.z - cur.z) * mk2
            cur.h += (tgt.h - cur.h) * mk2
            cur.w += (tgt.w - cur.w) * mk2
            cur.hm += (tgt.hm - cur.hm) * kk
            cur.vis += (tgt.vis - cur.vis) * kk
            const hoverGoal = mesh === hovered || it.c.i === selIdx ? 1 : 0
            cur.hov += (hoverGoal - cur.hov) * (calm ? 1 : 1 - Math.exp(-dt * 14))
            const g = calm ? 1 : easeOutBack(clamp((now - 0.35 - it.delay) / 0.75))
            const ah = Math.max(0.001, Math.abs(cur.h) * cur.hm * Math.max(0, g) * (1 + cur.hov * 0.07))
            const sgn = cur.h >= 0 ? 1 : -1
            const pulse = it.c.i === selIdx && !calm ? 1 + Math.sin(now * 5) * 0.025 : 1
            const wd = cur.w * (1 + cur.hov * 0.12) * pulse
            mesh.scaling.set(wd, ah, wd)
            mesh.position.set(cur.x, (sgn * ah) / 2, cur.z)
            mesh.visibility = cur.vis
          }

          // beam over the best trade
          if (beam.isEnabled()) {
            const b = items[bestIdx]
            const live = clamp((now - 1.6) / 0.8) * (b.tgt.vis > 0.5 ? 1 : 0)
            const top = Math.abs(b.cur.h) * b.cur.hm
            beam.position.set(b.cur.x, top + 2, b.cur.z)
            bm.alpha = live * (0.28 + Math.sin(now * 2.4) * 0.1)
            if (!beamLive && live > 0.95 && !calm) {
              beamLive = true
              fire(b.cur.x, top, b.cur.z, 'gold')
            }
          }
        })

        // HTML day / date labels follow the scene
        scene.onAfterRenderObservable.add(() => {
          const host = labelsRef.current
          if (!host) return
          const w = engine.getRenderWidth()
          const h = engine.getRenderHeight()
          const rect = canvas.getBoundingClientRect()
          const sx = rect.width / w
          const sy = rect.height / h
          const vpt = camera.viewport.toGlobal(w, h)
          const tm = scene.getTransformMatrix()
          for (const el of host.children) {
            const p = el._p
            lp.set(p.x, 0, p.z)
            Vector3.ProjectToRef(lp, Matrix.IdentityReadOnly, tm, vpt, proj)
            const ok = proj.z > 0 && proj.z < 1 && proj.x > 0 && proj.x < w && proj.y > 0 && proj.y < h
            el.style.opacity = ok ? '' : '0'
            el.style.transform = `translate3d(${proj.x * sx}px, ${proj.y * sy}px, 0) translate(-50%, -50%)`
          }
        })

        engine.runRenderLoop(() => scene.render())
        const ro = new ResizeObserver(() => engine.resize())
        ro.observe(canvas)

        apiRef.current = {
          apply,
          homeOnApply: false,
          reset: () => select(-1),
          focus: (idx) => select(idx),
          snapshot: () => {
            scene.render()
            const out = document.createElement('canvas')
            out.width = canvas.width
            out.height = canvas.height
            const g = out.getContext('2d')
            g.fillStyle = getComputedStyle(wrapRef.current).getPropertyValue('--ta-bg').trim() || '#e9e6dc'
            g.fillRect(0, 0, out.width, out.height)
            g.drawImage(canvas, 0, 0)
            out.toBlob((blob) => {
              if (!blob) return
              const a = document.createElement('a')
              a.href = URL.createObjectURL(blob)
              a.download = `profit-landscape-${ctrl.current.layout}.png`
              a.click()
              setTimeout(() => URL.revokeObjectURL(a.href), 4000)
            })
          },
        }
        setState('ready')
        cleanup = () => {
          apiRef.current = null
          ro.disconnect()
          canvas.removeEventListener('pointermove', onMove)
          canvas.removeEventListener('pointerleave', onLeave)
          canvas.removeEventListener('pointerdown', onDown)
          canvas.removeEventListener('pointerup', onUp)
          canvas.removeEventListener('pointerdown', stopTween)
          canvas.removeEventListener('wheel', stopTween)
          engine.stopRenderLoop()
          motes?.dispose()
          burst?.dispose()
          glow.dispose()
          scene.dispose()
          engine.dispose()
        }
      } catch (err) {
        console.warn('3D view unavailable', err)
        if (!disposed) setState('error')
      }
    })()
    return () => {
      disposed = true
      cleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trades])

  // Changing the layout re-frames the camera too.
  const changeLayout = useCallback((v) => {
    if (apiRef.current) apiRef.current.homeOnApply = true
    setSelected(null)
    setLayout(v)
  }, [])

  const goFull = () => {
    const el = wrapRef.current
    if (!el) return
    if (document.fullscreenElement) document.exitFullscreen?.()
    else el.requestFullscreen?.()
  }

  return (
    <div
      ref={wrapRef}
      className="relative h-[64vh] min-h-[380px] w-full overflow-hidden rounded-2xl border"
      style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 30%, transparent)', backgroundColor: 'color-mix(in srgb, var(--ta-surface) 70%, transparent)' }}
    >
      <style>{`
        .sim3d-label{position:absolute;left:0;top:0;font-size:9px;font-weight:700;letter-spacing:.02em;color:var(--ta-ink);opacity:.62;white-space:nowrap;pointer-events:none;will-change:transform;animation:sim3dIn .5s ease both}
        @keyframes sim3dIn{from{opacity:0}to{opacity:.62}}
        @media (prefers-reduced-motion: reduce){.sim3d-label{animation:none}}
      `}</style>
      <canvas ref={canvasRef} className="h-full w-full touch-none outline-none" aria-label="3D profit landscape. Drag to rotate, scroll to zoom, click a column to focus it." />
      <div ref={labelsRef} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" />
      <div ref={tipRef} className="pointer-events-none absolute left-0 top-0 z-20 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[10px] leading-snug opacity-0 shadow-xl" style={{ backgroundColor: 'var(--ta-ink)', color: 'var(--ta-surface)', transition: 'opacity .12s ease' }} />

      {state === 'ready' && (
        <>
          {/* top-left: live stats */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-2.5 top-2.5 z-10 flex max-w-[calc(100%-1.25rem)] flex-wrap items-center gap-1.5"
          >
            <div className="rounded-2xl px-3 py-1.5" style={glass}>
              <div className="text-[9px] font-semibold opacity-60">Net result</div>
              <div className="text-[15px] font-black tabular-nums leading-none" style={{ color: stats.net >= 0 ? '#12a150' : '#d93636' }}>
                <CountUp value={stats.net} format={(v) => moneyRef.current(v)} />
              </div>
            </div>
            <div className="rounded-2xl px-3 py-1.5" style={glass}>
              <div className="text-[9px] font-semibold opacity-60">Win rate</div>
              <div className="text-[15px] font-black tabular-nums leading-none"><CountUp value={stats.rate} format={(v) => `${v.toFixed(1)}%`} /></div>
            </div>
            <div className="rounded-2xl px-3 py-1.5" style={glass}>
              <div className="text-[9px] font-semibold opacity-60">Wins / Losses</div>
              <div className="text-[15px] font-black tabular-nums leading-none">
                <span style={{ color: '#12a150' }}><CountUp value={stats.wins} format={(v) => Math.round(v)} /></span>
                <span className="opacity-40"> / </span>
                <span style={{ color: '#d93636' }}><CountUp value={stats.losses} format={(v) => Math.round(v)} /></span>
                <span className="ml-1 text-[9px] font-semibold opacity-55">of {stats.n}</span>
              </div>
            </div>
          </motion.div>

          {/* top-right: controls */}
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.65, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-2.5 top-2.5 z-10 flex max-w-[calc(100%-1.25rem)] flex-wrap items-center justify-end gap-1.5"
          >
            <Seg id="layout" label="Layout" value={layout} onChange={changeLayout} options={LAYOUTS} />
            <Seg id="filter" label="Filter" value={filter} onChange={setFilter} options={FILTERS} />
            <IconBtn icon={rotate ? 'pause' : 'play'} label={rotate ? 'Pause auto-rotate' : 'Start auto-rotate'} active={rotate} onClick={() => setRotate((r) => !r)} />
            <IconBtn icon="reset" label="Reset view" onClick={() => apiRef.current?.reset()} />
            <IconBtn icon="camera" label="Save picture (PNG)" onClick={() => apiRef.current?.snapshot()} />
            <IconBtn icon="full" label="Full screen" onClick={goFull} />
          </motion.div>

          {/* bottom: jump chips + hint */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="absolute bottom-2.5 left-2.5 z-10 flex flex-wrap items-center gap-1.5"
          >
            {stats.best && <Chip icon="star" tint="#e0a100" text={`Best ${moneyRef.current(stats.best.t.pnl)}`} onClick={() => apiRef.current?.focus(stats.best.idx)} />}
            {stats.worst && stats.worst.t.pnl < 0 && <Chip icon="warn" tint="#d93636" text={`Worst ${moneyRef.current(stats.worst.t.pnl)}`} onClick={() => apiRef.current?.focus(stats.worst.idx)} />}
            <span className="hidden text-[9px] font-semibold opacity-60 sm:inline" style={{ color: 'var(--ta-ink)' }}>Drag to rotate · scroll to zoom · click a column</span>
          </motion.div>

          {/* legend */}
          <div className="pointer-events-none absolute bottom-3 right-3 z-10 flex items-center gap-1.5 text-[9px] font-semibold" style={{ color: 'var(--ta-ink)' }}>
            <span className="opacity-60">small</span>
            <span className="flex overflow-hidden rounded-full" style={{ border: '1px solid color-mix(in srgb, var(--ta-slate) 30%, transparent)' }}>
              {GREEN_TIERS.map((c) => <i key={c} className="block h-2 w-4" style={{ background: c }} />)}
              {RED_TIERS.map((c) => <i key={c} className="block h-2 w-4" style={{ background: c }} />)}
            </span>
            <span className="opacity-60">big</span>
          </div>

          {/* selected trade */}
          <AnimatePresence>
            {selected && (
              <motion.div
                key={selected.idx}
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute bottom-12 left-2.5 z-20 w-[220px] rounded-2xl p-3 shadow-xl"
                style={glass}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-[10px] font-semibold opacity-60">{selected.t.date}</div>
                    <div className="text-[18px] font-black leading-tight tabular-nums" style={{ color: selected.t.pnl > 0 ? '#12a150' : selected.t.pnl < 0 ? '#d93636' : 'inherit' }}>
                      {moneyRef.current(selected.t.pnl)}
                    </div>
                  </div>
                  <button type="button" aria-label="Close" onClick={() => apiRef.current?.reset()} className="rounded-full p-1 opacity-60 hover:opacity-100">
                    <Ico d={ICONS.close} size={12} />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1 text-[9px]">
                  {[
                    ['Result', selected.t.result === 'win' ? 'Win' : selected.t.result === 'loss' ? 'Loss' : 'BE'],
                    ['R', selected.t.r ? `${selected.t.r > 0 ? '+' : ''}${selected.t.r}R` : '0R'],
                    ['Equity', fmt(selected.t.equity ?? 0)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg px-1.5 py-1" style={{ background: 'color-mix(in srgb, var(--ta-slate) 9%, transparent)' }}>
                      <div className="opacity-55">{k}</div>
                      <div className="text-[11px] font-extrabold tabular-nums">{v}</div>
                    </div>
                  ))}
                </div>
                {selected.t.tp ? <div className="mt-1.5 text-[9px] font-semibold opacity-60">{selected.t.tp === 2 ? '1st TP + 2nd TP reached' : '1st TP reached'}</div> : null}
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      {state === 'loading' && <div className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold" style={{ color: 'var(--ta-ink)' }}>Loading 3D view…</div>}
      {state === 'error' && <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-[11px] font-semibold" style={{ color: 'var(--ta-ink)' }}>3D view needs WebGL, which this browser does not have. Everything else works.</div>}
    </div>
  )
}
