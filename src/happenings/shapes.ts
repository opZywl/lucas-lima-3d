import { BoxGeometry, ConeGeometry, ExtrudeGeometry, IcosahedronGeometry, Shape, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three/webgpu'

export type ShapeName = 'ball' | 'star' | 'heart' | 'paper' | 'flake' | 'note' | 'drop' | 'chunk' | 'dash' | 'hoop'

const plump = (shape: Shape, depth: number, bevel: number, curve = 6) => {
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel * 0.5, bevelSegments: 2, curveSegments: curve })
  geometry.translate(0, 0, -depth / 2)
  geometry.deleteAttribute('uv')
  return geometry
}

const star = () => {
  const shape = new Shape()
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + Math.PI / 2
    const reach = i % 2 ? 0.27 : 0.5
    if (i) shape.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach)
    else shape.moveTo(Math.cos(angle) * reach, Math.sin(angle) * reach)
  }
  shape.closePath()
  return plump(shape, 0.12, 0.09, 1)
}

const heart = () => {
  const shape = new Shape()
  shape.moveTo(0, -0.46)
  shape.bezierCurveTo(-0.2, -0.26, -0.52, -0.06, -0.5, 0.2)
  shape.bezierCurveTo(-0.48, 0.48, -0.12, 0.52, 0, 0.24)
  shape.bezierCurveTo(0.12, 0.52, 0.48, 0.48, 0.5, 0.2)
  shape.bezierCurveTo(0.52, -0.06, 0.2, -0.26, 0, -0.46)
  return plump(shape, 0.1, 0.08, 5)
}

const flake = () => {
  const shape = new Shape()
  const arms = 6
  const wide = 0.085
  for (let i = 0; i < arms; i++) {
    const angle = (i / arms) * Math.PI * 2
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const at = (along: number, aside: number): [number, number] => [c * along - s * aside, s * along + c * aside]
    const inner = at(wide * 1.75, -wide)
    if (i) shape.lineTo(...inner)
    else shape.moveTo(...inner)
    shape.lineTo(...at(0.26, -wide))
    shape.lineTo(...at(0.36, -0.2))
    shape.lineTo(...at(0.45, -0.13))
    shape.lineTo(...at(0.37, -wide * 0.8))
    shape.lineTo(...at(0.5, -wide * 0.6))
    shape.lineTo(...at(0.5, wide * 0.6))
    shape.lineTo(...at(0.37, wide * 0.8))
    shape.lineTo(...at(0.45, 0.13))
    shape.lineTo(...at(0.36, 0.2))
    shape.lineTo(...at(0.26, wide))
    shape.lineTo(...at(wide * 1.75, wide))
  }
  shape.closePath()
  return plump(shape, 0.06, 0.03, 1)
}

const note = () => {
  const shape = new Shape()
  shape.moveTo(0.02, -0.28)
  shape.lineTo(0.02, 0.44)
  shape.quadraticCurveTo(0.3, 0.36, 0.34, 0.06)
  shape.quadraticCurveTo(0.26, 0.2, 0.12, 0.2)
  shape.lineTo(0.12, -0.32)
  shape.absellipse(-0.05, -0.32, 0.17, 0.13, 0, -Math.PI * 1.2, true, 0.3)
  return plump(shape, 0.08, 0.05, 5)
}

const drop = () => {
  const geometry = new SphereGeometry(0.5, 9, 8)
  const at = geometry.attributes.position
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i)
    if (y <= 0) continue
    const pinch = 1 - (y / 0.5) ** 1.4 * 0.86
    at.setXYZ(i, at.getX(i) * pinch, y * 1.75, at.getZ(i) * pinch)
  }
  geometry.computeVertexNormals()
  geometry.deleteAttribute('uv')
  return geometry
}

const chunk = () => {
  const geometry = new IcosahedronGeometry(0.5, 1)
  const at = geometry.attributes.position
  for (let i = 0; i < at.count; i++) {
    const bump = 0.86 + 0.2 * Math.sin(at.getX(i) * 9 + 1) * Math.cos(at.getZ(i) * 7) + 0.08 * Math.sin(at.getY(i) * 11)
    at.setXYZ(i, at.getX(i) * bump, at.getY(i) * bump * 0.84, at.getZ(i) * bump)
  }
  geometry.computeVertexNormals()
  geometry.deleteAttribute('uv')
  return geometry
}

const bare = (geometry: BufferGeometry) => {
  geometry.deleteAttribute('uv')
  return geometry
}

const MAKERS: Record<ShapeName, () => BufferGeometry> = {
  ball: () => bare(new SphereGeometry(0.5, 11, 8)),
  star,
  heart,
  flake,
  note,
  drop,
  chunk,
  paper: () => bare(new BoxGeometry(0.62, 0.86, 0.07)),
  dash: () => bare(new ConeGeometry(0.16, 1, 6, 1)),
  hoop: () => bare(new TorusGeometry(0.44, 0.075, 6, 22))
}

const made = new Map<ShapeName, BufferGeometry>()

export function shapeOf(name: ShapeName) {
  let geometry = made.get(name)
  if (!geometry) made.set(name, (geometry = MAKERS[name]()))
  return geometry
}

export const FLAT: ReadonlySet<ShapeName> = new Set<ShapeName>(['star', 'heart', 'flake', 'note', 'hoop'])

