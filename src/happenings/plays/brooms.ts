import { AdditiveBlending, BufferAttribute, LatheGeometry, MeshBasicNodeMaterial, PlaneGeometry, Vector2, Vector3, Quaternion } from 'three/webgpu'
import { attribute, float, length, mix, positionGeometry, smoothstep, uv, varyingProperty, vec3, vec4 } from 'three/tsl'
import { LAMPS, lampAt } from '../../skies/brooms/arch'
import type { Gate, Race, Who } from '../../skies/brooms/race'
import type { Text } from '../../types'
import { Crowd } from '../crowd'
import { backOut, clamp, smooth } from '../ease'
import type { Mark } from '../marks'
import { Play, type Verdict, type Words } from '../play'
import type { Spot3 } from '../reach'
import { rung } from '../rules/slalom'
import { GOLD, PARTY, WHITE, tone, type Tone } from '../tones'
import { semitone } from '../voice'

const SHOWN = 6
const FAR = 250
const SIDEWAYS = 2.2
const CLOSE = 0.9
const CHEER = 5.6
const PATIENCE = 14
const AMBER = tone('#ffc02e')
const VIOLET = tone('#a77bff')
const MINT = tone('#5dffb4')
const SUN = tone('#ffd84a')
const ROSE = tone('#ff5f8a')
const DARK = tone('#3b2a7a')
const PLACES = { pt: ['1º', '2º', '3º', '4º', '5º'], en: ['1st', '2nd', '3rd', '4th', '5th'] }
const FIRST: Words = [{ en: 'FIRST PLACE.', pt: 'PRIMEIRO LUGAR.' }, { en: 'four wheels, zero brooms', pt: 'quatro rodas, nenhuma vassoura' }]
const RANKS: Text[] = [
  { en: 'SECOND PLACE.', pt: 'SEGUNDO LUGAR.' },
  { en: 'THIRD PLACE.', pt: 'TERCEIRO LUGAR.' },
  { en: 'FOURTH PLACE.', pt: 'QUARTO LUGAR.' },
  { en: 'LAST PLACE.', pt: 'ÚLTIMO LUGAR.' }
]
const BOASTS: Record<Who, Text> = {
  hasty: { en: 'the hasty one will never stop talking about it', pt: 'o apressado nunca mais vai parar de falar nisso' },
  grand: { en: 'the winner did not even ruffle the cloak', pt: 'quem ganhou nem amassou a capa' },
  rookie: { en: 'you lost to a beginner', pt: 'você perdeu para quem começou ontem' },
  granny: { en: 'grandma won. again', pt: 'a vovó ganhou. de novo' }
}

const lantern = () => {
  const outline = [[0, 0.47], [0.1, 0.47], [0.13, 0.36], [0.21, 0.34], [0.34, 0.19], [0.385, 0], [0.34, -0.19], [0.21, -0.34], [0.13, -0.36], [0.1, -0.45], [0.028, -0.47], [0.05, -0.76], [0, -0.78]]
  const geometry = new LatheGeometry(outline.reverse().map(([x, y]) => new Vector2(x, y)), 9)
  const at = geometry.attributes.position
  geometry.setAttribute('cap', new BufferAttribute(Float32Array.from({ length: at.count }, (_, i) => (Math.abs(at.getY(i)) > 0.35 ? 1 : 0)), 1))
  return geometry
}

export default class BroomRace extends Play {
  within = 70
  #race: Race | null = null
  #lamps!: Crowd
  #halos!: Crowd
  #mark: Mark | null = null
  #grown = new Float32Array(64)
  #passed = new Float32Array(64)
  #clock = 0
  #fade = 0
  #alone = 0
  #rank = 1
  #at = new Float32Array(3)
  #aim: Spot3 = { x: 0, y: 0, z: 0 }
  #spin = new Quaternion()
  #tilt = new Quaternion()
  #axis = new Vector3()

