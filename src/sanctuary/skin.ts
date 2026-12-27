import * as THREE from 'three/webgpu'
import * as tsl from 'three/tsl'
import { painted } from '../core/paint.ts'
import { shared, sharedArray, uCar, uCarVelocity, uTime } from '../core/uniforms.ts'
import { SPAN } from './plan.ts'
import { ROWS, LINKS } from './spine.ts'

const { Fn, If, abs, atan, attribute, cameraPosition, cos, cross, float, floor, fract, fwidth, int, length, log2, max, min, mix, normalLocal, normalize, positionWorld, sin, smoothstep, step, texture, varying, varyingProperty, vec2, vec3, vec4 } = tsl as any

const BONES = LINKS + 1 + ROWS

export const createDials = () => ({
  bones: sharedArray(Array.from({ length: BONES * 3 }, () => new THREE.Vector4())) as any,
  blades: sharedArray(Array.from({ length: 40 }, () => new THREE.Vector4())) as any,
  breath: shared(0) as any,
  swell: shared(0) as any,
  pulse: shared(1) as any,
  voice: shared(0) as any,
  amber: shared(1) as any,
  call: shared(0) as any,
  shiver: shared(0) as any,
  lamps: shared(1) as any,
  geysers: shared(new THREE.Vector3()) as any,
  rings: sharedArray([new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)]) as any,
  mist: shared(new THREE.Color(0.35, 0.42, 0.52)) as any,
  fog: shared(1) as any,
  inside: shared(0) as any,
  nose: shared(new THREE.Vector4()) as any,
  drip: shared(0) as any,
  wake: shared(0) as any,
  surge: shared(0) as any,
  storm: shared(1) as any,
  still: shared(1) as any
})

export type Dials = ReturnType<typeof createDials>

const VIOLET = vec3(0.34, 0.1, 1)

const zigzag = (v: any) => abs(fract(v).sub(0.5)).mul(4).sub(1)

