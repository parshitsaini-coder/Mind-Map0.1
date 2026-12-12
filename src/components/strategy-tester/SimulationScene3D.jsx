import { useEffect, useRef, useState } from 'react'

// 3D "profit landscape": every simulated trade is a column, laid out like a
// calendar (day of the month across, trades of the same day behind each other).
// Green rises above the floor, red sinks below it. Babylon.js is loaded only
// when this tab opens, so the rest of the dashboard stays light.
//
// Props: trades = result of simulate().trades, money = (n) => '+$12'.
export default function SimulationScene3D({ trades, money }) {
  const canvasRef = useRef(null)
  const tipRef = useRef(null)
  const [state, setState] = useState('loading') // loading | ready | error
  const moneyRef = useRef(money)
  useEffect(() => {
    moneyRef.current = money
  })

  useEffect(() => {
    let disposed = false
    let cleanup = () => {}
    const canvas = canvasRef.current
    if (!canvas) return undefined
    ;(async () => {
      try {
        const [{ Engine }, { Scene }, { ArcRotateCamera }, { Vector3 }, { Color3, Color4 }, { HemisphericLight }, { DirectionalLight }, { MeshBuilder }, { StandardMaterial }] = await Promise.all([
          import('@babylonjs/core/Engines/engine'),
          import('@babylonjs/core/scene'),
          import('@babylonjs/core/Cameras/arcRotateCamera'),
          import('@babylonjs/core/Maths/math.vector'),
          import('@babylonjs/core/Maths/math.color'),
          import('@babylonjs/core/Lights/hemisphericLight'),
          import('@babylonjs/core/Lights/directionalLight'),
          import('@babylonjs/core/Meshes/meshBuilder'),
          import('@babylonjs/core/Materials/standardMaterial'),
        ])
        await Promise.all([import('@babylonjs/core/Culling/ray'), import('@babylonjs/core/Rendering/outlineRenderer'), import('@babylonjs/core/Meshes/Builders/boxBuilder'), import('@babylonjs/core/Meshes/Builders/groundBuilder')])
        if (disposed) return

        const engine = new Engine(canvas, true, { antialias: true, alpha: true })
        const scene = new Scene(engine)
        scene.clearColor = new Color4(0, 0, 0, 0)

        // Lay the trades out: x = day of month, z = nth trade of that day.
        const perDay = new Map()
        const cells = trades.map((t) => {
          const day = Number(t.date.slice(8, 10)) || 1
          const n = perDay.get(t.date) || 0
          perDay.set(t.date, n + 1)
          return { t, x: day, z: n }
        })
        const maxAbs = Math.max(1, ...trades.map((t) => Math.abs(t.pnl)))
        const maxZ = Math.max(1, ...cells.map((c) => c.z))
        // Only the span of days that were traded, so the picture is filled.
        const minX = Math.min(...cells.map((c) => c.x))
        const maxX = Math.max(...cells.map((c) => c.x))
        const span = maxX - minX + 1
        const H = 4 // tallest column
        const gap = 1.25
        const cx = ((minX - 1 + (maxX - 1)) * gap) / 2
        const cz = (maxZ * gap) / 2

        const green = new StandardMaterial('g', scene)
        green.diffuseColor = new Color3(0.13, 0.7, 0.36)
        green.specularColor = new Color3(0.25, 0.25, 0.25)
        const red = new StandardMaterial('r', scene)
        red.diffuseColor = new Color3(0.86, 0.2, 0.2)
        red.specularColor = new Color3(0.25, 0.25, 0.25)
        const flat = new StandardMaterial('f', scene)
        flat.diffuseColor = new Color3(0.45, 0.5, 0.58)

        const floor = MeshBuilder.CreateGround('floor', { width: span * gap + 2, height: (maxZ + 1) * gap + 2 }, scene)
        floor.position.set(0, -0.02, 0)
        const fm = new StandardMaterial('fm', scene)
        fm.diffuseColor = new Color3(0.8, 0.83, 0.88)
        fm.specularColor = new Color3(0, 0, 0)
        fm.alpha = 0.35
        floor.material = fm
        floor.isPickable = false

        const meshes = []
        for (const c of cells) {
          const h = Math.max(0.08, (Math.abs(c.t.pnl) / maxAbs) * H)
          const box = MeshBuilder.CreateBox(`t${meshes.length}`, { width: 0.9, depth: 0.9, height: h }, scene)
          const up = c.t.pnl > 0
          box.position.set((c.x - 1) * gap - cx, c.t.pnl >= 0 ? h / 2 : -h / 2, c.z * gap - cz)
          box.material = c.t.pnl === 0 ? flat : up ? green : red
          box.metadata = c
          // Grow from the floor when the scene opens.
          box.scaling.y = 0.001
          meshes.push({ box, target: 1, delay: meshes.length * 12 })
        }

        const camera = new ArcRotateCamera('cam', -Math.PI / 2.3, Math.PI / 3.4, Math.max(12, span * 1.05 + maxZ), Vector3.Zero(), scene)
        camera.lowerRadiusLimit = 6
        camera.upperRadiusLimit = 60
        camera.lowerBetaLimit = 0.15
        camera.upperBetaLimit = Math.PI / 2.05
        camera.wheelPrecision = 30
        camera.attachControl(canvas, true)
        const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        camera.useAutoRotationBehavior = false

        const hemi = new HemisphericLight('h', new Vector3(0, 1, 0.3), scene)
        hemi.intensity = 0.85
        const sun = new DirectionalLight('s', new Vector3(-0.5, -1, -0.4), scene)
        sun.intensity = 0.55

        // Hover tooltip.
        let hovered = null
        const tip = tipRef.current
        const onMove = (e) => {
          const rect = canvas.getBoundingClientRect()
          const pick = scene.pick(e.clientX - rect.left, e.clientY - rect.top, (m) => !!m.metadata)
          const hit = pick?.hit ? pick.pickedMesh : null
          if (hit !== hovered) {
            if (hovered) hovered.renderOutline = false
            hovered = hit
            if (hovered) {
              hovered.renderOutline = true
            }
          }
          if (!tip) return
          if (hit) {
            const { t } = hit.metadata
            tip.textContent = `${t.date}  ·  ${t.result.toUpperCase()}  ·  ${moneyRef.current(t.pnl)}`
            tip.style.opacity = '1'
            tip.style.transform = `translate3d(${e.clientX - rect.left + 12}px, ${e.clientY - rect.top + 12}px, 0)`
          } else tip.style.opacity = '0'
        }
        const onLeave = () => tip && (tip.style.opacity = '0')
        canvas.addEventListener('pointermove', onMove)
        canvas.addEventListener('pointerleave', onLeave)

        let t0 = performance.now()
        scene.onBeforeRenderObservable.add(() => {
          const now = performance.now() - t0
          for (const m of meshes) {
            const k = calm ? 1 : Math.min(1, Math.max(0, (now - m.delay) / 420))
            // ease-out expo, so it settles softly
            m.box.scaling.y = Math.max(0.001, k === 1 ? 1 : 1 - Math.pow(2, -10 * k))
          }
          if (!calm && now > 900) camera.alpha += 0.00009 * Math.min(engine.getDeltaTime(), 50) * (hovered ? 0 : 1)
        })
        // Stop spinning once the person takes hold of the scene.
        canvas.addEventListener('pointerdown', () => (t0 = -1e9))

        engine.runRenderLoop(() => scene.render())
        const onResize = () => engine.resize()
        const ro = new ResizeObserver(onResize)
        ro.observe(canvas)
        setState('ready')
        cleanup = () => {
          ro.disconnect()
          canvas.removeEventListener('pointermove', onMove)
          canvas.removeEventListener('pointerleave', onLeave)
          engine.stopRenderLoop()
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
  }, [trades])

  return (
    <div className="relative h-[52vh] min-h-[320px] w-full overflow-hidden rounded-2xl border" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 30%, transparent)', backgroundColor: 'color-mix(in srgb, var(--ta-surface) 70%, transparent)' }}>
      <canvas ref={canvasRef} className="h-full w-full touch-none outline-none" aria-label="3D profit landscape. Drag to rotate, scroll to zoom." />
      <div ref={tipRef} className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-lg px-2 py-1 text-[10px] font-bold opacity-0 shadow-lg" style={{ backgroundColor: 'var(--ta-ink)', color: 'var(--ta-bg, #fff)', transition: 'opacity .12s ease' }} />
      {state === 'loading' && <div className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold" style={{ color: 'var(--ta-ink)' }}>Loading 3D view…</div>}
      {state === 'error' && <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-[11px] font-semibold" style={{ color: 'var(--ta-ink)' }}>3D view needs WebGL, which this browser does not have. Everything else works.</div>}
      {state === 'ready' && <div className="pointer-events-none absolute bottom-2 left-3 text-[9px] font-semibold opacity-70" style={{ color: 'var(--ta-ink)' }}>Drag to rotate · scroll to zoom · each column is one trade, day of month across</div>}
    </div>
  )
}
