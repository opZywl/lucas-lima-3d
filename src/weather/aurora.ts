import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, float, mix, normalize, positionLocal, sin, smoothstep, texture, uv, varyingProperty, vec2, vec3, vec4, uniform } from './tsl'
import { uTime } from '../core/uniforms'
import { staged, uCalm, veil, type Air } from './air'

const CURTAINS = [
  { away: 1900, base: 250, tall: 1150, wide: 2.3, turn: -1.05, seed: 0.13, power: 1.1 },
  { away: 2300, base: 800, tall: 1650, wide: 2.4, turn: 0.35, seed: 0.57, power: 1 },
  { away: 1500, base: 640, tall: 950, wide: 1.7, turn: -0.4, seed: 0.83, power: 0.75 }
]

function sheets(columns: number, rows: number) {
  const positions: number[] = []
  const curtain: number[] = []
  const more: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  CURTAINS.forEach(({ away, base, tall, wide, turn, seed, power }) => {
    const first = positions.length / 3
    for (let i = 0; i <= columns; i++) {
      for (let j = 0; j <= rows; j++) {
        positions.push(i / columns, j / rows, 0)
        uvs.push(i / columns, j / rows)
        curtain.push(away, base, tall, wide)
        more.push(turn, seed, power)
        if (i < columns && j < rows) {
          const a = first + i * (rows + 1) + j
          const b = a + rows + 1
          index.push(a, b, a + 1, a + 1, b, b + 1)
        }
      }
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('curtain', new THREE.Float32BufferAttribute(curtain, 4))
  geometry.setAttribute('more', new THREE.Float32BufferAttribute(more, 3))
  geometry.setIndex(index)
  return geometry
}

export class Aurora {
  readonly mesh: THREE.Mesh
  readonly strength = uniform(0)

  constructor(air: Air) {
    const low = air.ctx.quality.tier === 'low'
    const curtain = (attribute as any)('curtain', 'vec4')
    const more = (attribute as any)('more', 'vec3')
    const trait = varyingProperty('vec4', 'auroraTrait') as any
    const facing = varyingProperty('float', 'auroraFacing') as any
    const time = (uTime as any).mul(mix(float(0.45), float(1), uCalm))
    const material = veil(air.ctx, false)
    const line = (u: any) => {
      const slow = time.mul(0.021)
      const seed = more.y.mul(37)
      const spread = u.sub(0.5).mul(curtain.w).add(more.x)
      const fold = sin(u.mul(9.2).add(seed).add(slow.mul(2.1))).mul(0.085).add(sin(u.mul(21).sub(slow.mul(3.4)).add(seed.mul(1.7))).mul(0.034)).add(sin(u.mul(47).add(slow.mul(5.2)).add(seed)).mul(0.011))
      const depth = sin(u.mul(7.3).sub(slow.mul(1.6)).add(seed.mul(2.3))).mul(0.12).add(sin(u.mul(17.7).add(slow.mul(2.7)).add(seed)).mul(0.06)).add(1)
      const angle = spread.add(fold)
      return vec3(sin(angle).mul(curtain.x).mul(depth), sin(u.mul(5.1).add(seed).add(slow)).mul(46), sin(angle.add(Math.PI / 2)).negate().mul(curtain.x).mul(depth))
    }
    material.positionNode = (Fn as any)(() => {
      const u = positionLocal.x
      const at = line(u).toVar()
      const ahead = line(u.add(0.004)).sub(at).toVar()
      const view = normalize(vec3(at.x, 0, at.z))
      facing.assign(normalize(vec3(ahead.x, 0, ahead.z)).dot(view).abs())
      trait.assign(vec4(more.y, more.z, u, positionLocal.y))
      return vec3((cameraPosition as any).x, 0, (cameraPosition as any).z).add(at).add(vec3(positionLocal.y.mul(positionLocal.y).mul(60), curtain.y.add(positionLocal.y.mul(curtain.z)), 0))
    })()
    material.colorNode = (Fn as any)(() => {
      const u = trait.z.toVar()
      const h = uv().y.toVar()
      const seed = trait.x
      const slide = time.mul(0.0052)
      const noise = air.maps.noise
      const wide = (texture as any)(noise, vec2(u.mul(0.9).add(seed).add(slide), seed.add(time.mul(0.0016)))).level(1).r.toVar()
      const rays = (texture as any)(noise, vec2(u.mul(5.3).sub(slide.mul(2.3)).add(seed.mul(3)), h.mul(0.035).add(time.mul(0.0042)))).level(1).r.toVar()
      const fine = low ? rays : (texture as any)(noise, vec2(u.mul(17).add(slide.mul(4)), h.mul(0.02).sub(time.mul(0.006)).add(seed))).level(1).g.toVar()
      const body = smoothstep(0.34, 0.68, wide).mul(0.78).add(0.22).toVar()
      const streak = smoothstep(0.28, 0.8, rays).mul(0.75).add(smoothstep(0.35, 0.85, fine).mul(0.5)).add(0.12).toVar()
      const reach = mix(float(0.35), float(1), rays).toVar()
      const foot = smoothstep(0, 0.055, h.sub(fine.mul(0.03)))
      const fall = smoothstep(reach, 0.02, h).max(0).pow(1.7).mul(foot)
      const hem = smoothstep(0.02, 0.06, h).mul(smoothstep(0.17, 0.07, h)).mul(0.9)
      const green = vec3(0.09, 0.95, 0.44)
      const teal = vec3(0.05, 0.62, 0.72)
      const magenta = vec3(0.74, 0.13, 0.62)
      const tone = mix(mix(green, teal, smoothstep(0.1, 0.42, h.add(wide.sub(0.5).mul(0.25)))), magenta, smoothstep(0.34, 0.85, h.add(rays.sub(0.5).mul(0.3)))).toVar()
      const ends = smoothstep(0, 0.16, u).mul(smoothstep(1, 0.84, u))
      const dense = facing.mul(1.1).add(0.62)
      const amount = fall.add(hem.mul(streak)).mul(streak).mul(body).mul(ends).mul(dense).mul(trait.y).mul(this.strength)
      return vec4(tone.mul(amount), 0)
    })()
    this.mesh = staged(sheets(low ? 60 : 130, low ? 1 : 3), material, 'aurora', -50)
  }

  update(weight: number, calm: number) {
    this.strength.value = weight * (0.5 + 0.06 * calm)
    this.mesh.visible = weight > 0.02
  }
}

