import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraViewMatrix, cos, cross, faceDirection, float, length, mix, normalize, positionLocal, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { LeafMaterial, duskShare, glowColor } from '../vegetation/light'
import { moving, now, past, staged, uBreeze, uCalm, uFlap, uFlapBefore, type Air } from './air'
import { draft, shoved } from './shove'

const ROOM = 260

export type FlagStyle = 'banner' | 'pennant' | 'flag'
const STYLES: Record<FlagStyle, number> = { banner: 0, pennant: 1, flag: 2 }

export interface FlagSpec {
  at: THREE.Vector3
  yaw: number
  width: number
  height: number
  color: THREE.Color
  style: FlagStyle
  emblem: boolean
  phase: number
}

function weave(columns: number, rows: number) {
  const positions: number[] = []
  const uvs: number[] = []
  const normals: number[] = []
  const index: number[] = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      positions.push(i / columns, j / rows, 0)
      uvs.push(i / columns, j / rows)
      normals.push(0, 0, 1)
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i
        const b = a + columns + 1
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setIndex(index)
  geometry.instanceCount = 0
  return geometry
}

export class Flags {
  readonly mesh: THREE.Mesh
  #places = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #forms = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #tones = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4)
  #count = 0

  constructor(air: Air, emblem: THREE.Texture) {
    const { tier, mobile } = air.ctx.quality
    const geometry = tier === 'low' || mobile ? weave(8, 5) : weave(16, 10)
    geometry.setAttribute('place', this.#places)
    geometry.setAttribute('form', this.#forms)
    geometry.setAttribute('tone', this.#tones)
    const place = (attribute as any)('place', 'vec4')
    const form = (attribute as any)('form', 'vec4')
    const tone = (attribute as any)('tone', 'vec4')
    const lean = varyingProperty('vec3', 'flagNormal') as any
    const across = varyingProperty('vec3', 'flagAcross') as any
    const paint = varyingProperty('vec4', 'flagPaint') as any
    const cut = varyingProperty('vec4', 'flagCut') as any

    const cloth = (Fn as any)(([u, v, time, flap, push3]: [any, any, any, any, any]) => {
      const banner = step(form.z, 0.5).toVar()
      const pennant = step(0.5, form.z).mul(step(form.z, 1.5)).toVar()
      const phase = form.w.mul(61).toVar()
      const gust = sin(time.mul(0.83).add(phase)).mul(0.16).add(sin(time.mul(1.9).add(phase.mul(2.3))).mul(0.1)).add(0.95).toVar()
      const wind = (uBreeze as any).mul(gust).add(push3).toVar()
      const force = wind.length().max(0.02).toVar()

      const heading = vec3(cos(place.w), 0, sin(place.w).negate())
      const towards = wind.div(force)
      const swing = sin(time.mul(0.61).add(phase.mul(1.7))).mul(0.22)
      const blown = normalize(towards.add(heading.mul(0.12)).add(vec3(towards.z.negate(), 0, towards.x).mul(swing))).toVar()
      const stiff = smoothstep(0.1, 1.15, force).toVar()
      const beat = flap.mul(sin(phase.mul(3.1)).mul(0.14).add(1)).add(length(push3).mul(1.4)).toVar()
      const run = u.mul(form.x).toVar()
      const taper = mix(float(1), float(0.93).mul(u).oneMinus(), pennant)
      const row = v.sub(0.5).mul(taper).add(0.5).toVar()
      const droop = mix(float(1.18), float(0.16), stiff).mul(u.mul(-0.22).add(1)).toVar()
      const side = vec3(blown.z.negate(), 0, blown.x)
      const wavelength = form.x.mul(0.42).add(0.5)
      const angle = run.div(wavelength).mul(6.283).sub(beat.mul(1.7)).add(row.mul(1.1)).add(phase)
      const grow = u.max(0).pow(0.8).mul(mix(float(0.55), float(1), stiff))
      const ripple = sin(angle).mul(0.62).add(sin(angle.mul(1.73).add(1.9).add(row.mul(2.3))).mul(0.3)).add(sin(angle.mul(3.1).sub(row.mul(3.1))).mul(0.09))
      const sway = ripple.mul(grow).mul(form.x.mul(0.075).add(0.055)).mul(mix(float(0.75), float(1), uCalm))
      const slack = cos(angle).mul(0.05).mul(grow).mul(form.x)
      const flown = blown.mul(cos(droop).mul(run).add(slack)).add(vec3(0, 1, 0).mul(sin(droop).mul(run).negate())).add(side.mul(sway)).add(vec3(0, 1, 0).mul(row.mul(form.y).negate())).add(blown.mul(sin(droop).mul(row).mul(form.y).mul(-0.2)))

      const front = vec3(sin(place.w), 0, cos(place.w)).toVar()
      const push = front.dot(wind).toVar()
      const hang = sin(time.mul(0.92).add(phase)).mul(0.05).add(sin(time.mul(1.7).add(phase.mul(1.3))).mul(0.025)).add(push.mul(0.15)).toVar()
      const fold = sin(u.mul(9.4).add(phase)).mul(0.5).add(sin(u.mul(16.3).add(phase.mul(2.1))).mul(0.22))
      const crawl = sin(v.mul(form.y).mul(2.9).sub(beat.mul(1.05)).add(u.mul(2.4)).add(phase)).mul(0.5).add(sin(v.mul(form.y).mul(5.3).sub(beat.mul(1.6)).sub(u.mul(3.2))).mul(0.22))
      const bulge = fold.mul(0.045).mul(form.x).mul(v.mul(0.8).add(0.2)).add(crawl.mul(v).mul(form.y.mul(0.03).add(0.02)).mul(force.mul(0.55).add(0.35)))
      const deep = v.mul(form.y)
      const hung = heading.mul(u.sub(0.5).mul(form.x).mul(v.mul(-0.05).add(1))).add(vec3(0, 1, 0).mul(deep.mul(cos(hang)).negate())).add(front.mul(deep.mul(sin(hang)).add(bulge)))
      return place.xyz.add(mix(flown, hung, banner))
    })

    const material: any = new LeafMaterial({ side: THREE.DoubleSide, roughness: 0.86, metalness: 0 })
    const pushed = (time: any) => draft(place.xyz).mul(3.4).add(shoved(place.xyz, time).mul(5.5))
    const u = () => positionLocal.x
    const v = () => positionLocal.y
    material.positionNode = moving(
      () => {
        const blow = pushed(now).toVar()
        const at = cloth(u(), v(), now, uFlap, blow).toVar()
        const step1 = float(0.035)
        const du = cloth(u().add(step1), v(), now, uFlap, blow).sub(at)
        const dv = cloth(u(), v().add(step1), now, uFlap, blow).sub(at)
        const tangent = normalize(du).toVar()
        across.assign(tangent)
        lean.assign(normalize(cross(dv, du)))
        paint.assign(tone)
        cut.assign(vec4(form.z, form.x, form.y, form.w))
        return at
      },
      () => cloth(u(), v(), past, uFlapBefore, pushed(past))
    )
    const flat = uv() as any
    const surface = (Fn as any)(() => {
      const banner = step(cut.x, 0.5)
      const pennant = step(0.5, cut.x).mul(step(cut.x, 1.5))
      const rag = (texture as any)(air.maps.noise, flat.mul(vec2(1.9, 1.3)).add(cut.w.mul(7.7))).r.sub(0.5).toVar()
      const tail = flat.y.sub(0.86).sub(flat.x.sub(0.5).abs().mul(-0.36)).toVar()
      const kept = mix(smoothstep(0.985, 0.965, flat.x.add(rag.mul(0.05))), step(tail.add(rag.mul(0.03)).sub(0.14), 0), banner)
      const edge = mix(flat.y.sub(0.5).abs().mul(2), mix(flat.x.sub(0.5).abs().mul(2), float(0), pennant), banner)
      const hem = smoothstep(0.86, 0.89, edge).mul(smoothstep(0.985, 0.95, edge).mul(0.4).add(0.6))
      const band = mix(smoothstep(0.06, 0.055, flat.x), smoothstep(0.07, 0.065, flat.y), banner)
      const stripe = mix(smoothstep(0.74, 0.75, flat.x).mul(smoothstep(0.82, 0.81, flat.x)), smoothstep(0.7, 0.705, flat.y).mul(smoothstep(0.75, 0.745, flat.y)), banner).mul(pennant.oneMinus())
      return vec4(kept, hem, band, stripe)
    })().toVar()
    const sign = (Fn as any)(() => {
      const banner = step(cut.x, 0.5)
      const middle = mix(vec2(0.42, 0.5), vec2(0.5, 0.38), banner)
      const reach = cut.y.min(cut.z.mul(0.82)).mul(0.62)
      const at = flat.sub(middle).mul(cut.yz).div(reach).add(0.5).toVar()
      const inside = step(0, at.x).mul(step(at.x, 1)).mul(step(0, at.y)).mul(step(at.y, 1))
      return (texture as any)(emblem, at).r.mul(inside).mul(paint.w)
    })()
    const dyed = (Fn as any)(() => {
      const lum = paint.r.mul(0.3).add(paint.g.mul(0.6)).add(paint.b.mul(0.1))
      const ink = mix(vec3(1, 0.93, 0.84), vec3(0.05, 0.035, 0.12), smoothstep(0.42, 0.5, lum))
      const base = mix(paint.rgb, paint.rgb.mul(0.45), surface.y).toVar()
      base.assign(mix(base, ink, surface.w.mul(0.85)))
      base.assign(mix(base, paint.rgb.mul(0.32), surface.z))
      base.assign(mix(base, ink, sign.mul(0.94)))
      return base.mul(mix(vec3(0.82, 0.76, 0.92), vec3(1.06), smoothstep(1.1, 0.3, flat.y)))
    })().toVar()
    material.colorNode = vec4(dyed, surface.x)
    material.alphaTest = 0.5
    material.normalNode = (Fn as any)(() => {
      glowColor.assign(dyed.mul(dyed.add(0.25)).mul(1.15).mul(surface.y.mul(-0.6).add(1)))
      duskShare.assign(0)
      const face = normalize(lean).toVar()
      return normalize((cameraViewMatrix as any).mul(vec4(face, 0)).xyz).mul(faceDirection)
    })()
    this.mesh = staged(geometry, material, 'flags', 0)
    this.mesh.castShadow = tier === 'high' || tier === 'ultra'
    this.mesh.receiveShadow = true
  }

  add(spec: FlagSpec) {
    if (this.#count >= ROOM) return
    const slot = this.#count++
    this.#places.setXYZW(slot, spec.at.x, spec.at.y, spec.at.z, spec.yaw)
    this.#forms.setXYZW(slot, spec.width, spec.height, STYLES[spec.style] ?? 2, spec.phase)
    this.#tones.setXYZW(slot, spec.color.r, spec.color.g, spec.color.b, spec.emblem ? 1 : 0)
    this.#places.needsUpdate = this.#forms.needsUpdate = this.#tones.needsUpdate = true
    ;(this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.#count
  }

  update() {
    this.mesh.visible = this.#count > 0
  }
}

