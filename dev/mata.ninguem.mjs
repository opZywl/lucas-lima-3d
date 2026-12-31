import { drive, forest, ground, troupe } from './mata.ronda.mjs'
import { arcano } from './mata.mapa.mjs'
import { park } from './mata.fuga.mjs'
const { Keeper } = await import('../src/gloam/keeper/keeper.ts')
const { COLS, FAN, LONG, NECK, ROWS } = await import('../src/gloam/keeper/drape.ts')
const { seeded } = await import('../src/wings/math.ts')
export { drive, forest, ground, park }
export const home = arcano.points.find(({ name }) => name === 'keeper')

export function host(seed = 3) {
  const heard = []
  const said = []
  const prints = []
  const met = []
  const car = { x: 252, y: 41, z: -161, speed: 0, still: 0, hush: 99, here: true, fx: 0, fz: -1, s: 140, off: 0, along: 1, depth: 20, lens: { x: 0, y: 0, z: 0 } }
  const all = { car, heard, said, prints, met, clock: 0 }
  all.keeper = new Keeper(troupe.keeper.cast, forest, ground, home, car, {
    sound: (name) => heard.push(name),
    say: (text) => said.push(text),
    print: (x, z, yaw, side) => prints.push({ x, z, yaw, side }),
    stars() {},
    met: () => met.push(all.clock)
  }, seeded(seed))
  return all
}

export function beside(all, far = 5, turn = 0) {
  const { person } = all.keeper
  const yaw = person.yaw + turn
  const x = person.x - Math.sin(yaw) * far
  const z = person.z - Math.cos(yaw) * far
  return [x, z, Math.atan2(x - person.x, z - person.z)]
}