export function giantSkin(dials: Dials, map: THREE.Texture) {
  const { bones, blades } = dials
  const wave: any = varyingProperty('vec3', 'v_wave')
  const seat: any = varyingProperty('vec3', 'v_seat')
  const place = (shadow: boolean) =>
    Fn(() => {
      const at: any = attribute('position', 'vec4')
      const dressed: any = attribute('normal', 'vec4')
      const p = at.xyz.mul(SPAN).toVar()
      const n = dressed.xyz.toVar()
      const id = at.w.mul(32767 / 256).toVar()
      if (!shadow) {
        seat.assign(p)
        wave.assign(vec3(-1, 1, id.lessThan(0.5).select(fract(atan(p.z, p.x).div(6.28318)), id.min(9).mul(0.012).add(0.86))))
      }
      If(id.greaterThan(60), () => {
        const root = blades.element(int(id.sub(63.5))).toVar()
        const axis = normalize(vec3(root.z.negate(), 0, root.x)).toVar()
        const rel = p.sub(root.xyz).toVar()
        const high = length(rel).toVar()
        const k = id.sub(64).toVar()
        if (!shadow) wave.assign(vec3(high, smoothstep(-0.35, 1, sin(dials.breath.mul(6.28318).sub(k.mul(0.0615)).sub(high.mul(0.04)))).mul(0.85).add(0.15), k))
        const a = root.w.add(sin(uTime.mul(23).add(id.mul(1.7)).add(high.mul(0.22))).mul(dials.shiver).mul(0.011)).toVar()
        const [c, s] = [cos(a), sin(a)]
        const turned = (v: any) => v.mul(c).add(cross(axis, v).mul(s)).add(axis.mul(axis.dot(v)).mul(c.oneMinus()))
        p.assign(root.xyz.add(turned(rel)))
        n.assign(turned(n))
      }).Else(() => {
        const first = floor(id.add(0.002)).toVar()
        const share = id.sub(first).max(0).toVar()
        const k = int(first).mul(3).toVar()
        const rows = [0, 1, 2].map((r) => bones.element(k.add(r)).toVar()) as any[]
        If(share.greaterThan(0.004), () => {
          rows.forEach((row, r) => row.assign(mix(row, bones.element(k.add(3 + r)), share)))
        })
        const from = vec4(p, 1).toVar()
        const loose = dressed.w.negate().max(0).toVar()
        p.assign(vec3(rows[0].dot(from), rows[1].dot(from), rows[2].dot(from)))
        n.assign(vec3(rows[0].xyz.dot(n), rows[1].xyz.dot(n), rows[2].xyz.dot(n)))
        p.addAssign(n.mul(dressed.w.max(0).mul(dials.swell)))
        const sway = uTime.mul(1.1).add(p.x.mul(0.5)).add(p.z.mul(0.4))
        p.addAssign(vec3(sin(sway), 0, cos(sway.mul(0.83))).mul(loose.mul(loose).mul(0.35)))
      })
      if (!shadow) normalLocal.assign(normalize(n))
      return p
    })() as any
  const material = painted({ rough: 0.86 })
  material.positionNode = place(false)
  ;(material as any).castShadowPositionNode = place(true)
  const dye: any = attribute('color', 'vec4')
  const glow: any = attribute('glow', 'vec4')
  material.colorNode = Fn(() => {
    const p = seat
    const tone = dye.rgb.mul(dye.rgb).toVar()
    const grain = sin(p.y.mul(1.7).add(sin(p.x.mul(0.61).add(p.z.mul(0.43))).mul(1.6))).mul(sin(p.x.mul(0.93).sub(p.z.mul(1.13)).add(p.y.mul(0.37))))
    tone.mulAssign(smoothstep(-0.25, 0.35, grain).mul(0.16).add(0.88))
    tone.mulAssign(mix(vec3(1), vec3(0.42, 0.33, 0.66), smoothstep(90, 230, length((cameraPosition as any).sub(positionWorld)))))
    return vec4(tone, 1)
  })() as any
  material.aoNode = dye.a
  material.emissiveNode = Fn(() => {
    const blade = step(0, wave.x).toVar()
    const high = wave.x.max(0).toVar()
    const across = glow.x.sub(0.1).div(0.9).toVar()
    const seed = wave.z.mul(blade).toVar()
    const away = length((cameraPosition as any).sub(positionWorld)).toVar()
    const blur = log2(away.mul(0.004)).max(0).toVar()
    const uv = mix(vec2(seat.z.mul(0.052).add(seat.x.mul(0.05)), seat.y.mul(0.085).add(seat.z.mul(0.013))), vec2(across.mul(0.46).add(seed.mul(0.37)), high.mul(0.027).add(seed.mul(0.61))), blade).toVar()
    const net = (texture as any)(map, uv).level(blur).toVar()
    const patch = (texture as any)(map, uv.mul(0.31).add(vec2(0.17, 0.43))).level(blur).toVar()
    const lines = smoothstep(0.6, 0.94, net.x).toVar()
    const off = across.sub(0.44).sub(zigzag(high.mul(0.041).add(seed.mul(0.37))).mul(0.17)).sub(zigzag(high.mul(0.113).add(seed.mul(0.71))).mul(0.07)).sub(zigzag(high.mul(0.29).add(seed.mul(0.13))).mul(0.025)).toVar()
    const wide = mix(float(0.042), float(0.013), smoothstep(4, 60, high)).toVar()
    const thin = fwidth(across).mul(1.3).max(wide).toVar()
    const rift = smoothstep(thin, thin.mul(0.25), abs(off)).mul(wide.div(thin).min(1).pow(0.55)).mul(smoothstep(96, 24, high)).toVar()
    const twigs = lines.mul(smoothstep(0.3, 0.72, patch.y)).mul(smoothstep(46, 3, high)).mul(0.5)
    const run = mix(wave.z, wave.z.div(40).mul(0.86).add(0.2), blade).toVar()
    const front = dials.surge.sub(run).toVar()
    const lit = smoothstep(0, 0.07, front).mul(front.mul(5).pow(2).negate().exp().mul(0.6).add(0.4)).toVar()
    const cracked = rift.add(twigs).mul(smoothstep(0.03, 0.09, glow.x)).mul(wave.y).mul(dials.pulse.add(lit.mul(dials.wake).mul(1.5)))
    const seams = glow.x.mul(mix(lines, float(1), step(0.7, glow.x).mul(step(wave.z, 0.95)))).mul(lit).mul(dials.wake).mul(1.5)
    const vein = mix(seams, cracked, blade).toVar()
    return mix(VIOLET, vec3(0.62, 0.3, 1), vein.mul(0.4).min(1)).mul(vein.mul(1.35))
      .add(VIOLET.mul(blade).mul(smoothstep(12, 0, high)).mul(dials.pulse).mul(0.05))
      .add(mix(vec3(0.26, 0.04, 0.72), vec3(0.98, 0.5, 1), glow.y).mul(glow.y.mul(dials.voice).mul(2.1)))
      .add(vec3(1, 0.42, 0.05).mul(glow.z.mul(dials.amber).mul(0.85)))
      .add(vec3(0.75, 1, 0.86).mul(glow.w.mul(dials.call)))
  })() as any
  return material
}

