import type { Soul } from '../../ui/chart'
import type { IconName } from '../../ui/icons'
import type { Figure, Look } from '../../ui/map/figures'
import type { Text } from '../../types'
import type { World } from '../world'

const same = (text: string): Text => ({ en: text, pt: text })

interface Kin extends Figure {
  icon: IconName
  name: Text
  line: Text
  tone: string
}

const dragon = (name: Text, line: Text, tone: string, size: number, rank: number, look: Look = 'dragon'): Kin => ({ icon: 'dragon', look, name, line, tone, size, rank })
const ship = (name: Text, line: Text, size: number, rank: number): Kin => ({ icon: 'ship', look: 'ship', name, line, tone: '#ff6b5e', size, rank })

const KIN: Record<string, Kin> = {
  mother: dragon({ en: 'DRAGON.', pt: 'DRAGÃO.' }, { en: 'flies over the whole island', pt: 'voa pela ilha inteira' }, '#7cf5c4', 50, 3),
  child: dragon({ en: 'LITTLE DRAGON.', pt: 'FILHOTE.' }, { en: 'never far from the mother', pt: 'nunca longe da mãe' }, '#7cf5c4', 35, 6, 'cub'),
  cub: dragon({ en: 'LITTLE DRAGON.', pt: 'FILHOTE.' }, { en: 'small, fast and curious', pt: 'pequeno, rápido e curioso' }, '#7cf5c4', 35, 5, 'cub'),
  brasa: dragon(same('BRASA.'), { en: 'the dragon that breathes fire', pt: 'o dragão que cospe fogo' }, '#ff5a36', 44, 4),
  breu: dragon(same('BREU.'), { en: 'black, here now and gone in a moment', pt: 'preto, está aqui e de repente some' }, '#c3a1ff', 80, 0, 'shade'),
  patrol: ship({ en: 'HUNTER SHIP.', pt: 'NAVIO DO GANCHO.' }, { en: 'on patrol, looking for dragons', pt: 'em patrulha, atrás de dragão' }, 27, 1),
  chaser: ship({ en: 'FAST SKIFF.', pt: 'LANCHA DO GANCHO.' }, { en: 'the fastest of the fleet', pt: 'a mais rápida da frota' }, 22, 2),
  train: { icon: 'route', look: 'train', name: { en: 'THE NIGHT TRAIN.', pt: 'O CORUJÃO.' }, line: { en: 'circles the lake and takes your car along from the station', pt: 'dá a volta no lago e leva o carro de carona, na estação' }, tone: '#ffc861', size: 36, rank: 7 },
  happening: { icon: 'star', look: 'star', name: { en: 'SOMETHING IS HAPPENING.', pt: 'TEM ALGO ACONTECENDO.' }, line: { en: 'go and see', pt: 'vai lá ver' }, tone: '#ffe04a', size: 30, rank: -1 }
}
const DEN: Text = { en: 'black and huge, sleeps inside Skull Peak', pt: 'preto e enorme, dorme no Pico da Caveira' }
const seen = (one: object & { about?: boolean; done?: boolean }) => one.about !== false && !one.done
const JUMP = 30
const CAB = 5
const EASE = 0.18

export class Souls {
  readonly list: Soul[] = []
  #world: World
  #used: Record<string, number> = {}
  #rail = { x: 0, y: 0, z: 0 }

  constructor(world: World) {
    this.#world = world
    const event = this.#take('happening')
    event.on = false
    world.engine.ctx.events.on('happening', ({ state, position }) => {
      event.on = position !== null && (state === 'soon' || state === 'start')
      if (position) this.#put(event, position.x, position.y, position.z)
    })
  }

  update() {
    const { wings, hunt, lair, rails, ui } = this.#world
    if (!ui.chart) return
    ui.chart.souls = this.list
    ui.chart.duel = !!wings?.beasts?.clash.on
    for (const kin in this.#used) if (kin !== 'happening') this.#used[kin] = 0
    const family = wings?.dragons
    if (family) {
      this.#fly('mother', family.pilot.spot)
      for (const child of family.children) this.#fly('child', child.pilot.spot)
    }
    const beasts = wings?.beasts
    if (beasts) {
      for (const one of beasts.flock.prey) {
        if (!seen(one as object)) continue
        const soul = this.#take(one.kin in KIN ? one.kin : 'cub')
        this.#put(soul, one.x, one.y, one.z)
        if (lair && soul.kin === 'breu') soul.line = DEN
      }
    }
    if (hunt) for (const { ship } of hunt.vessels.list) if (ship.mode !== 'away') this.#put(this.#take(ship.kind), ship.x, 0, ship.z, ship.yaw)
    if (rails) {
      const { x, y, z } = rails.line.at(rails.s - CAB, this.#rail)
      this.#put(this.#take('train'), x, y, z)
    }
    for (const soul of this.list) if (soul.kin !== 'happening') soul.on = soul.order < this.#used[soul.kin]
  }

  #fly(kin: string, spot: ArrayLike<number>) {
    this.#put(this.#take(kin), spot[0], spot[1], spot[2])
  }

  #take(kin: string) {
    const order = this.#used[kin] ?? 0
    this.#used[kin] = order + 1
    for (const soul of this.list) if (soul.kin === kin && soul.order === order) return soul
    const soul: Soul = { id: `${kin}:${order}`, kin, order, ...KIN[kin], x: 0, y: 0, z: 0, yaw: 0, on: true }
    this.list.push(soul)
    return soul
  }

  #put(soul: Soul, x: number, y: number, z: number, yaw?: number) {
    const dx = x - soul.x
    const dz = z - soul.z
    if (yaw !== undefined) soul.yaw = yaw
    else if (Math.abs(dx) + Math.abs(dz) > 0.04) {
      const turn = Math.atan2(-dx, -dz) - soul.yaw
      soul.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (Math.abs(dx) + Math.abs(dz) > JUMP ? 1 : EASE)
    }
    soul.x = x
    soul.y = y
    soul.z = z
  }
}
