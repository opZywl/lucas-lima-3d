import * as THREE from 'three/webgpu'
import * as nodes from 'three/tsl'
import { painted, uShadeHigh } from '../core/paint'
import { uTime } from '../core/uniforms'
import { LAMPS, ZONE, lampOf } from './bones'
import { COLOURS, FACTORY, patternOf, roughOf } from './palette'

const { Fn, If, abs, attribute, diffuseColor, dot, float, floor, fract, int, length, max, min, mix, mx_noise_float: noise, normalGeometry, normalLocal, normalWorld, output, positionGeometry, positionLocal, positionView, positionWorld, sin, smoothstep, step, uniform, uniformArray, varying, vec2, vec3, vec4 } = nodes as any

const LIFT = { main: 0.3, trim: 0.4, rest: 1.1, veil: [2.2, 1.7, 0.8], cloth: 0.42, cabin: 0.34 }
const LOGO = { y: 1, z: 1.86, reach: 0.42 }
const INSET = 0.012
const SHY = 0.09
const LUMA = vec3(0.2126, 0.7152, 0.0722)

const linear = (hex: string) => new THREE.Color(hex)
const glare = (hex: string) => {
  const { r, g, b } = linear(hex)
  return r * 0.2126 + g * 0.7152 + b * 0.0722
}
const flat = (hex: string) => {
  const { r, g, b } = linear(hex)
  return vec3(r, g, b)
}

const SPOTS = [
  [0.88, 0.93, -0.28, 0.13], [0.88, 0.86, 0.2, 0.1], [0.83, 1.62, 0.5, 0.09], [0.82, 1.6, 1.24, 0.12],
  [0.24, 1.3, -1.14, 0.13], [0.45, 1.27, -1.46, 0.1], [0, 1.27, -1.5, 0.08], [0.05, 2.04, -0.42, 0.15],
  [0.46, 2, 0.02, 0.14], [0.1, 2.05, 0.5, 0.16], [0.56, 1.97, 0.82, 0.13], [0.02, 2, 1.14, 0.14],
  [0.6, 1.42, 1.52, 0.1], [0.55, 0.84, 1.62, 0.11]
].map((at) => new THREE.Vector4(...(at as [number, number, number, number])))

export class Coat {
  readonly palette: any
  readonly levels = uniformArray(LAMPS.map(() => 0), 'float')
  readonly pattern = uniform(0)
  readonly mud = uniform(0)
  readonly sand = uniform(0)
  readonly snow = uniform(0)
  readonly soot = uniform(0)
  readonly damp = uniform(0)
  readonly whirl = uniform(0)
  readonly fill = uniform(0)
  readonly shine = uniform(new THREE.Vector2())
  readonly open = uniform(0)
  readonly cleared = uniform(0)
  readonly material: THREE.Material
  readonly glass: THREE.Material
  #inks: string[]
  #swatches: THREE.Vector4[]
  #home = uniform(new THREE.Vector3())