const BANDS: [number, string][] = [
  [0, '#7c4a5c'], [1.6, '#c06a5c'], [2.6, '#f0c39a'], [3.1, '#e58a6c'], [4.6, '#fae6c6'], [5.6, '#d9964f'], [6.3, '#f6d5ac'], [8.2, '#e77f66'], [8.8, '#fbeed6'], [10.6, '#efb184'], [11.4, '#c9804a'], [12, '#f9dfbd'], [14.2, '#ea9478'], [15.6, '#fbeed8'], [16.2, '#dca058'],
  [18, '#f3c6a0'], [18.6, '#e27a66'], [20.4, '#fae4c8'], [22.8, '#eaa27e'], [23.4, '#cf8a4c'], [25, '#f8dcc0'], [27.4, '#e98c78'], [28.2, '#fcf0dc'], [30.6, '#e0a468'], [31.4, '#f5cdb0'], [33.8, '#e9907c'], [34.6, '#fbe8d2'], [37.2, '#d8b48c'], [39, '#f4e4d2'],
  [40, '#d9806c'], [40.5, '#fbe3c8'], [41.3, '#eda588'], [41.6, '#fdeedb'], [42.5, '#e08d86'], [42.8, '#f9ddd0'], [43.7, '#d99aa8'], [44, '#f6e2e4'], [44.9, '#b79ac0'], [45.2, '#e6e0ee'], [46, '#86bfc0'], [46.35, '#d8f0e6'], [47.2, '#6fb3b0'], [47.5, '#e2f6ea']
]
const TALL = 48

