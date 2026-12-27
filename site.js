const { sin, cos, PI, sqrt } = Math
const turn = 2 * PI

// Both the contour lines and the network follow the same moving surface.
function fold(a, z, r, drift, phase) {
  const t = a + drift
  const wave = 5 * t + 1.25 * sin(3 * a - phase + 3 * z) + .8 * cos(6 * t + phase)
  const groove = (.5 + .5 * sin(wave)) ** 2
  return r * (1 - .205 * groove + .065 * cos(3 * t + 4 * z) + .06 * sin(7 * a + 7 * z))
}

function makeFibres(n) {
  const layers = Array.from({length: n}, () => [])
  const points = []
  for (let i = 0; i < 244; i++) {
    const a = i * 2.399963 + .14 * sin(13 * i)
    const r = .93 * sqrt((i + 1) / 244)
    const layer = Math.floor(n * Math.acos(r) * 2 / PI)
    const p = {a, outer: [], x: r * cos(a), y: r * sin(a), weight: .5 + .5 * sin(i * 5)}
    p.links = points.filter(q => (q.x-p.x)**2 + (q.y-p.y)**2 < .018)
    for (const q of p.links) q.outer.push(p)
    points.push(p)
    layers[layer].push(p)
  }
  // A link always points inward. Keep the longer paths for travelling impulses.
  const paths = []
  for (const start of points.slice(-42)) {
    const path = [start]
    let p = start
    while (p.links.length && path.length < 9) {
      p = p.links[0]
      path.push(p)
    }
    if (path.length >= 6) paths.push(path)
  }
  return { layers, paths }
}

let fibres
function drawFibres(ctx, points, size) {
  ctx.save()
  ctx.strokeStyle = ctx.fillStyle = '#26384a'
  ctx.lineWidth = .62 / size
  for (const p of points) {
    ctx.beginPath()
    for (const q of p.outer) {
      ctx.moveTo(p.u, p.v)
      ctx.lineTo(q.u, q.v)
    }
    ctx.globalAlpha = .28
    ctx.stroke()
    ctx.globalAlpha = .33 + .32 * p.weight
    ctx.beginPath()
    ctx.arc(p.u, p.v, (.78 + p.weight * .85) / size, 0, turn)
    ctx.fill()
  }
  ctx.restore()
}

function pulse(ctx, time, size) {
  const paths = fibres.paths
  if (!paths.length) return
  ctx.save()
  for (let k = 0; k < 3; k++) {
    const age = time * .23 + k / 3
    const travel = (age % 1) * 1.6
    if (travel >= 1) continue
    const route = paths[(k * 13 + Math.floor(age) * 5) % paths.length]
    const path = []
    for (let i = 0; i < 8; i++) {
      const pos = Math.max(0, travel * (route.length - 1) - i * .135)
      const j = Math.floor(pos)
      const a = route[j], b = route[j + 1]
      path.push([a.u + (b.u - a.u) * (pos - j), a.v + (b.v - a.v) * (pos - j)])
    }
    ctx.lineWidth = 1.3 / size
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#405a73'
    for (let i = 1; i < path.length; i++) {
      ctx.globalAlpha = .4 * sin(PI * travel) * (1 - i / path.length)
      ctx.beginPath()
      ctx.moveTo(...path[i-1])
      ctx.lineTo(...path[i])
      ctx.stroke()
    }
    const [x,y] = path[0]
    ctx.globalAlpha = .69 * sin(PI * travel)
    ctx.fillStyle = '#415e7c'
    ctx.beginPath()
    ctx.arc(x, y, 1.8 / size, 0, turn)
    ctx.fill()
  }
  ctx.restore()
}

// Stack contours from back to front. Varying their separation gives the folds depth.
function drawPulse(ctx, size, time, yaw, pitch) {
  const phase = time * .18
  ctx.rotate(-.16 + .08 * sin(.8 * phase) + yaw * .4)
  const ink = ctx.createLinearGradient(-.55, -.9, .3, 1)
  ink.addColorStop(0, '#656973')
  ink.addColorStop(.45, '#242b33')
  ink.addColorStop(1, '#0b1119')
  ctx.lineWidth = Math.max(.0028, .65 / size)
  ctx.strokeStyle = ink
  ctx.fillStyle = '#fcfcfc'
  const n = Math.max(1, Math.min(140, Math.round(size * .62)))
  if (fibres?.layers.length !== n) fibres = makeFibres(n)
  for (let i = 0; i < n; i++) {
    const z = sin(i / n * PI / 2)
    const r = sqrt(1 - z * z)
    const drift = phase * .38 + yaw + .6 * sin(6 * z - .6 * phase)
    const dx = .18 * z * cos(phase) + yaw * z
    const dy = .18 * sin(z * 7 + phase) * z + pitch * z
    ctx.beginPath()
    for (let j = 0; j < 320; j++) {
      const a = turn * j / 320
      const s = fold(a, z, r, drift, phase)
      ctx.lineTo(s * cos(a) * 1.14 + dx, s * sin(a) * .86 + dy)
    }
    ctx.closePath()
    ctx.globalAlpha = .055
    ctx.fill()
    ctx.globalAlpha = .44 + .29 * sin(z * PI)
    ctx.stroke()
    for (const p of fibres.layers[i]) {
      const s = fold(p.a, z, r, drift, phase)
      p.u = s * cos(p.a) * 1.14 + dx
      p.v = s * sin(p.a) * .86 + dy
    }
    if (fibres.layers[i].length) drawFibres(ctx, fibres.layers[i], size)
  }
  pulse(ctx, time, size)
}

const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let width, height, size
let previous = 0
let time = 0
let yaw = 0
let pitch = 0
let targetYaw = 0
let targetPitch = 0
let visible = true

function draw() {
  ctx.clearRect(0, 0, width, height)
  ctx.save()
  ctx.translate(width / 2, height * .42)
  ctx.scale(size, size)
  drawPulse(ctx, size, time, yaw, pitch)
  ctx.restore()
}

function resize() {
  width = canvas.clientWidth
  height = canvas.clientHeight
  const scale = Math.min(devicePixelRatio, 2)
  canvas.width = width * scale
  canvas.height = height * scale
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  size = Math.min(width * .403, height * .41) * .85
  if (size > 0) draw()
}

function animate(now) {
  if (now - previous >= 32) {
    const dt = (now - previous) / 1000
    previous = now
    time += dt * (reducedMotion.matches ? .2 : 1)
    const ease = 1 - Math.exp(-3 * dt)
    yaw += ease * (targetYaw - yaw)
    pitch += ease * (targetPitch - pitch)
    if (visible && size > 0) draw()
  }
  requestAnimationFrame(animate)
}

canvas.addEventListener('pointermove', event => {
  if (reducedMotion.matches || event.pointerType === 'touch') return
  targetYaw = (event.offsetX / width - .5) * .4
  targetPitch = (event.offsetY / height - .5) * .32
})
canvas.addEventListener('pointerleave', () => {
  targetYaw = 0
  targetPitch = 0
})
new ResizeObserver(resize).observe(canvas)
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting }).observe(canvas)
resize()
requestAnimationFrame(animate)
