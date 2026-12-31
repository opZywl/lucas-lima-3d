import { MeshBasicNodeMaterial, Vector4 } from 'three/webgpu'
import { Fn, abs, attribute, cos, cross, float, mix, normalLocal, normalize, positionGeometry, sin, smoothstep, uniform, vec3, vec4 } from 'three/tsl'
import { painted } from '../../core/paint.ts'
import { clamp, ease, lerp } from '../../wings/math.ts'

export interface Drape {
  half: Vector4
  wave: Vector4
  curl: Vector4
  hang: Vector4
  bed: Vector4
}

export const PRESS = { side: 1.5, long: 2.7 }
const FRONT = 0.42
const STIFF = 0.02
const FINE = 0.04

export const drapeOf = (wide: number, long: number, side: number, end: number): Drape => ({
  half: new Vector4(wide / 2, long / 2, side, end),
  wave: new Vector4(0, 1, 0, 0),
  curl: new Vector4(),
  hang: new Vector4(0, 0, 0.5, 0),
  bed: new Vector4()
})

const per = (key: keyof Drape): any => (uniform(new Vector4()) as any).onObjectUpdate(({ object }: any) => object.userData[key])

export const CHILL = [0.6, 0.66, 0.94] as const
const EMBER = [0.34, 0.03, 0.12] as const

export function createCloth(glass = false) {
  const half = per('half')
  const wave = per('wave')
  const curl = per('curl')
  const hang = per('hang')
  const bed = per('bed')
  const tie: any = attribute('tie', 'vec4')
  const dye: any = attribute('color', 'vec4')
  const spot: any = positionGeometry
  const turn: any = attribute('normal', 'vec3')

  const bend = (s: any, from: any, long: any, angle: any) => {
    const past = s.sub(from).max(0).toVar()
    const raw = angle.div(long).toVar()
    const k = raw.abs().max(STIFF).mul(raw.lessThan(0).select(-1, 1)).toVar()
    const a = k.mul(past).toVar()
    return [s.min(from).add(sin(a).div(k)), cos(a).oneMinus().div(k)]
  }

  const drape = (x: any, z: any) => {
    const ax = abs(x).toVar()
    const az = abs(z).toVar()
    const left = x.lessThan(0)
    const front = z.lessThan(0)
    const [px, up] = bend(ax, half.z, half.x.sub(half.z), left.select(curl.x, curl.y))
    const [pz, rise] = bend(az, half.w, half.y.sub(half.w), front.select(curl.z, curl.w))
    const c = smoothstep(0.3, 1, ax.div(half.x)).mul(smoothstep(0.45, 1, az.div(half.y))).toVar()
    const tail = z.div(half.y).mul(0.5).add(0.5).mul(1 - FRONT).add(FRONT)
    const calm = wave.w.mul(smoothstep(0.62, 1, ax.div(PRESS.side).max(az.div(PRESS.long))).oneMinus()).oneMinus()
    const swell = sin(z.mul(wave.y).sub(wave.z)).add(sin(x.mul(wave.y.mul(0.8)).add(z.mul(wave.y.mul(0.35))).sub(wave.z.mul(0.7))).mul(0.32))
    const u = x.div(half.x).mul(0.5).add(0.5).toVar()
    const lie = mix(mix(bed.x, bed.y, u), mix(bed.z, bed.w, u), z.div(half.y).mul(0.5).add(0.5))
    const y = up.add(rise).add(hang.w.mul(c).mul(c)).add(wave.x.mul(tail).mul(calm).mul(swell)).add(lie)
    return vec3(px.mul(left.select(-1, 1)), y, pz.mul(front.select(-1, 1)))
  }

  const material: any = glass ? new MeshBasicNodeMaterial() : painted({ rough: 0.92 })
  material.name = glass ? 'mirror carpet' : 'carpet'
  material.positionNode = Fn(() => {
    const at = drape(spot.x, spot.z).toVar()
    const across = drape(spot.x.add(FINE), spot.z).sub(at).normalize().toVar()
    const along = drape(spot.x, spot.z.add(FINE)).sub(at).normalize().toVar()
    const up = cross(along, across).normalize().toVar()
    const ahead = tie.w.lessThan(1.5)
    const pitch = ahead.select(hang.x, hang.y).toVar()
    const way = normalize(vec3(spot.x.lessThan(0).select(-1, 1).mul(hang.z), sin(pitch), ahead.select(-1, 1).mul(cos(pitch)))).toVar()
    const u = normalize(vec3(way.z, 0, way.x.negate())).toVar()
    const v = cross(u, way).toVar()
    const tuft = tie.w.greaterThan(0.5)
    const n = vec3(turn).toVar()
    normalLocal.assign(normalize(mix(across.mul(n.x).add(up.mul(n.y)).add(along.mul(n.z)), u.mul(n.x).add(way.mul(n.y)).add(v.mul(n.z)), tuft.select(float(1), float(0)))))
    return at.add(up.mul(spot.y)).add(u.mul(tie.x)).add(way.mul(tie.y)).add(v.mul(tie.z))
  })()
  const ember = vec3(...EMBER).mul(dye.r.sub(dye.g.mul(0.6)).sub(dye.b.mul(0.4)).max(0))
  material.colorNode = vec4(glass ? dye.rgb.mul(vec3(...CHILL)).mul(dye.a.add(1)).add(ember.mul(0.6)) : dye.rgb.sub(ember.mul(0.75)).max(0), 1)
  if (!glass) material.emissiveNode = dye.rgb.mul(dye.a).add(ember)
  return material
}

const swellAt = ({ half, wave, bed }: Drape, x: number, z: number) => {
  const u = (x / half.x) * 0.5 + 0.5
  const lie = lerp(lerp(bed.x, bed.y, u), lerp(bed.z, bed.w, u), (z / half.y) * 0.5 + 0.5)
  const tail = (z / half.y) * 0.5 + 0.5
  const calm = 1 - wave.w * (1 - ease(0.62, 1, Math.max(Math.abs(x) / PRESS.side, Math.abs(z) / PRESS.long)))
  return lie + wave.x * (FRONT + (1 - FRONT) * tail) * calm * (Math.sin(z * wave.y - wave.z) + 0.32 * Math.sin(x * wave.y * 0.8 + z * wave.y * 0.35 - wave.z * 0.7))
}

export interface Seat {
  y: number
  pitch: number
  roll: number
}

export function seatOn(drape: Drape, x: number, z: number, out: Seat) {
  const e = 0.22
  out.y = swellAt(drape, x, z)
  out.pitch = -Math.atan(clamp((swellAt(drape, x, z + e) - swellAt(drape, x, z - e)) / (2 * e), -1, 1))
  out.roll = Math.atan(clamp((swellAt(drape, x + e, z) - swellAt(drape, x - e, z)) / (2 * e), -1, 1))
  return out
}