function stripes() {
  const wide = 512
  const data = new Uint8Array(wide * 4)
  const tone = new THREE.Color()
  let k = 0
  for (let i = 0; i < wide; i++) {
    const y = (i / wide) * TALL
    while (k < BANDS.length - 1 && BANDS[k + 1][0] <= y) k++
    tone.set(BANDS[k][1])
    data.set([Math.sqrt(tone.r) * 255, Math.sqrt(tone.g) * 255, Math.sqrt(tone.b) * 255, 255], i * 4)
  }
  const map = new THREE.DataTexture(data, wide, 1)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function hallSkin(dials: Dials) {
  const map = stripes()
  const place = (shadow: boolean) =>
    Fn(() => {
      const at: any = attribute('position', 'vec4')
      const dressed: any = attribute('normal', 'vec4')
      const p = at.xyz.mul(SPAN).toVar()
      const loose = abs(dressed.w).mul(step(at.w, 0.0001)).toVar()
      const wave = uTime.mul(0.9).add(p.x.mul(0.31)).add(p.z.mul(0.27))
      p.addAssign(vec3(sin(wave), sin(wave.mul(1.31)).mul(0.4), cos(wave.mul(0.87))).mul(loose.mul(loose).mul(0.2)))
      if (!shadow) normalLocal.assign(normalize(dressed.xyz))
      return p
    })() as any
  const material = painted({ rough: 0.88 })
  material.side = THREE.DoubleSide
  material.positionNode = place(false)
  ;(material as any).castShadowPositionNode = place(true)
  const dye: any = attribute('color', 'vec4')
  const light: any = attribute('glow', 'vec4')
  const layer: any = varying((attribute('position', 'vec4') as any).w.mul(32767 / 256))
  const moss: any = varying((attribute('normal', 'vec4') as any).w)
  material.colorNode = Fn(() => {
    const p: any = positionWorld
    const tone = dye.rgb.mul(dye.rgb).toVar()
    const wall = step(0.3, layer).toVar()
    const grain = sin(p.y.mul(2.3).add(sin(p.x.mul(0.71).add(p.z.mul(0.53))).mul(1.4))).mul(sin(p.x.mul(1.13).sub(p.z.mul(0.93)))).toVar()
    const band: any = (texture as any)(map, vec2(layer.sub(6.6).add(grain.mul(0.12)).div(TALL), 0.5)).level(0).rgb
    tone.assign(mix(tone, band.mul(band), wall))
    tone.mulAssign(smoothstep(-0.3, 0.4, grain).mul(0.1).add(0.93))
    const soft = smoothstep(0.35, 0.6, moss.add(grain.mul(0.16))).mul(wall)
    tone.assign(mix(tone, mix(vec3(0.05, 0.24, 0.1), vec3(0.3, 0.52, 0.14), smoothstep(-0.4, 0.6, grain)), soft.mul(0.85)))
    return vec4(tone, 1)
  })() as any
  material.aoNode = dye.a
  material.emissiveNode = Fn(() => light.rgb.mul(light.rgb).mul(2).mul(dials.lamps))() as any
  ;(material as any).receivedShadowNode = Fn(([shade]: any) => shade.mul(light.a.mul(0.85).add(0.15)))
  return { material, map }
}

export function basketSkin(dials: Dials) {
  const material = painted({ rough: 0.8 })
  const dye: any = attribute('color', 'vec4')
  const light: any = attribute('glow', 'vec4')
  material.colorNode = vec4(dye.rgb.mul(dye.rgb), 1) as any
  material.aoNode = dye.a
  material.emissiveNode = light.rgb.mul(light.rgb).mul(2.4).mul(dials.lamps) as any
  return material
}

export function caustics(random: () => number) {
  const wide = 128
  const spots = Array.from({ length: 26 }, () => [random() * wide, random() * wide])
  const data = new Uint8Array(wide * wide * 4)
  for (let y = 0; y < wide; y++)
    for (let x = 0; x < wide; x++) {
      let [a, b, c] = [1e9, 1e9, 1e9]
      for (const [sx, sy] of spots) {
        const dx = Math.min(Math.abs(x - sx), wide - Math.abs(x - sx))
        const dy = Math.min(Math.abs(y - sy), wide - Math.abs(y - sy))
        const d = dx * dx + dy * dy
        if (d < a) [a, b, c] = [d, a, b]
        else if (d < b) [b, c] = [d, b]
        else if (d < c) c = d
      }
      const edge = Math.sqrt(b) - Math.sqrt(a)
      const at = (y * wide + x) * 4
      data[at] = 255 * Math.max(0, 1 - edge / 5)
      data[at + 1] = 255 * Math.min(1, Math.sqrt(a) / 22)
      data[at + 2] = 255 * Math.max(0, 1 - (Math.sqrt(c) - Math.sqrt(a)) / 9)
      data[at + 3] = 255
    }
  const map = new THREE.DataTexture(data, wide, wide)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

const ridge = (band: any) => smoothstep(-1, 0.35, band).mul(smoothstep(1, 0.42, band))

export function waterSkin(dials: Dials, map: THREE.Texture) {
  const kind: any = varying(floor((attribute('position', 'vec4') as any).w.mul(32767 / 256).add(0.5)))
  const flow: any = varying((attribute('flow', 'vec4') as any).mul(vec4(8, 8, 32, 1)))
  const swell: any = varyingProperty('float', 'v_swell')
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: true })
  material.forceSinglePass = true
  material.positionNode = Fn(() => {
    const at: any = attribute('position', 'vec4')
    const p = at.xyz.mul(SPAN).toVar()
    const what = floor(at.w.mul(32767 / 256).add(0.5)).toVar()
    const run: any = (attribute('flow', 'vec4') as any).mul(vec4(8, 8, 32, 1))
    swell.assign(1)
    If(what.greaterThan(5.5), () => {
      const ring = dials.rings.element(int(what.sub(5.5))).toVar()
      const band = run.z.toVar()
      const crest = ridge(band).toVar()
      const a = run.y.mul(Math.PI / 6).toVar()
      const uneven = sin(a.mul(5).add(uTime.mul(0.7))).mul(0.15).add(sin(a.mul(11).sub(uTime)).mul(0.09)).add(sin(a.mul(23).add(2)).mul(0.08)).add(sin(a.mul(41).add(uTime.mul(1.3))).mul(0.07)).add(0.92)
      const tall = ring.y.mul(uneven).toVar()
      const reach = ring.x.add(band.mul(ring.z)).add(crest.pow(4).mul(tall).mul(0.95))
      const way = normalize(at.xz).toVar()
      p.assign(vec3(way.x.mul(reach), crest.mul(tall).sub(abs(band).mul(1.7)).add(0.1), way.y.mul(reach)))
      swell.assign(ring.w)
    }).ElseIf(what.greaterThan(2.5), () => {
      const tall: any = what.lessThan(3.5).select(dials.geysers.x, what.lessThan(4.5).select(dials.geysers.y, dials.geysers.z))
      p.y.assign(p.y.mul(tall).sub(0.3))
      swell.assign(smoothstep(0.02, 0.5, tall))
    }).ElseIf(what.lessThan(1.5), () => {
      p.y.addAssign(sin(uTime.mul(1.3).add(p.x.mul(0.5)).add(p.z.mul(0.35))).mul(0.035).mul(smoothstep(0, 2, run.x)))
    })
    return p
  })() as any
  material.colorNode = Fn(() => {
    const p: any = positionWorld
    const blur = log2(length((cameraPosition as any).sub(p)).mul(0.045)).max(0).toVar()
    const look = (uv: any) => (texture as any)(map, uv).level(blur)
    const t = uTime.mul(dials.still)
    const out = vec4(0).toVar()
    If(kind.lessThan(1.5), () => {
      const drift = vec2(sin(p.z.mul(0.21).add(t.mul(0.4))), cos(p.x.mul(0.19).add(t.mul(0.33)))).mul(0.05)
      const one = look(p.xz.mul(0.118).add(drift).add(vec2(t.mul(0.012), 0))).toVar()
      const two = look(p.xz.mul(0.171).sub(drift).add(vec2(0, t.mul(-0.015)))).toVar()
      const lace = one.x.mul(two.x).mul(1.6).add(one.x.mul(0.16)).toVar()
      const pool = step(0.5, kind).toVar()
      const depth = smoothstep(0, 5.5, flow.x).mul(pool.mul(0.72).oneMinus()).toVar()
      const base = mix(vec3(0.36, 0.86, 0.72), vec3(0.015, 0.36, 0.42), depth).toVar()
      base.addAssign(vec3(0.3, 0.78, 0.6).mul(smoothstep(0.12, 0.8, lace)).mul(0.3))
      const view: any = normalize((cameraPosition as any).sub(p))
      const graze = view.y.max(0).oneMinus().pow(4)
      base.assign(mix(base, vec3(0.86, 0.66, 0.55), graze.mul(0.42)))
      const e = flow.x.add(two.y.mul(0.5)).sub(0.2).toVar()
      const line = smoothstep(0.34, 0.2, e)
      const second = smoothstep(0.09, 0.0, abs(e.sub(fract(t.mul(0.16)).mul(1.5).add(0.3)))).mul(fract(t.mul(0.16)).oneMinus())
      const off = p.xz.sub(uCar.xz).toVar()
      const pace = length(uCarVelocity.xz).toVar()
      const ahead = uCarVelocity.xz.div(pace.max(0.5)).toVar()
      const back = off.dot(ahead).negate().toVar()
      const across = abs(off.x.mul(ahead.y).sub(off.y.mul(ahead.x))).toVar()
      const arm = abs(across.sub(back.mul(0.34).add(0.85))).add(one.y.sub(0.5).mul(0.22))
      const vee = smoothstep(back.mul(0.03).add(0.36), 0.1, arm).mul(smoothstep(-0.8, 1.2, back)).mul(smoothstep(17, 4, back))
      const churn = smoothstep(back.mul(0.16).add(1.1), 0.3, across).mul(smoothstep(0.4, 1.8, back)).mul(smoothstep(11, 2, back)).mul(smoothstep(0.42, 0.62, one.y.mul(0.6).add(two.x.mul(0.5))))
      const wake = vee.mul(0.9).add(churn).mul(min(pace.mul(0.13), 1)).mul(smoothstep(4, 1.5, abs(p.y.sub(uCar.y))))
      const foam = line.add(second.mul(0.7)).add(wake).clamp(0, 1)
      base.assign(mix(base, vec3(0.93, 1, 0.95), foam.mul(0.9)))
      out.assign(vec4(base.mul(1.05), flow.w.mul(mix(float(0.95), float(1), foam))))
    }).ElseIf(kind.lessThan(2.5), () => {
      const one = look(vec2(flow.y.mul(0.35).add(flow.z.mul(0.004)), flow.z.mul(0.05).sub(t.mul(0.42)))).toVar()
      const two = look(vec2(flow.y.mul(0.8).add(0.3), flow.z.mul(0.028).sub(t.mul(0.3)))).toVar()
      const streak = smoothstep(0.18, 0.62, one.y.mul(0.62).add(two.x.mul(0.5))).toVar()
      const rim = smoothstep(0, 0.16, flow.y).mul(smoothstep(1, 0.84, flow.y)).toVar()
      const tone = mix(vec3(0.2, 0.72, 0.7), vec3(0.95, 1, 0.97), streak)
      const whole = rim.mul(streak.mul(0.55).add(0.42)).mul(flow.w)
      out.assign(vec4(tone, whole))
    }).ElseIf(kind.lessThan(5.5), () => {
      const one = look(vec2(flow.y.mul(2), flow.z.mul(0.55).sub(t.mul(1.6)))).toVar()
      const body = smoothstep(0.12, 0.6, one.y.add(one.x.mul(0.4)))
      const tone = mix(vec3(0.42, 0.86, 0.82), vec3(1, 0.98, 0.9), body)
      const high = smoothstep(1.12, 0.88, flow.z.add(one.y.mul(0.22)))
      out.assign(vec4(tone, high.mul(body.mul(0.5).add(0.45)).mul(swell)))
    }).Else(() => {
      const band = flow.z.toVar()
      const high = ridge(band).toVar()
      const lobes = look(vec2(flow.y.mul(7), band.mul(0.7).add(t.mul(0.1)))).toVar()
      const small = look(vec2(flow.y.mul(17).add(0.3), band.mul(1.7).sub(t.mul(0.16)))).toVar()
      const streak = look(vec2(flow.y.mul(15).add(0.37), band.mul(0.2).add(t.mul(0.55)))).toVar()
      const soft = blur.mul(0.05).add(0.035).min(0.3).toVar()
      const down = band.sub(0.4).div(0.6).clamp(0, 1)
      const behind = float(0.4).sub(band).div(1.4).clamp(0, 1)
      const front = smoothstep(0.36, 0.46, band).toVar()
      const round = lobes.y.mul(0.62).add(small.y.mul(0.38)).oneMinus().toVar()
      const thick = mix(round.mul(0.95).add(0.42).sub(behind.mul(2.4)), round.add(0.52).sub(down.mul(3.6)), front).toVar()
      const foam = smoothstep(float(0.5).sub(soft), float(0.5).add(soft), thick).toVar()
      const deep = mix(vec3(0.008, 0.035, 0.12), dials.mist.g.mul(vec3(0.05, 0.4, 0.62)), high.mul(high).mul(front.mul(0.75).add(0.2))).toVar()
      deep.addAssign(dials.mist.g.mul(vec3(0.08, 0.34, 0.42)).mul(smoothstep(0.62, 0.98, streak.x)).mul(down.oneMinus()).mul(front).mul(0.5))
      const white = dials.mist.mul(1.75).add(0.08).mul(smoothstep(0.5, 0.86, thick).mul(0.3).add(0.72))
      const solid = max(smoothstep(0.02, 0.4, high), foam)
      out.assign(vec4(mix(deep, white, foam), solid.mul(swell).mul(smoothstep(4, 15, length(cameraPosition.sub(positionWorld))).mul(0.7).add(0.26))))
    })
    out.a.lessThan(0.02).discard()
    return out
  })() as any
  return material
}

