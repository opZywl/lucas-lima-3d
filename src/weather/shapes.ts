import * as THREE from 'three/webgpu'
import { distances } from '../content/texts/edt'

const CELL = 64
const SPREAD = 9

export const GRID = 4
export const SHAPE = { dot: 0, drop: 1, star: 2, heart: 3, paper: 4, strip: 5, leaf: 6, petal: 7, flake: 8, chip: 9, crumb: 10, spark: 11, blade: 12, ring: 13, splat: 14, bolt: 15 } as const

type Pen = CanvasRenderingContext2D

const rays = (points: number, outer: number, inner: number) => (pen: Pen) => {
  for (let i = 0; i < points * 2; i++) {
    const turn = (i / points) * Math.PI - Math.PI / 2
    const reach = i % 2 ? inner : outer
    pen.lineTo(Math.cos(turn) * reach, Math.sin(turn) * reach)
  }
  pen.closePath()
}

const blob = (list: [number, number][]) => (pen: Pen) => {
  for (const [x, y] of list) pen.lineTo(x, y)
  pen.closePath()
}

const DRAW: Record<keyof typeof SHAPE, [thick: number, draw: (pen: Pen) => void]> = {
  dot: [0, (pen) => pen.arc(0, 0, 0.8, 0, 7)],
  drop: [0.1, (pen) => {
    pen.moveTo(0, -0.78)
    pen.bezierCurveTo(0.16, -0.3, 0.5, -0.02, 0.5, 0.3)
    pen.bezierCurveTo(0.5, 0.62, 0.26, 0.78, 0, 0.78)
    pen.bezierCurveTo(-0.26, 0.78, -0.5, 0.62, -0.5, 0.3)
    pen.bezierCurveTo(-0.5, -0.02, -0.16, -0.3, 0, -0.78)
  }],
  star: [0.3, rays(5, 0.66, 0.33)],
  heart: [0.16, (pen) => {
    pen.moveTo(0, 0.66)
    pen.bezierCurveTo(-0.95, 0.02, -0.76, -0.72, -0.34, -0.7)
    pen.bezierCurveTo(-0.14, -0.7, -0.02, -0.54, 0, -0.36)
    pen.bezierCurveTo(0.02, -0.54, 0.14, -0.7, 0.34, -0.7)
    pen.bezierCurveTo(0.76, -0.72, 0.95, 0.02, 0, 0.66)
  }],
  paper: [0.16, blob([[-0.6, -0.56], [0.58, -0.62], [0.62, 0.58], [-0.56, 0.62]])],
  strip: [0.3, (pen) => {
    pen.moveTo(-0.1, -0.68)
    pen.quadraticCurveTo(0.26, -0.22, 0, 0.04)
    pen.quadraticCurveTo(-0.26, 0.3, 0.1, 0.68)
    pen.quadraticCurveTo(-0.26, 0.3, 0, 0.04)
    pen.quadraticCurveTo(0.26, -0.22, -0.1, -0.68)
  }],
  leaf: [0.1, (pen) => {
    pen.moveTo(0, -0.8)
    pen.quadraticCurveTo(0.78, -0.12, 0, 0.62)
    pen.quadraticCurveTo(-0.78, -0.12, 0, -0.8)
    pen.moveTo(0, 0.4)
    pen.lineTo(0.05, 0.84)
    pen.lineTo(-0.05, 0.84)
    pen.lineTo(0, 0.4)
  }],
  petal: [0.12, (pen) => {
    pen.moveTo(0, 0.74)
    pen.bezierCurveTo(-0.72, 0.3, -0.66, -0.6, -0.24, -0.72)
    pen.quadraticCurveTo(-0.06, -0.72, 0, -0.5)
    pen.quadraticCurveTo(0.06, -0.72, 0.24, -0.72)
    pen.bezierCurveTo(0.66, -0.6, 0.72, 0.3, 0, 0.74)
  }],
  flake: [0.24, (pen) => {
    for (let i = 0; i < 6; i++) {
      const c = Math.cos((i / 3) * Math.PI + 0.52)
      const s = Math.sin((i / 3) * Math.PI + 0.52)
      const to = (x: number, y: number, first = false) => (first ? pen.moveTo(x * c - y * s, x * s + y * c) : pen.lineTo(x * c - y * s, x * s + y * c))
      to(0, 0, true)
      to(0.72, 0)
      to(0, 0.02)
      to(0.4, 0, true)
      to(0.62, 0.24)
      to(0.4, 0.02)
      to(0.4, 0, true)
      to(0.62, -0.24)
      to(0.4, 0.02)
    }
  }],
  chip: [0.24, blob([[-0.52, -0.34], [0.1, -0.62], [0.6, -0.2], [0.4, 0.44], [-0.26, 0.56]])],
  crumb: [0, (pen) => {
    pen.arc(-0.3, 0.16, 0.46, 0, 7)
    pen.moveTo(0.7, -0.24)
    pen.arc(0.34, -0.24, 0.36, 0, 7)
    pen.moveTo(0.68, 0.48)
    pen.arc(0.44, 0.48, 0.24, 0, 7)
  }],
  spark: [0.14, rays(4, 0.8, 0.2)],
  blade: [0.12, (pen) => {
    pen.moveTo(-0.3, -0.78)
    pen.quadraticCurveTo(0.6, -0.06, -0.06, 0.78)
    pen.lineTo(-0.34, 0.74)
    pen.quadraticCurveTo(0.12, 0, -0.3, -0.78)
  }],
  ring: [0, (pen) => {
    pen.arc(0, 0, 0.82, 0, 7)
    pen.moveTo(0.48, 0)
    pen.arc(0, 0, 0.48, 0, 7, true)
  }],
  splat: [0.2, (pen) => {
    for (let i = 0; i < 40; i++) {
      const turn = (i / 40) * Math.PI * 2
      const reach = 0.48 + 0.18 * Math.sin(turn * 5 + 0.6) + 0.06 * Math.sin(turn * 3)
      pen.lineTo(Math.cos(turn) * reach, Math.sin(turn) * reach)
    }
    pen.closePath()
  }],
  bolt: [0.14, blob([[0.16, -0.78], [-0.5, 0.12], [-0.06, 0.12], [-0.2, 0.78], [0.5, -0.16], [0.04, -0.16]])]
}

export function drawShapes() {
  const size = CELL * GRID
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.fillStyle = pen.strokeStyle = '#fff'
  pen.lineJoin = pen.lineCap = 'round'
  for (const [name, [thick, draw]] of Object.entries(DRAW)) {
    const cell = SHAPE[name as keyof typeof SHAPE]
    pen.save()
    pen.translate(((cell % GRID) + 0.5) * CELL, (Math.floor(cell / GRID) + 0.5) * CELL)
    pen.scale(CELL * 0.44, CELL * 0.44)
    pen.beginPath()
    draw(pen)
    pen.fill()
    if (thick) {
      pen.lineWidth = thick
      pen.stroke()
    }
    pen.restore()
  }
  const texture = new THREE.DataTexture(distances(pen.getImageData(0, 0, size, size).data, 4, 3, size, size, SPREAD), size, size, THREE.RedFormat, THREE.UnsignedByteType)
  texture.colorSpace = THREE.NoColorSpace
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
