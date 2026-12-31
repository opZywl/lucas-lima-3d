import type { BiomeId } from '../../types.ts'
import type { Point } from '../types.ts'
import { ahead, toward } from './scout.ts'
import type { Stage } from './stage.ts'
import { catchers, dancers, duo, family, greeter, gym, jammers, kickers, loner, portrait, readers, resters, singers, skippers, snowballs, trio, type Troupe } from './troupes.ts'

const BACK = 7.7
const HIGH = 2.75
const LANE = 3.5
const CONE = 0.6
const NEAREST = 9
const FARTHEST = 42
const SEARCH = 7

const HOSTS: Record<BiomeId, Troupe[]> = {
  lucas: [greeter, kickers, dancers, duo, portrait, trio, skippers, jammers, family, duo],
  natal: [greeter, snowballs, singers, duo, portrait, trio, family, dancers, duo],
  praia: [greeter, catchers, jammers, duo, portrait, resters, gym, trio, family, duo],
  serra: [greeter, catchers, readers, duo, gym, portrait, trio, family, loner('photo'), duo],
  mistico: [greeter, readers, duo, singers, portrait, trio, loner('photo'), family, duo, trio]
}

const PLACES: [side: number, turn: number, far: number][] = [[1, 0.42, 12.5], [-1, 0.46, 18], [1, 0.3, 20], [-1, 0.36, 12.5], [1, 0.5, 26], [-1, 0.2, 26], [1, 0.2, 31], [-1, 0.42, 33], [1, 0.36, 37], [-1, 0.24, 38]]

export const welcome = (stage: Stage, [x, , z]: Point, yaw: number) => {
  const { scout } = stage
  const [ex, ez] = ahead(x, z, yaw, -BACK)
  const eye: Point = [ex, scout.floor(ex, ez) + HIGH, ez]
  const taken: { turn: number; wide: number }[] = []
  const first = stage.chance(0.5) ? 1 : -1
  let guests = 0
  for (const [i, troupe] of HOSTS[stage.biome].entries()) {
    const [side, wish, far] = PLACES[i]
    const { room } = troupe
    const turn = side * first * Math.max(wish, Math.asin(Math.min(0.9, (LANE + room) / far)))
    const [gx, gz] = ahead(ex, ez, yaw + turn, far)
    const angle = (px: number, pz: number) => {
      const off = toward(ex, ez, px, pz) - yaw
      return off - Math.PI * 2 * Math.round(off / (Math.PI * 2))
    }
    const spot = scout.search(gx, gz, room, SEARCH, (px, pz) => {
      const d = Math.hypot(px - ex, pz - ez)
      const a = angle(px, pz)
      if (d < NEAREST || d > FARTHEST || Math.abs(a) > CONE || Math.abs(Math.sin(a)) * d < LANE + room) return false
      return taken.every((one) => Math.abs(one.turn - a) > (one.wide + room / d) * 0.6) && scout.sees(eye, px, pz)
    })
    if (!spot) continue
    const [px, pz] = spot
    taken.push({ turn: angle(px, pz), wide: room / Math.hypot(px - ex, pz - ez) })
    scout.hold(px, pz, room)
    troupe.play(stage, px, pz, toward(px, pz, ex, ez))
    guests += troupe.size
  }
  return guests
}
