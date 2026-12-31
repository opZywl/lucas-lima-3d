import type { World } from '../src/world/world.ts'
import { film, photos } from './blast.film.ts'

const world = () => (window as any).__world as World
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

export async function ready() {
  while (!world()?.progress) await pause(150)
  const { progress, engine } = world()
  return { tier: engine.ctx.quality.tier, children: progress!.group.children.map((child) => child.name), creatures: new Set(world().regions.points('animal').map((point) => (point as any).kind)).size }
}

const beside = (out: number, up: number, back: number, lift = 1.6) => () => {
  const { position, forward } = world().engine.ctx.car
  const sx = -forward.z
  const sz = forward.x
  return { eye: [position.x + sx * out - forward.x * back, position.y + up, position.z + sz * out - forward.z * back], look: [position.x, position.y + lift, position.z], fov: 48 }
}

export const burst = (options = {}) => film(() => world().progress!.confetti(world().engine.ctx.car.position, 1), { every: 0.22, frames: 16, columns: 4, wide: 480, view: beside(3.5, 3.1, 9.5, 2.2), ...options })

export const chase = (options = {}) => film(() => world().ui.achievements.ledger.add('photo'), { every: 0.2, frames: 16, columns: 4, wide: 480, ...options })

export const follow = async (id: string, options = {}) => {
  world().ui.achievements.places.follow(id)
  return film(() => {}, { every: 0.2, frames: 8, columns: 4, wide: 480, ...options })
}

export { film, photos, beside }

export const hats = async () => {
  const { progress, ui } = world()
  const names = progress!.hats!.names
  const views = names.map((name) => ({ ...beside(2.6, 2.7, 5.4, 1.5)(), run: () => progress!.hats!.wear(name, true) }))
  const { wardrobe } = ui.achievements
  const done = await photos(views, { columns: 4, wide: 480, settle: 14 })
  progress!.hats!.wear(wardrobe.worn.hat, true)
  return done
}

export const survey = async (from = 0, to = 99) => {
  const { regions, engine, ui } = world()
  for (const id of ['lucas', 'natal', 'praia', 'serra', 'mistico'] as const) await regions.load(id)
  await pause(1500)
  const list = ui.achievements.places.list.slice(from, to)
  const views = list.map((place) => {
    const y = Math.max(engine.ground.height(place.x, place.z), engine.ground.water(place.x, place.z))
    const far = place.seen ? 60 : 24
    return { eye: [place.x + far * 0.62, y + far * 0.55, place.z + far * 0.78], look: [place.x, y + 2.5, place.z], fov: 52, run: () => engine.climate.settle(place.x, place.z) }
  })
  await photos(views, { columns: 6, wide: 426, settle: 9 })
  const sheet = document.body.lastElementChild as HTMLCanvasElement
  const ink = sheet.getContext('2d')!
  const tall = sheet.height / Math.ceil(views.length / 6)
  ink.font = '700 20px monospace'
  list.forEach((place, k) => {
    ink.fillStyle = '#000'
    ink.fillRect((k % 6) * 426, Math.floor(k / 6) * tall, 190, 26)
    ink.fillStyle = '#fff'
    ink.fillText(place.id, (k % 6) * 426 + 6, Math.floor(k / 6) * tall + 20)
  })
  return list.length
}
