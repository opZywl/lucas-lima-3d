import { DoubleSide, Mesh, MeshBasicNodeMaterial, RingGeometry, type Camera } from 'three/webgpu'
import { Fn, length, mix, positionGeometry, smoothstep, step, uv, varying, vec3, vec4, uniform } from 'three/tsl'
import { tones } from './tones'

const COLORS = tones('#ff5470', '#ff9a3c', '#ffe04a', '#4fe08a', '#46b0ff', '#a878ff')
export const ARC = 27

export class Rainbow {
  readonly mesh: Mesh
  readonly drawn = uniform(0)
  readonly power = uniform(0)

  constructor() {
    const geometry = new RingGeometry(0.74, 1, 72, 1, 0, Math.PI)
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide, fog: false })
    const at: any = varying(positionGeometry.xy as any)
    material.colorNode = (Fn as any)(() => {
      const across: any = length(at).sub(0.74).div(0.26).oneMinus()
      const band: any = across.mul(COLORS.length).floor()
      let color: any = vec3(...COLORS[0])
      COLORS.forEach((tone, i) => {
        if (i) color = mix(color, vec3(...tone), step(i - 0.5, band))
      })
      const along: any = (uv() as any).x.div(1)
      const angle: any = at.x.div(length(at)).mul(-0.5).add(0.5)
      const shown = smoothstep((this.drawn as any).add(0.02), this.drawn as any, angle)
      const edge = smoothstep(0, 0.05, across).mul(smoothstep(1, 0.95, across))
      return vec4(color.mul(1.25).add(along.mul(0)), edge.mul(shown).mul(this.power as any).mul(0.86))
    })()
    this.mesh = new Mesh(geometry, material)
    this.mesh.name = 'rainbow'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
    this.mesh.scale.setScalar(ARC)
  }

  stand(camera: Camera, ground: number, far: number) {
    const { elements } = camera.matrixWorld
    const dx = -elements[8]
    const dz = -elements[10]
    const long = Math.hypot(dx, dz) || 1
    this.mesh.position.set(camera.position.x + (dx / long) * far, ground - 1.5, camera.position.z + (dz / long) * far)
    this.mesh.rotation.y = Math.atan2(-dx, -dz)
  }
}
