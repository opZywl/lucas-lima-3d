import * as THREE from 'three/webgpu'
import { float, length, mix, positionWorld, sin, smoothstep, texture, uniform, uv, vec3 } from 'three/tsl'
import { uTime } from '../core/uniforms'
import { BRACE, BRACES, RING } from './marks'

const SIDE = 1024
const SPAN = 13
const TICKS = 72
const TURN = Math.PI * 2
function drawSheet() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#000'
  pen.fillRect(0, 0, SIDE, SIDE)
  pen.setTransform(SIDE / SPAN, 0, 0, SIDE / SPAN, SIDE / 2, SIDE / 2)
  pen.globalCompositeOperation = 'lighter'
  const stroke = (ink: string, wide: number, draw: () => void) => {
    pen.strokeStyle = ink
    pen.lineWidth = wide
    pen.beginPath()
    draw()
    pen.stroke()
  }
  for (let i = 0; i < TICKS; i++) {
    const from = (i / TICKS) * TURN
    pen.fillStyle = `rgb(0 ${Math.round((i / TICKS) * 255)} 0)`
    pen.beginPath()
    pen.arc(0, 0, SPAN / 2, from, from + TURN / TICKS)
    pen.arc(0, 0, 4.3, from + TURN / TICKS, from, true)
    pen.fill()
    const mid = from + TURN / TICKS / 2
    const long = i % 6 ? 5.05 : 5.3
    stroke('#00f', 0.1, () => {
      pen.moveTo(Math.cos(mid) * 4.72, Math.sin(mid) * 4.72)
      pen.lineTo(Math.cos(mid) * long, Math.sin(mid) * long)
    })
  }
  stroke('#a00', 0.03, () => pen.arc(0, 0, RING, 0, TURN))
  stroke('#500', 0.025, () => {
    for (let x = -4; x <= 4; x++) {
      for (let z = -4; z <= 4; z++) {
        if (Math.hypot(x, z) > 4.2) continue
        pen.moveTo(x - 0.07, z)
        pen.lineTo(x + 0.07, z)
        pen.moveTo(x, z - 0.07)
        pen.lineTo(x, z + 0.07)
      }
    }
  })
  pen.setLineDash([0.5, 0.12, 0.08, 0.12])
  stroke('#700', 0.025, () => {
    pen.moveTo(-5.8, 0)
    pen.lineTo(5.8, 0)
    pen.moveTo(0, -5.8)
    pen.lineTo(0, 5.8)
  })
  pen.setLineDash([])
  pen.lineCap = pen.lineJoin = 'round'
  pen.strokeStyle = '#f00'
  pen.lineWidth = (BRACE.half * 2) / BRACE.scale
  for (const { side, path } of BRACES) {
    pen.save()
    pen.translate(side * BRACE.apart, 0)
    pen.scale(BRACE.scale, BRACE.scale)
    pen.translate(-12, -12)
    pen.stroke(new Path2D(path))
    pen.restore()
  }
  return canvas
}

export class Stand {
  readonly mesh: THREE.Mesh
  readonly share = uniform(0)
  readonly ready = uniform(0)
  readonly melt = uniform(-1)
  #map: THREE.CanvasTexture

  constructor(stray: (at: any) => any) {
    const map = (this.#map = new THREE.CanvasTexture(drawSheet()))
    map.anisotropy = 8
    map.flipY = false
    const ink: any = (texture as any)(map, uv())
    const { share, ready } = this
    const time = uTime as any
    const lit = smoothstep(ink.g.sub(0.002), ink.g.add(0.012), share)
    const lead = smoothstep(0.09, 0, share.sub(ink.g).abs()).mul(ready.oneMinus())
    const chase = sin(ink.g.mul(TURN * 3).sub(time.mul(4.2))).mul(0.5).add(0.5)
    const tick = ink.b.mul(mix(float(0.1), mix(float(0.75), chase.mul(1.1).add(0.35), ready), lit).add(lead))
    const material = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    material.colorNode = vec3(0.034, 0.026, 0.066)
    material.emissiveNode = vec3(0.42, 0.33, 0.95).mul(ink.r).mul(0.34).add(vec3(0.62, 0.5, 1).mul(tick))
    material.maskNode = length(stray(positionWorld)).greaterThan(this.melt)
    const geometry = new THREE.PlaneGeometry(SPAN, SPAN).rotateX(-Math.PI / 2)
    const at = geometry.attributes.uv
    const place = geometry.attributes.position
    for (let i = 0; i < at.count; i++) at.setXY(i, place.getX(i) / SPAN + 0.5, place.getZ(i) / SPAN + 0.5)
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.name = 'stand'
    this.mesh.receiveShadow = true
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
    this.#map.dispose()
  }
}