  constructor(inks: string[], simple: boolean) {
    this.#inks = inks
    this.#swatches = inks.map((ink) => {
      const { r, g, b } = linear(COLOURS[ink] ?? '#ff00ff')
      return new THREE.Vector4(r, g, b, roughOf(ink))
    })
    this.palette = uniformArray(this.#swatches, 'vec4')
    const nowhere = new THREE.Vector3()
    this.#home.onObjectUpdate(({ object }: any) => object.userData.home ?? nowhere)
    this.material = this.#body(simple)
    this.glass = this.#window(simple)
  }

  paint(main: string, trim: string, pattern?: string) {
    this.#set('main', main)
    this.#set('trim', trim)
    this.#set('emblem', glare(trim) > 0.4 ? COLOURS.soot : COLOURS.emblem)
    this.pattern.value = patternOf(pattern ?? FACTORY.pattern)
  }

  colour(ink: string, out: THREE.Color) {
    const { x, y, z } = this.#swatches[this.#inks.indexOf(ink)]
    return out.setRGB(x, y, z)
  }

  #set(ink: string, hex: string) {
    const { r, g, b } = linear(hex)
    const swatch = this.#swatches[this.#inks.indexOf(ink)]
    swatch.set(r, g, b, swatch.w)
  }

  #ink(name: string) {
    return this.palette.element(int(this.#inks.indexOf(name))).rgb
  }

  #cloud(at: any, simple: boolean) {
    const rough = noise(at.mul(1.75).add(3.1)).mul(0.62)
    return (simple ? rough : rough.add(noise(at.mul(4.4)).mul(0.26))).add(0.5)
  }

  #film(at: any, face: any, reach: any, top: any, cloud: any, base: any, cover: any) {
    const { mud, sand, snow, soot } = this
    const hollow = cloud.oneMinus()
    const lay = (amount: any, share: any, tone: any, most = 1) => {
      const over = amount.mul(share).mul(1.75).sub(hollow).toVar()
      const on = smoothstep(-0.025, 0.055, over).mul(step(0.012, amount)).mul(most).toVar()
      base.assign(mix(base, tone.mul(smoothstep(0, 0.2, over).mul(0.16).add(0.84)), on))
      cover.assign(max(cover, on))
    }
    lay(mud, reach, flat('#80563f'))
    lay(sand, reach.mul(0.62).add(top.mul(0.4)).add(0.08), flat('#f3c471'), 0.92)
    lay(snow, top.mul(0.86).add(reach.mul(0.42)), flat('#f1f6ff'))
    lay(soot, smoothstep(0.9, -1.5, at.z).mul(0.72).add(0.2), flat('#2a2140'), 0.86)
  }

  #marks(base: any, at: any, face: any, role: any, soft: any) {
    const { pattern } = this
    const trim = this.#ink('trim')
    const main = this.#ink('main')
    const edge = (value: any, limit: any) => smoothstep(limit.add(soft), limit.sub(soft), value)
    const is = (index: number) => pattern.greaterThan(index - 0.5).and(pattern.lessThan(index + 0.5))
    const shell = role.greaterThan(0.5).and(role.lessThan(1.5))
    If(pattern.greaterThan(0.5).and(role.greaterThan(0.5)), () => {
      const cover = float(0).toVar()
      const tone = vec3(trim).toVar()
      If(is(1).and(shell), () => {
        cover.assign(smoothstep(soft.negate(), soft, at.y.sub(1.34)))
      })
      If(is(2).and(shell), () => {
        const a = abs(at.x)
        cover.assign(edge(abs(a.sub(0.17)), float(0.085)))
      })
      If(is(3).and(shell), () => {
        const own = vec3(abs(at.x), at.y, at.z)
        const near = float(9).toVar()
        for (const { x, y, z, w } of SPOTS) near.assign(min(near, length(own.sub(vec3(x, y, z))).sub(w)))
        cover.assign(edge(near, float(0)))
      })
      If(is(4).and(role.greaterThan(1.5)), () => {
        const run = mix(at.x, at.z, step(0.7, abs(face.x)))
        const cell = floor(vec2(run, at.y.sub(1.1395)).div(0.0955))
        tone.assign(main)
        cover.assign(step(0.25, fract(cell.x.add(cell.y).mul(0.5))))
      })
      If(is(5).and(shell), () => {
        const blot = noise(at.mul(vec3(1.7, 2, 1.7)).add(11.3)).add(noise(at.mul(4.1)).mul(0.24))
        cover.assign(smoothstep(soft.negate(), soft, blot.sub(0.13)))
      })
      If(is(6).and(shell), () => {
        const steep = step(0.62, abs(face.y))
        const wide = step(0.62, abs(face.x))
        const spot = mix(mix(at.xy, at.zy, wide), at.xz, steep).mul(6.2).toVar()
        const cell = floor(spot).toVar()
        const dice = fract(sin(cell.x.mul(12.9898).add(cell.y.mul(78.233))).mul(43758.5453)).toVar()
        const spin = dice.mul(6.283)
        const own = fract(spot).sub(0.5)
        const c = spin.cos()
        const s = spin.sin()
        const turned = vec2(own.x.mul(c).sub(own.y.mul(s)), own.x.mul(s).add(own.y.mul(c)))
        const thin = soft.mul(6.2)
        cover.assign(smoothstep(thin, thin.negate(), max(abs(turned.x).sub(0.27), abs(turned.y).sub(0.11))).mul(step(0.3, dice)))
        tone.assign(mix(mix(vec3(trim), flat('#ffc83c'), step(0.5, dice)), mix(flat('#2fc4e8'), flat('#8a36ff'), step(0.86, dice)), step(0.68, dice)))
      })
      base.assign(mix(base, tone, cover))
    })
  }

  #body(simple: boolean) {
    const material: any = painted({ shaded: false })
    material.name = 'car coat'
    const mark = attribute('mark', 'vec4').mul(255).add(0.25)
    const zone = floor(mark.w)
    const is = (value: number) => step(abs(zone.sub(value)), 0.5)
    const ink = floor(mark.x)
    const inked = (name: string) => step(abs(ink.sub(this.#inks.indexOf(name))), 0.5)
    const swatch = varying(this.palette.element(int(ink)))
    const traits = varying(vec4(mark.y.div(255), is(ZONE.shell), is(ZONE.wheel), is(ZONE.load)))
    const role = varying(inked('main').add(inked('trim').mul(2)).mul(is(ZONE.shell)))
    const pale = inked('main').mul(is(ZONE.shell).add(is(ZONE.wheel)))
    const lively = is(ZONE.cloth).mul(LIFT.cloth).add(is(ZONE.inside).mul(LIFT.cabin).mul(this.open.oneMinus()))
    const bright = varying(vec3(pale.mul(LIFT.main).add(inked('trim').mul(LIFT.trim)).add(LIFT.rest), lively, pale))
    const at = varying(positionGeometry.add(this.#home))
    const face = varying(normalGeometry)
    const lamp = floor(mark.z)
    const blink = sin(uTime.mul(1.7).add(floor(positionGeometry.y.mul(7)).mul(2.4)).add(floor(positionGeometry.x.mul(6)).mul(1.7))).mul(0.5).add(0.5)
    const flutter = mix(float(1), blink.mul(0.34).add(0.74), step(abs(lamp.sub(lampOf('twinkle'))), 0.5))
    const glow = varying(this.palette.element(int(ink)).rgb.mul(this.levels.element(int(lamp))).mul(flutter))

    const coated = Fn(() => {
      const base = swatch.rgb.toVar()
      const cover = float(0).toVar()
      const soft = positionView.z.abs().mul(0.0011).add(0.0025).toVar()
      this.#marks(base, at, face, role, soft)
      const reach = at.yz.length()
      If(traits.z.greaterThan(0.5).and(this.whirl.greaterThan(0.01)), () => {
        const worn = mix(this.#ink('rubber'), this.#ink('tread'), smoothstep(0.4, 0.44, reach))
        base.assign(mix(base, worn, this.whirl.mul(smoothstep(0.31, 0.34, reach))))
      })
      If(this.mud.add(this.sand).add(this.snow).add(this.soot).greaterThan(0.015).and(traits.y.add(traits.z).add(traits.w).greaterThan(0.5)), () => {
        const far = length(vec2(at.y.sub(0.54), abs(at.z).sub(1.3)))
        const near = smoothstep(1.2, 0.58, far)
        const low = smoothstep(1.45, 0.5, at.y)
        const tail = smoothstep(1.3, 1.8, at.z).mul(smoothstep(1.8, 0.7, at.y))
        const shell = near.mul(0.72).add(low.mul(0.42)).add(tail.mul(0.36))
        const wheel = smoothstep(0.3, 0.5, reach).mul(0.6).add(0.4)
        const logo = smoothstep(LOGO.reach, LOGO.reach - 0.03, length(at.xy.sub(vec2(0, LOGO.y)))).mul(step(LOGO.z, at.z))
        const share = shell.mul(traits.y).add(wheel.mul(traits.z)).add(traits.w.mul(0.1)).mul(logo.mul(0.92).oneMinus()).toVar()
        const top = smoothstep(0.4, 0.8, face.y).mul(traits.z.oneMinus())
        const cloud = this.#cloud(at.add(vec3(0, 0, traits.z.mul(3))), simple).toVar()
        this.#film(at, face, share, top, cloud, base, cover)
      })
      base.mulAssign(this.damp.mul(cover.oneMinus()).mul(traits.y.add(traits.z)).mul(-0.12).add(1))
      return vec4(base, cover)
    })()
    const coat = coated.toVar()
    material.colorNode = coat.rgb
    material.roughnessNode = mix(mix(swatch.a, float(0.32), this.damp.mul(0.6).mul(traits.y)), float(0.92), coat.a)
    material.aoNode = mix(traits.x, float(1), coat.a.mul(0.35)).mul(bright.x)
    material.emissiveNode = glow.add(coat.rgb.mul(this.fill.mul(traits.x).mul(traits.y.add(traits.z)).add(bright.y)))
    const [r, g, b] = LIFT.veil
    material.outputNode = Fn(() => {
      const seen = output.toVar()
      const tone = diffuseColor.rgb
      const share = smoothstep(0.95, 0.1, dot(seen.rgb, LUMA).div(dot(tone, LUMA).max(0.05)))
      const veil = vec3(r, g, b).mul(dot(uShadeHigh, LUMA)).mul(bright.z).mul(traits.x).mul(coat.a.oneMinus())
      return vec4(seen.rgb.add(tone.mul(veil).mul(share)), seen.a)
    })()
    material.castShadowPositionNode = positionLocal.sub(normalLocal.mul(INSET))
    material.receivedShadowPositionNode = positionWorld.add(normalWorld.mul(SHY))
    return material as THREE.Material
  }

  #window(simple: boolean) {
    const material: any = painted({ rough: 0.9 })
    material.name = 'car glass'
    material.transparent = true
    material.depthWrite = false
    const at = varying(positionGeometry.add(this.#home))
    const face = varying(normalGeometry)
    const view = Fn(() => {
      const front = step(0.55, abs(face.z)).toVar()
      const run = mix(at.z.mul(-1).add(this.shine.y), at.x.add(this.shine.x), front).add(at.y.sub(1.6).mul(0.95)).toVar()
      const soft = positionView.z.abs().mul(0.0011).add(0.004)
      const strip = (from: number, to: number) => smoothstep(float(from).sub(soft), float(from).add(soft), run).mul(smoothstep(float(to).add(soft), float(to).sub(soft), run))
      const band = max(max(strip(-0.02, 0.17), strip(0.22, 0.27)), max(strip(-0.72, -0.6), strip(0.72, 0.84))).toVar()
      const base = mix(this.#ink('glass'), this.#ink('shine'), band.mul(0.72)).toVar()
      const alpha = mix(band.mul(0.32).add(0.44), band.mul(0.1).add(0.03), this.open).toVar()
      If(this.mud.add(this.sand).add(this.snow).greaterThan(0.03), () => {
        const cloud = this.#cloud(at.mul(1.3).add(5), simple).toVar()
        const cover = float(0).toVar()
        const film = vec3(base).toVar()
        const ends = smoothstep(0.35, 0.75, abs(at.x)).mul(front).mul(0.3).add(smoothstep(1.62, 1.4, at.y).mul(0.5)).add(smoothstep(1.76, 1.86, at.y).mul(0.3))
        this.#film(at, face, ends.mul(0.6), ends.mul(0.9).add(0.12), cloud, film, cover)
        const swept = float(0).toVar()
        for (const x of [-0.13, 0.45]) {
          const arm = at.xy.sub(vec2(x, 1.415)).toVar()
          const reach = arm.length()
          swept.assign(max(swept, smoothstep(0.445, 0.425, reach).mul(smoothstep(-0.05, 0.01, arm.y)).mul(smoothstep(0.1, 0.05, arm.x))))
        }
        cover.mulAssign(swept.mul(step(at.z, 0)).mul(this.cleared).oneMinus())
        base.assign(mix(base, film, cover))
        alpha.assign(mix(alpha, float(0.94), cover))
      })
      return vec4(base, alpha)
    })()
    const seen = view.toVar()
    material.colorNode = seen.rgb
    material.opacityNode = seen.a
    return material as THREE.Material
  }

  dispose() {
    this.material.dispose()
    this.glass.dispose()
  }
}
