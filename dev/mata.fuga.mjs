import fs from 'node:fs'
import { drive, forest, ground, troupe } from './mata.ronda.mjs'
import { arcano } from './mata.mapa.mjs'
const { Dog } = await import('../src/gloam/dog/dog.ts')
const { Wolf } = await import('../src/gloam/wolf/wolf.ts')
const { Tale } = await import('../src/gloam/tale.ts')
const { denOf } = await import('../src/gloam/den.ts')
const { seeded } = await import('../src/wings/math.ts')
const PAD = { x: 223, z: -176, radius: 16 }

export function cast(seed = 3) {
  const heard = []
  const random = seeded(seed)
  const den = denOf(arcano, PAD, ground)
  const log = (name, x, y, z, volume = 1, rate = 1) => heard.push({ name, x, y, z, volume, rate })
  const quiet = { sound: log, ring() {}, gust() {}, dust() {}, stars() {}, smoke() {}, breath() {}, heed() {}, kick() {}, survey() {}, hush() {}, busy: () => false }
  const dog = new Dog(troupe.dog.cast, den, quiet, random)
  const wolf = new Wolf(troupe.wolf.cast, forest, ground, quiet, random)
  const car = { x: 252, y: 41, z: -161, speed: 0, still: 0, hush: 99, here: true, fx: 0, fz: -1, s: 140, off: 0, along: 1, depth: 20, lens: { x: 0, y: 0, z: 0 } }
  const tale = new Tale(dog, wolf, forest, car, quiet, random)
  return { dog, wolf, car, tale, den, heard, hands: quiet }
}

export function park(car, x, z, yaw, dt = 1 / 60) {
  car.x = x
  car.z = z
  car.y = ground(x, z) + 0.6
  car.fx = -Math.sin(yaw)
  car.fz = -Math.cos(yaw)
  car.speed = 0
  car.still += dt
  car.hush += dt
  const near = forest.road.near(x, z)
  car.s = near.s
  car.off = near.off
  car.lens.x = x + Math.sin(yaw) * 7.8
  car.lens.z = z + Math.cos(yaw) * 7.8
  car.lens.y = car.y + 2.8
  car.depth = forest.inside(x, z)
}

export function live({ dog, wolf, car, tale, den }, dt) {
  const near = Math.hypot(car.x - den.center.x, car.z - den.center.z)
  tale.step(dt, near)
  wolf.step(dt, car)
  dog.step(dt, car)
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('dev/mata.fuga.mjs')) {
  const [, , where = '232,-172,1.57', kind = 'bite', seed = '5'] = process.argv
  const all = cast(Number(seed))
  const { dog, wolf, car, tale, heard } = all
  const DT = 1 / 60
  const moving = where.startsWith('v')
  const [x, z, yaw] = where.split(',').map(Number)
  let s = 60
  const v = Number(where.slice(1))
  for (let i = 0; i < 300; i++) {
    if (moving) drive(car, s, DT)
    else park(car, x, z, yaw)
    live(all, DT)
  }
  if (!moving) tale.start(kind)
  let scene = ''
  let part = ''
  let told = 0
  let t = 0
  let slide = 0
  const paw = { dog: new Float32Array(12), wolf: new Float32Array(12) }
  let before = heard.length
  let least = 99
  let close = 99
  for (; t < 90; t += DT) {
    if (moving) {
      const gap = tale.on && dog.chain.loose ? Math.hypot(dog.x - car.x, dog.z - car.z) : 99
      s += Math.min(v, Math.max(0, (gap - 14) * 1.2)) * DT
      drive(car, Math.min(s, 232), DT)
      if (!told && (161 - s) / v < 7) tale.start(kind, true)
    } else park(car, x, z, yaw)
    live(all, DT)
    if (moving && !tale.on && s > 150 && !told) break
    if (tale.on) told = 1
    if (tale.scene !== scene || tale.part !== part) {
      const names = heard.slice(before).map(({ name }) => name).join(' ')
      before = heard.length
      console.log(`${t.toFixed(2).padStart(6)} ${tale.scene.padEnd(7)} ${tale.part.padEnd(7)} cao ${dog.x.toFixed(1)} ${dog.z.toFixed(1)} v${dog.quad.speed.toFixed(1)} yaw ${dog.quad.yaw.toFixed(2)} s${forest.road.near(dog.x, dog.z).s.toFixed(0)}/${forest.road.near(dog.x, dog.z).off.toFixed(1)} | lobo ${wolf.act} ${wolf.quad.x.toFixed(1)} ${wolf.quad.z.toFixed(1)} v${wolf.quad.speed.toFixed(1)} yaw ${wolf.quad.yaw.toFixed(2)} s${forest.road.near(wolf.quad.x, wolf.quad.z).s.toFixed(0)}/${forest.road.near(wolf.quad.x, wolf.quad.z).off.toFixed(1)} veu ${wolf.veil.toFixed(2)} | ${Math.hypot(dog.x - wolf.quad.x, dog.z - wolf.quad.z).toFixed(1)} m | carro ${Math.hypot(dog.x - car.x, dog.z - car.z).toFixed(1)} ${names}`)
      if (tale.scene === 'bite' && scene === 'pass') {
        const { mouth } = wolf.face
        const c = Math.cos(dog.quad.yaw), k = Math.sin(dog.quad.yaw)
        const [dx, dz] = [mouth[0] - dog.x, mouth[2] - dog.z]
        console.log('       boca do lobo no corpo do cao: lado', (dx * c - dz * k).toFixed(2), 'atras', (dx * k + dz * c).toFixed(2), 'alto', (mouth[1] - dog.quad.y).toFixed(2))
      }
      scene = tale.scene
      part = tale.part
    }
    if (part === 'escort') close = Math.min(close, Math.hypot(dog.x - wolf.quad.x, dog.z - wolf.quad.z))
    for (const [name, { quad }] of [['dog', dog], ['wolf', wolf]]) {
      const { gait } = quad
      const own = paw[name]
      for (let i = 0; i < 4; i++) {
        if (!gait.air[i] && own[i * 3 + 1] === gait.y[i] && Math.hypot(quad.x - (own.x ?? quad.x), quad.z - (own.z ?? quad.z)) < 1) slide = Math.max(slide, Math.hypot(gait.x[i] - own[i * 3], gait.z[i] - own[i * 3 + 2]))
        own[i * 3] = gait.x[i]
        own[i * 3 + 1] = gait.y[i]
        own[i * 3 + 2] = gait.z[i]
      }
      own.x = quad.x
      own.z = quad.z
    }
    if (tale.on) least = Math.min(least, forest.burrow.room(dog.x, dog.z))
    if (told && tale.scene === 'rest' && wolf.act === 'gone') break
  }
  console.log('fim', t.toFixed(1), 's  escorrega', slide.toFixed(3), 'folga', least.toFixed(2), 'escolta', close.toFixed(1), 'corrente', dog.chain.loose ? 'SOLTA' : 'presa', 'cao', dog.x.toFixed(1), dog.z.toFixed(1), dog.act)
  void fs
}
