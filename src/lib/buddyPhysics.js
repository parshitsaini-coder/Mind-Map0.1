// Motion for the toolbar emoji buddies. Pure and DOM-free; units are px and seconds.
export const R = 36 // buddy radius
export const DIZZY_SECONDS = 2.6
const GRAVITY = 2200
const HARD_HIT = 900 // impact speed that knocks a buddy silly
const MAX_SPEED = 2600

export function createBuddy(x, y, vx = 0) {
  return { x, y, vx, vy: 0, squash: 0, squashV: 0, tilt: 0, lift: 0, held: false, dizzy: 0, soft: true, hopWait: 1 + Math.random() * 3 }
}

export function knockOut(b) {
  b.dizzy = DIZZY_SECONDS
}

export function slap(b, dir = Math.random() < 0.5 ? -1 : 1) {
  b.vx = dir * 620
  b.vy = -520
  b.squashV = 5
  knockOut(b)
}

export function hop(b, power = 560) {
  b.vy = -power
  b.squashV = -3.5
}

export function release(b, vx, vy) {
  const k = Math.min(1, MAX_SPEED / (Math.hypot(vx, vy) || 1))
  b.held = false
  b.soft = false
  b.vx = vx * k
  b.vy = vy * k
}

function land(b, speed) {
  b.squashV = Math.min(9, speed / 180)
  if (speed > HARD_HIT && !b.soft) knockOut(b)
  b.soft = false // the drop-in from spawning never counts as a hit
}

// `bounds` is the box the buddy centres may move in.
export function step(buddies, dt, bounds, idle = true) {
  const { left, right, top, bottom } = bounds
  let hit = false
  for (const b of buddies) {
    // squash and stretch is a damped spring
    b.squashV += (-420 * b.squash - 16 * b.squashV) * dt
    b.squash = Math.max(-0.3, Math.min(0.38, b.squash + b.squashV * dt))
    b.lift += ((b.held ? 1 : 0) - b.lift) * Math.min(1, dt * 14)
    const sway = Math.max(-24, Math.min(24, b.vx * 0.025))
    b.tilt += (sway - b.tilt) * Math.min(1, dt * 10)
    b.dizzy = Math.max(0, b.dizzy - dt)
    if (b.held) continue

    b.vy += GRAVITY * dt
    b.x += b.vx * dt
    b.y += b.vy * dt

    if (b.x < left || b.x > right) {
      const speed = Math.abs(b.vx)
      b.x = Math.max(left, Math.min(right, b.x))
      b.vx = -b.vx * 0.62
      if (speed > 120) { land(b, speed); hit = hit || speed > HARD_HIT }
    }
    if (b.y < top) {
      b.y = top
      b.vy = Math.abs(b.vy) * 0.4
    }
    if (b.y >= bottom) {
      const speed = b.vy
      b.y = bottom
      b.vy = speed > 260 ? -speed * 0.45 : 0
      b.vx *= Math.max(0, 1 - dt * 7) // ground friction
      if (speed > 260) { land(b, speed); hit = hit || speed > HARD_HIT }
      // now and then an idle buddy does a little hop
      if (idle && !b.dizzy && b.vy === 0) {
        b.hopWait -= dt
        if (b.hopWait <= 0) {
          hop(b, 300 + Math.random() * 180)
          b.vx = (Math.random() - 0.5) * 220
          b.hopWait = 2 + Math.random() * 5
        }
      }
    }
  }

  // buddies bump into each other
  for (let i = 0; i < buddies.length; i++) {
    for (let j = i + 1; j < buddies.length; j++) {
      const a = buddies[i]
      const b = buddies[j]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d = Math.hypot(dx, dy) || 1
      const overlap = R * 2 - d
      if (overlap <= 0) continue
      const nx = dx / d
      const ny = dy / d
      const speed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
      const share = a.held || b.held ? 1 : 0.5
      if (!a.held) { a.x -= nx * overlap * share; a.y -= ny * overlap * share }
      if (!b.held) { b.x += nx * overlap * share; b.y += ny * overlap * share }
      if (speed > 0) {
        const push = speed * 0.8
        if (!a.held) { a.vx -= push * nx; a.vy -= push * ny }
        if (!b.held) { b.vx += push * nx; b.vy += push * ny }
        if (speed > HARD_HIT) { knockOut(a); knockOut(b); hit = true }
      }
    }
  }
  for (const b of buddies) {
    b.x = Math.max(left, Math.min(right, b.x))
    b.y = Math.min(bottom, b.y)
  }
  return hit
}