  async build() {
    const { kit, group } = this
    const paper = new MeshBasicNodeMaterial({ fog: false })
    const dye: any = (varyingProperty as any)('vec3', 'vInstanceColor')
    const high: any = (positionGeometry as any).y.abs()
    const cap: any = attribute('cap', 'float')
    paper.colorNode = mix(dye.mul(mix(float(1.5), float(0.85), smoothstep(0.02, 0.34, high))), (vec3 as any)(...DARK), smoothstep(0.4, 0.6, cap)) as any
    this.#lamps = new Crowd('race lanterns', lantern(), paper, SHOWN * LAMPS, { tinted: true })
    const glow = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending })
    const away: any = length((uv() as any).sub(0.5)).mul(2)
    glow.colorNode = vec4(dye.mul(away.oneMinus().max(0).pow(2.4)).mul(0.62), 1)
    this.#halos = new Crowd('race halos', new PlaneGeometry(1, 1), glow, SHOWN * LAMPS, { tinted: true, order: 5 })
    group.add(this.#lamps.mesh, this.#halos.mesh)
    await Promise.all([kit.enter(group), kit.bits.prepare(['star*', 'paper'])])
    group.visible = false
  }

  open() {
    const { kit } = this
    const race = kit.world.skies?.race ?? null
    if (!race || race.out || kit.away(race.start.x, race.start.z) > FAR) return false
    this.#race = race
    race.onPart = this.#puff
    race.line()
    this.goal = race.gates.length
    this.#grown.fill(0)
    this.#passed.fill(-1)
    this.#clock = this.#fade = this.#alone = 0
    this.#lamps.clear()
    this.#halos.clear()
    this.#mark = kit.marks.take()
    this.#point(race.start)
    this.group.visible = true
    return true
  }

  #puff = (x: number, y: number, z: number) => this.kit.bits.toss({ shape: 'star*', count: 9, x, y, z, colors: [...GOLD, WHITE], out: 5, up: 1, size: 0.42, life: 0.9, gravity: 5, drag: 1.6 })

  #point({ x, y, z }: Spot3) {
    this.#aim.x = x
    this.#aim.y = y
    this.#aim.z = z
    this.place = this.#aim
  }

  soon(dt: number, left: number) {
    const race = this.#race!
    if (left < 1.7) race.early()
    this.#draw(dt)
    this.#mark?.set({ ...this.#aim, radius: 3.2, color: AMBER, alpha: 0.95, fill: 0.01, arrow: 4.6, beam: 30 })
  }

  go() {
    const race = this.#race!
    race.go()
    race.allowed = race.gates[0].s
    this.#point(race.gates[0])
    for (const rider of race.riders) this.kit.world.skies?.scene.say('broomSwish', { position: rider, volume: 1.3 })
  }

  step(dt: number): Verdict | null {
    const race = this.#race!
    const gate = race.gates[this.done]
    this.#draw(dt)
    if (gate && race.mine >= gate.s - CLOSE && Math.abs(race.lane) < gate.half + SIDEWAYS) {
      this.#cross(gate)
      const news = this.count()
      this.#rank = race.place
      const after = race.gates[this.done]
      race.allowed = after?.s ?? race.course.length
      if (after) this.#point(after)
      if (news) return this.#rank > 1 ? 'lost' : 'won'
    }
    if (race.order.length < race.riders.length) return null
    this.#alone += dt
    if (this.#alone < PATIENCE) return null
    this.#rank = race.riders.length + 1
    return 'lost'
  }

  #cross(gate: Gate) {
    const { kit } = this
    const { x, y, z, top } = gate
    this.#passed[this.done] = 0
    const last = this.done === this.goal - 1
    kit.bits.toss({ shape: 'star*', count: last ? 26 : 10, x, y: y + top * 0.8, z, colors: last ? PARTY : [...GOLD, WHITE], out: 6, up: 4, size: 0.5, life: 1, gravity: 6, drag: 1.4 })
    kit.wave(x, y, z, last ? 9 : 6, last ? SUN : MINT)
    kit.voice.say('star', { rate: semitone(rung(this.done % 11)) })
  }

  #draw(dt: number) {
    const { kit } = this
    const race = this.#race!
    this.#clock += dt
    const running = this.#fade <= 0
    const eye = kit.ctx.camera.quaternion
    const first = Math.max(0, this.done - 1)
    for (let g = first; g < first + SHOWN; g++) {
      const slot = (g % SHOWN) * LAMPS
      const gate = race.gates[g]
      const gone = gate ? this.#passed[g] : 1
      if (gate) {
        this.#grown[g] = clamp(this.#grown[g] + (running ? dt / 0.7 : -dt / 0.5))
        if (gone >= 0) this.#passed[g] += dt / 0.8
      }
      for (let i = 0; i < LAMPS; i++) this.#lamp(slot + i, i, g, gate, gone, running, eye)
    }
    this.#lamps.commit()
    this.#halos.commit()
    const next = race.gates[this.done]
    if (this.#mark && next && running) this.#mark.set({ x: next.x, y: next.y, z: next.z, radius: Math.min(3.4, next.half), color: this.done === this.goal - 1 ? SUN : AMBER, alpha: 0.85, fill: 0.01, arrow: next.top + 0.7, beam: 30 })
  }

  #lamp(slot: number, i: number, g: number, gate: Gate | undefined, gone: number, running: boolean, eye: Quaternion) {
    const share = gate ? clamp(this.#grown[g] * 1.6 - i * 0.09) : 0
    const size = (running ? backOut(share) : smooth(share)) * (gone >= 0 ? 1 - smooth(clamp(gone)) : 1)
    if (!gate || size <= 0.01) {
      this.#lamps.hide(slot)
      this.#halos.hide(slot)
      return
    }
    const last = g === this.goal - 1
    const next = g === this.done
    const at = lampAt(gate, i, this.#at)
    const t = this.#clock * 1.7 + i * 0.8 + g
    const lift = gone >= 0 ? 2.4 * gone * gone : 0
    const y = at[1] + 0.08 * Math.sin(t) + lift
    const beat = next ? 1 + 0.16 * Math.sin(this.#clock * 6 - Math.abs(i - (LAMPS - 1) / 2) * 0.9) : 0.8
    const color: Tone = gone >= 0 ? MINT : last ? (i % 2 ? SUN : ROSE) : next ? AMBER : VIOLET
    const big = size * (last ? 1.35 : 1)
    this.#axis.set(0, 1, 0)
    this.#spin.setFromAxisAngle(this.#axis, t * 0.3 + Math.max(0, gone) * 7)
    this.#axis.set(Math.cos(gate.yaw), 0, -Math.sin(gate.yaw))
    this.#tilt.setFromAxisAngle(this.#axis, 0.1 * Math.sin(t * 1.3)).multiply(this.#spin)
    this.#lamps.pose(slot, at[0], y, at[2], this.#tilt, big)
    this.#lamps.tint(slot, ...color)
    this.#halos.pose(slot, at[0], y, at[2], eye, big * (next ? 2.7 : 1.9) * beat)
    this.#halos.tint(slot, color[0] * beat, color[1] * beat, color[2] * beat)
  }

  get score() {
    const { lang } = this.kit.world.ui.locale
    const place = this.done >= this.goal ? this.#rank : (this.#race?.place ?? 1)
    const gates = `${Math.floor(this.done)}/${this.goal}`
    return this.#race?.mood === 'line' ? gates : `${PLACES[lang === 'en' ? 'en' : 'pt'][place - 1]} · ${gates}`
  }

  words(verdict: Verdict): Words | null {
    const race = this.#race
    if (!race) return null
    if (verdict === 'won') return FIRST
    return this.done < this.goal && !race.order.length ? null : [RANKS[clamp(this.#rank - 2, 0, 3)], BOASTS[race.leader]]
  }

  peek() {
    const gate = this.#race?.gates[this.done]
    return gate ? [gate] : []
  }

  leave(verdict: Verdict | null) {
    this.#mark?.free()
    this.#mark = null
    if (!verdict) this.#race?.leave()
  }

  fade(dt: number) {
    const race = this.#race
    if (!race) return true
    this.#fade += dt
    this.#draw(dt)
    if (this.#fade > CHEER) race.leave()
    return (this.#fade > 1 && !race.out) || this.#fade > 12
  }

  shut() {
    this.#mark?.free()
    this.#mark = null
    this.#race?.stop()
    this.#race = null
    super.shut()
  }
}
