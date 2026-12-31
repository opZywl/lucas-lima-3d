import { CanvasTexture, Mesh, MeshBasicNodeMaterial, PlaneGeometry, SRGBColorSpace, type Camera } from 'three/webgpu'
import { texture, vec4 } from 'three/tsl'
import { canvasOf, penOf, type Canvas } from '../../core/canvas.ts'
import type { Lang, Text } from '../../types.ts'
import { Springs } from '../../wings/beasts/spring.ts'
import { TAU, clamp } from '../../wings/math.ts'

const WIDE = 1024
const HIGH = 440
const BODY = [34, 30, 956, 300] as const
const ROUND = 84
const TIP = [372, 424] as const
const FACE = '"World Grotesk", "Space Grotesk", system-ui, sans-serif'
const PAPER = '#fff0cf'
const INK = '#241238'
const THREAD = '#c79a58'
const SHARE = 0.3
const LEAST = 2.1
const MOST = 5

export class Words {
  readonly mesh: Mesh
  lang: Lang
  text: Text | null = null
  readonly #canvas: Canvas = canvasOf(WIDE, HIGH)
  readonly #map: CanvasTexture
  readonly #pop = new Springs(1)
  #time = 0

  constructor(lang: Lang) {
    this.lang = lang
    const map = (this.#map = new CanvasTexture(this.#canvas as HTMLCanvasElement))
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 4
    this.#write({ en: '', pt: '' })
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
    material.name = 'gloam words'
    const ink: any = texture(map)
    material.colorNode = vec4(ink.rgb.mul(0.86), ink.a) as any
    const mesh = (this.mesh = new Mesh(new PlaneGeometry(1, HIGH / WIDE).translate(0.5 - TIP[0] / WIDE, (TIP[1] / HIGH - 0.5) * (HIGH / WIDE), 0), material))
    mesh.name = 'gloam words'
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 9
  }

  get on() {
    return this.#pop.at[0] > 0.01 || !!this.text
  }

  say(text: Text | null) {
    if (text === this.text) return
    if (text) {
      this.#write(text)
      this.#pop.set(0, 0)
    }
    this.text = text
  }

  tell(lang: Lang) {
    this.lang = lang
    if (this.text) this.#write(this.text)
  }

  #split(text: string) {
    const words = text.split(' ')
    if (text.length < 15) return [text]
    let best = [text]
    let least = Infinity
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
      const long = Math.max(pair[0].length, pair[1].length) - (/[.?]$/.test(pair[0]) ? 3 : 0)
      if (long >= least) continue
      least = long
      best = pair
    }
    return best
  }

  #write(text: Text) {
    const pen = penOf(this.#canvas)
    const [x, y, w, h] = BODY
    pen.clearRect(0, 0, WIDE, HIGH)
    pen.lineJoin = pen.lineCap = 'round'
    pen.beginPath()
    pen.moveTo(x + ROUND, y)
    pen.quadraticCurveTo(x + w / 2, y - 14, x + w - ROUND, y)
    pen.quadraticCurveTo(x + w, y, x + w, y + ROUND)
    pen.quadraticCurveTo(x + w + 9, y + h / 2, x + w, y + h - ROUND)
    pen.quadraticCurveTo(x + w, y + h, x + w - ROUND, y + h)
    pen.quadraticCurveTo(x + w * 0.7, y + h + 9, 496, y + h + 3)
    pen.quadraticCurveTo(440, y + h + 62, TIP[0], TIP[1])
    pen.quadraticCurveTo(398, y + h + 44, 392, y + h + 3)
    pen.quadraticCurveTo(x + w * 0.2, y + h + 7, x + ROUND, y + h)
    pen.quadraticCurveTo(x, y + h, x, y + h - ROUND)
    pen.quadraticCurveTo(x - 9, y + h / 2, x, y + ROUND)
    pen.quadraticCurveTo(x, y, x + ROUND, y)
    pen.closePath()
    pen.fillStyle = PAPER
    pen.fill()
    pen.strokeStyle = INK
    pen.lineWidth = 15
    pen.stroke()
    pen.strokeStyle = THREAD
    pen.lineWidth = 6
    pen.setLineDash([26, 18])
    pen.beginPath()
    pen.roundRect(x + 27, y + 25, w - 54, h - 50, ROUND - 26)
    pen.stroke()
    pen.setLineDash([])
    const lines = this.#split(text[this.lang])
    pen.fillStyle = INK
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    let size = 108
    for (; size > 40; size -= 3) {
      pen.font = `700 ${size}px ${FACE}`
      if (lines.every((line) => pen.measureText(line).width < w - 122)) break
    }
    size = Math.min(size, lines.length > 1 ? 96 : 108)
    pen.font = `700 ${size}px ${FACE}`
    lines.forEach((line, i) => pen.fillText(line, x + w / 2, y + h / 2 + 5 + (i - (lines.length - 1) / 2) * size * 1.12))
    this.#map.needsUpdate = true
  }

  step(dt: number, x: number, y: number, z: number, camera: Camera) {
    const pop = this.#pop
    const { text, mesh } = this
    pop.pull(0, text ? 1 : 0, text ? 13 : 17, text ? 0.52 : 1, dt)
    const share = pop.at[0]
    const show = share > 0.01
    mesh.visible = show
    if (!show) return
    this.#time += dt
    const eye = camera.matrixWorld.elements
    const far = Math.hypot(x - eye[12], y - eye[13], z - eye[14])
    const size = clamp(far * SHARE, LEAST, MOST) * share
    const sway = Math.sin((this.#time * TAU) / 3.4) * 0.018
    const c = Math.cos(sway) * size
    const s = Math.sin(sway) * size
    const e = mesh.matrix.elements
    for (let k = 0; k < 3; k++) {
      e[k] = eye[k] * c + eye[4 + k] * s
      e[4 + k] = eye[4 + k] * c - eye[k] * s
      e[8 + k] = eye[8 + k] * size
    }
    e[12] = x
    e[13] = y
    e[14] = z
    mesh.matrixWorldNeedsUpdate = true
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
    this.#map.dispose()
  }
}