const PLAN = {
  passo: { count: 12, gap: 0.09, before: 4, seen: true, view: [3.4, 1.1, -2.2] },
  frente: { count: 8, gap: 0.12, before: 4, seen: true, view: [-0.6, 1.2, -4.2] },
  abre: { count: 18, gap: 0.12, act: 'open', view: [-1.1, 1.5, -4.4] },
  fala: { count: 12, gap: 0.3, act: 'bow', view: [-1.1, 1.5, -4.4] },
  fecha: { count: 14, gap: 0.13, act: 'close', view: [-1.1, 1.5, -4.4] },
  voa: { count: 16, gap: 0.14, hit: true, view: [-5.5, 2.4, -3.5] }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('dev/mata.ninguem.mjs')) {
  const { Canvas, MOODS, Shadow, hex, sheet } = await import('./dragoes.raster.mjs')
  const { paint, skin } = await import('./mata.film.mjs')
  const sharp = (await import('sharp')).default
  const { data, info } = await sharp('public/assets/gloam/cloak.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const patch = (u, v) => {
    const x = Math.floor((((u % 1) + 1) % 1) * info.width)
    const y = Math.floor((((1 - v) % 1) + 1) % 1 * info.height)
    const o = (y * info.width + x) * 3
    return [0, 1, 2].map((k) => (data[o + k] / 255) ** 2.2)
  }
  const [, , name = 'abre', out = 'notes/mata/ver/ninguem.jpg', seed = '3'] = process.argv
  const plan = PLAN[name]
  const all = host(Number(seed))
  const { keeper, car } = all
  const { person, drape } = keeper
  const DT = 1 / 60
  const tick = (still) => {
    if (still) park(car, ...still)
    keeper.step(DT, false)
    all.clock += DT
  }
  park(car, 252, -161, 0)
  for (let i = 0; i < 60; i++) tick([252, -161, 0])
  const far = [person.x + 60, person.z + 60, 0]
  for (let i = 0; i < 60 * (plan.before ?? 1); i++) {
    tick(far)
    if (plan.seen) drape.step(DT, person)
  }
  if (plan.act) {
    const spot = beside(all)
    for (let i = 0; i < 1200 && keeper.deed !== plan.act; i++) tick(spot)
    console.log(name, keeper.deed, 'depois de', all.clock.toFixed(1), 's')
  }
  if (plan.hit) {
    const [x, z, yaw] = beside(all, 2.2, 0.4)
    park(car, x, z, yaw)
    car.speed = 9
    car.still = 0
  }
  const shots = []
  const TILE = [hex('#27406a'), hex('#223a62')]
  const base = { x: person.x, y: person.y, z: person.z, yaw: person.yaw }
  for (let n = 0; n < plan.count; n++) {
    if (n) for (let i = 0; i < Math.round(plan.gap * 60); i++) {
      if (plan.hit) {
        if (keeper.deed !== 'fly' && keeper.deed !== 'land') { car.x += car.fx * 9 * DT; car.z += car.fz * 9 * DT } else { car.speed = 0; car.still += DT }
        tick()
      } else tick(plan.act ? undefined : far)
      if (plan.act) park(car, car.x, car.z, Math.atan2(-car.fx, -car.fz))
      if (plan.seen) drape.step(DT, person)
    }
    const root = plan.act || plan.hit ? base : person
    const c = Math.cos(root.yaw)
    const s = Math.sin(root.yaw)
    const place = (x, y, z) => [root.x + x * c + z * s, root.y + y, root.z - x * s + z * c]
    const canvas = new Canvas(400, 470, MOODS.mata)
    canvas.sea = -50
    const shadow = new Shadow(MOODS.mata.sun, [person.x, person.y + 1, person.z], 4, 500)
    const body = skin(troupe.keeper.hide, person.bones, person)
    const { index } = troupe.keeper.hide
    if (!keeper.gone) for (let i = body.first; i < body.first + body.count; i += 3) shadow.triangle([0, 1, 2].flatMap((k) => [0, 1, 2].map((a) => body.p[index[i + k] * 3 + a])))
    canvas.shadow = shadow
    canvas.look(place(...plan.view), place(0, plan.hit ? 1.4 : 0.98, 0), plan.hit ? 48 : 34)
    const x0 = Math.floor(root.x * 2) / 2
    const z0 = Math.floor(root.z * 2) / 2
    for (let j = -14; j < 14; j++) for (let i = -14; i < 14; i++) {
      const [x, z] = [x0 + i * 0.5, z0 + j * 0.5]
      const q = [[x, z], [x, z + 0.5], [x + 0.5, z + 0.5], [x + 0.5, z]].map(([a, b]) => [a, ground(a, b), b])
      const flat = Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0])
      for (const [a, b, d] of [[0, 1, 2], [0, 2, 3]]) canvas.triangle(Float32Array.from([...q[a], ...q[b], ...q[d]]), flat, TILE[(Math.round(x * 2) + Math.round(z * 2)) & 1], [1, 1, 1], 0)
    }
    const front = plan.seen ? 2 : (1 - keeper.veil) * 1.08
    const shown = (y) => front - ((Math.min(1, Math.max(0, (y - person.y) / 1.86))) * 0.8 + 0.13) > 0
    if (!keeper.gone) {
      const { hide } = troupe.keeper
      const cut = { ...hide, index: hide.index.slice(), cuts: hide.cuts }
      for (let t = body.first; t < body.first + body.count; t += 3) {
        const kind = hide.tie[hide.index[t] * 4 + 3]
        if (kind === 1 || shown(body.p[hide.index[t] * 3 + 1])) continue
        cut.index[t + 1] = cut.index[t + 2] = cut.index[t]
      }
      paint(canvas, cut, body, { eyes: 1.1 })
    }
    const { at } = drape
    const seat = (i, j) => (j * COLS + i) * 3
    const normal = (i, j) => {
      const l = seat(Math.max(0, i - 1), j)
      const r = seat(Math.min(COLS - 1, i + 1), j)
      const u = seat(i, Math.max(0, j - 1))
      const d = seat(i, Math.min(ROWS - 1, j + 1))
      const a = [0, 1, 2].map((k) => at[d + k] - at[u + k])
      const b = [0, 1, 2].map((k) => at[r + k] - at[l + k])
      const m = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
      const long = Math.hypot(...m) || 1
      return m.map((v) => v / long)
    }
    const knit = (i, j) => {
      const r = NECK + (LONG * j) / (ROWS - 1)
      const a = (i / (COLS - 1) - 0.5) * FAN
      return [0.5 + Math.sin(a) * r * 0.357, 0.97 - (Math.cos(a) * r - 0.48) * 0.645]
    }
    for (let j = 0; j < ROWS - 1; j++) for (let i = 0; i < COLS - 1; i++) {
      const rows = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]
      const p = rows.map(([a, b]) => Array.from(at.slice(seat(a, b), seat(a, b) + 3)))
      if (!shown(p[0][1])) continue
      const m = rows.map(([a, b]) => normal(a, b))
      const [u, v] = knit(i + 0.5, j + 0.5)
      const tone = patch(u, v)
      for (const [a, b, d] of [[0, 1, 2], [0, 2, 3]]) {
        canvas.triangle(Float32Array.from([...p[a], ...p[b], ...p[d]]), Float32Array.from([...m[a], ...m[b], ...m[d]]), tone, [1, 1, 1], 0)
        const back = (k) => m[k].map((x) => -x)
        canvas.triangle(Float32Array.from([...p[a], ...p[d], ...p[b]]), Float32Array.from([...back(a), ...back(d), ...back(b)]), (i * 7 + j * 5) % 6 ? [0.05, 0.04, 0.24] : [0.8, 0.85, 1], [1, 1, 1], 0.4)
      }
    }
    shots.push(await canvas.image())
  }
  await sheet(shots, 6, out)
  console.log(out, keeper.deed, 'veil', keeper.veil.toFixed(2), 'ditos', all.said.filter(Boolean).map((t) => t.pt).join(' | '))
}