export function airSkin(dials: Dials, map: THREE.Texture) {
  const seat: any = attribute('position', 'vec3')
  const corner: any = attribute('corner', 'vec4')
  const quirk: any = attribute('quirk', 'vec4')
  const look: any = varyingProperty('vec4', 'v_look')
  const face: any = varyingProperty('vec4', 'v_face')
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false })
  material.forceSinglePass = true
  material.blending = THREE.CustomBlending
  material.blendSrc = THREE.OneFactor
  material.blendDst = THREE.OneMinusSrcAlphaFactor
  material.blendEquation = THREE.AddEquation
  material.premultipliedAlpha = true
  material.positionNode = Fn(() => {
    const what = corner.z.toVar()
    const p = seat.toVar()
    const local: any = (cameraPosition as any).sub(vec3(-606, 0, -40)).toVar()
    const ahead = normalize(local.sub(p)).toVar()
    const right = normalize(vec3(ahead.z, 0, ahead.x.negate())).toVar()
    const up = cross(ahead, right).toVar()
    const seed = quirk.w
    const uv = corner.xy.toVar()
    const strength = float(1).toVar()
    If(what.lessThan(0.5), () => {
      const side = normalize(cross(vec3(quirk.xyz), local.sub(p))).toVar()
      p.addAssign(quirk.xyz.mul(uv.y.mul(0.5).add(0.5))).addAssign(side.mul(uv.x.mul(corner.w)))
      strength.assign(sin(uTime.mul(0.23).mul(dials.still).add(seed.mul(9))).mul(0.25).add(0.75))
    }).ElseIf(what.lessThan(1.5), () => {
      const life = fract(uTime.mul(dials.still).mul(0.035).mul(seed.add(0.6)).add(seed.mul(7.3))).toVar()
      const a = uTime.mul(0.32).mul(seed.add(0.4)).add(seed.mul(40)).toVar()
      p.y.subAssign(life.mul(quirk.y))
      p.x.addAssign(sin(a).mul(2.4))
      p.z.addAssign(cos(a.mul(0.8)).mul(2.4))
      const tip = uTime.mul(1.7).add(seed.mul(60)).toVar()
      const u = vec3(cos(tip), sin(tip.mul(0.7)).mul(0.6), sin(tip))
      const v = vec3(sin(tip.mul(0.6)).mul(0.7), cos(tip.mul(0.9)), cos(tip).mul(0.5))
      const size = corner.w.mul(smoothstep(0, 0.06, life)).mul(smoothstep(1, 0.94, life))
      p.addAssign(u.mul(uv.x.mul(size))).addAssign(v.mul(uv.y.mul(size)))
    }).ElseIf(what.lessThan(2.5), () => {
      const life = fract(uTime.mul(dials.still).mul(quirk.x).add(seed)).toVar()
      const size = corner.w.mul(life.mul(0.8).add(0.5))
      p.y.addAssign(life.mul(quirk.y))
      p.x.addAssign(sin(seed.mul(50).add(life.mul(3))).mul(life).mul(1.4))
      p.addAssign(right.mul(uv.x.mul(size))).addAssign(up.mul(uv.y.mul(size)))
      strength.assign(smoothstep(0, 0.25, life).mul(smoothstep(1, 0.4, life)))
    }).ElseIf(what.lessThan(3.5), () => {
      const away = length(local.xz.sub(p.xz)).toVar()
      const sway = sin(uTime.mul(0.05).mul(dials.still).add(seed.mul(20))).mul(6)
      p.x.addAssign(p.z.sign().mul(sway))
      p.addAssign(right.mul(uv.x.mul(corner.w))).addAssign(vec3(0, uv.y.mul(quirk.y), 0))
      strength.assign(dials.fog.mul(smoothstep(8, 40, away)))
    }).ElseIf(what.lessThan(4.5), () => {
      const life = fract(dials.breath.mul(1).sub(0.52).sub(seed.mul(0.16))).mul(3.2).toVar()
      const from = dials.nose.xyz.add(vec3(quirk.x, 0, quirk.z))
      p.assign(from.add(vec3(quirk.x.mul(0.5), life.mul(2.6), quirk.z.mul(0.2).add(3.5)).mul(life)))
      const size = life.mul(3.6).add(0.7)
      p.addAssign(right.mul(uv.x.mul(size))).addAssign(up.mul(uv.y.mul(size)))
      strength.assign(smoothstep(0, 0.08, life).mul(smoothstep(1.1, 0.35, life)).mul(dials.nose.w))
    }).Else(() => {
      const life = fract(uTime.mul(0.62).add(seed.mul(13))).toVar()
      const from = dials.nose.xyz.add(quirk.xyz)
      p.assign(from.sub(vec3(0, life.mul(life).mul(26), 0)))
      const size = corner.w.mul(life.mul(0.7).add(0.6))
      p.addAssign(right.mul(uv.x.mul(size))).addAssign(vec3(0, uv.y.mul(size).mul(2.6), 0))
      strength.assign(dials.drip.mul(smoothstep(0, 0.1, life)).mul(smoothstep(1, 0.7, life)))
    })
    look.assign(vec4(uv, what, strength))
    face.assign(vec4(p, seed))
    return p
  })() as any
  material.colorNode = Fn(() => {
    const what = look.z
    const uv = look.xy
    const out = vec4(0).toVar()
    const round = smoothstep(1, 0.1, length(uv)).toVar()
    If(what.lessThan(0.5), () => {
      const across = smoothstep(1, 0.15, abs(uv.x))
      const along = smoothstep(-1, -0.72, uv.y).mul(smoothstep(1.02, 0.55, uv.y))
      const dust = (texture as any)(map, face.xy.mul(0.06).add(vec2(uTime.mul(0.004), face.z.mul(0.05)))).level(0).y
      const power = across.mul(along).mul(look.w).mul(dust.mul(0.5).add(0.6)).mul(dials.inside).mul(0.16)
      out.assign(vec4(vec3(1, 0.8, 0.5).mul(power), 0))
    }).ElseIf(what.lessThan(1.5), () => {
      const leaf = smoothstep(1, 0.86, length(uv.mul(vec2(1.5, 1)).add(vec2(0, uv.x.mul(uv.x).mul(0.4)))))
      out.assign(vec4(mix(vec3(0.95, 0.36, 0.48), vec3(1, 0.74, 0.78), uv.y.mul(0.5).add(0.5)).mul(leaf), leaf))
    }).ElseIf(what.lessThan(2.5), () => {
      const power = round.mul(round).mul(look.w).mul(0.3)
      out.assign(vec4(vec3(0.94, 0.97, 0.95).mul(power), power))
    }).ElseIf(what.lessThan(3.5), () => {
      const n = (texture as any)(map, vec2(face.x.add(face.z), face.y.mul(1.7)).mul(0.011).add(vec2(uTime.mul(0.0013), face.w))).level(1).y
      const low = smoothstep(1, -0.3, uv.y).mul(smoothstep(1, 0.35, abs(uv.x)))
      const power = low.mul(n.mul(0.7).add(0.45)).mul(look.w).mul(0.62).clamp(0, 0.92)
      out.assign(vec4(dials.mist.mul(power), power))
    }).ElseIf(what.lessThan(4.5), () => {
      const power = round.mul(look.w).mul(0.5)
      out.assign(vec4(dials.mist.mul(1.25).mul(power), power))
    }).Else(() => {
      const power = smoothstep(1, 0.3, length(uv)).mul(look.w).mul(0.7)
      out.assign(vec4(vec3(0.72, 0.86, 0.94).mul(power), power))
    })
    return out
  })() as any
  return material
}
