import type { Soul } from '../../ui/chart'
import type { IconName } from '../../ui/icons'
import type { Text } from '../../types'
import type { World } from '../world'

const same = (text: string): Text => ({ en: text, pt: text })

const KIN: Record<string, { icon: IconName; name: Text; line: Text; tone: string }> = {
  mother: { icon: 'wing', name: { en: 'DRAGON.', pt: 'DRAGÃO.' }, line: { en: 'flies over the whole island', pt: 'voa pela ilha inteira' }, tone: '#7cf5c4' },
  child: { icon: 'wing', name: { en: 'LITTLE DRAGON.', pt: 'FILHOTE.' }, line: { en: 'never far from the mother', pt: 'nunca longe da mãe' }, tone: '#7cf5c4' },
  cub: { icon: 'wing', name: { en: 'LITTLE DRAGON.', pt: 'FILHOTE.' }, line: { en: 'small, fast and curious', pt: 'pequeno, rápido e curioso' }, tone: '#7cf5c4' },
  brasa: { icon: 'wing', name: same('BRASA.'), line: { en: 'the dragon that breathes fire', pt: 'o dragão que cospe fogo' }, tone: '#ff9a4d' },
  breu: { icon: 'wing', name: same('BREU.'), line: { en: 'black, here now and gone in a moment', pt: 'preto, está aqui e de repente some' }, tone: '#c3a1ff' },
  patrol: { icon: 'ship', name: { en: 'HUNTER SHIP.', pt: 'NAVIO DO GANCHO.' }, line: { en: 'on patrol, looking for dragons', pt: 'em patrulha, atrás de dragão' }, tone: '#ff6b5e' },
  chaser: { icon: 'ship', name: { en: 'FAST SKIFF.', pt: 'LANCHA DO GANCHO.' }, line: { en: 'the fastest of the fleet', pt: 'a mais rápida da frota' }, tone: '#ff6b5e' },
  happening: { icon: 'star', name: { en: 'SOMETHING IS HAPPENING.', pt: 'TEM ALGO ACONTECENDO.' }, line: { en: 'go and see', pt: 'vai lá ver' }, tone: '#ffe04a' },
  clash: { icon: 'wave', name: { en: 'THE DEEP DUEL.', pt: 'O DUELO DO FUNDO.' }, line: { en: 'the two giants are fighting right now', pt: 'os dois gigantes estão brigando agora' }, tone: '#6fb7ff' }
}
const seen = (one: object & { about?: boolean; done?: boolean }) => one.about !== false && !one.done
const CLASH = { x: -185, y: 0, z: 500 }

export class Souls {
  readonly list: Soul[] = []
  #world: World
  #used: Record<string, number> = {}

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
    const { wings, hunt, ui } = this.#world
    if (!ui.chart) return
    ui.chart.souls = this.list
    for (const kin in this.#used) if (kin !== 'happening') this.#used[kin] = 0
    const family = wings?.dragons
    if (family) {
      this.#fly('mother', family.pilot.spot)
      for (const child of family.children) this.#fly('child', child.pilot.spot)
    }
    const beasts = wings?.beasts
    if (beasts) {
      for (const one of beasts.flock.prey) if (seen(one as object)) this.#put(this.#take(one.kin in KIN ? one.kin : 'cub'), one.x, one.y, one.z)
      if (beasts.clash.on) this.#put(this.#take('clash'), CLASH.x, CLASH.y, CLASH.z)
    }
    if (hunt) for (const { ship } of hunt.vessels.list) if (ship.mode !== 'away') this.#put(this.#take(ship.kind), ship.x, 0, ship.z, ship.yaw)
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

  #put(soul: Soul, x: number, y: number, z: number, yaw = 0) {
    soul.x = x
    soul.y = y
    soul.z = z
    soul.yaw = yaw
  }
}
