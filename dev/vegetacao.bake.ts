import * as THREE from 'three/webgpu'
import { Fn, float, int, mix, normalGeometry, normalize, positionGeometry, positionView, smoothstep, transformNormalToView, vec3, vec4 } from 'three/tsl'
import { Assets } from '../src/core/assets.ts'
import { makeQuality } from '../src/core/quality.ts'
import { PlantLibrary } from '../src/vegetation/library.ts'
import { facet, paint } from '../src/vegetation/nodes.ts'
import { motionOf, type Species } from '../src/vegetation/species.ts'
import { barkSurface, leafSurface } from '../src/vegetation/surface.ts'

interface Frame {
  species: Species
  snow: boolean
  level: number
  azimuth: number
  rect: [number, number, number, number]
}

interface Layout {
  width: number
  height: number
  part: number
  azimuths: number
  elevations: number[]
  species: Record<string, { group: 'conifer' | 'broadleaf' | 'tropical'; half: number; low: number; high: number; scale: number }>
  frames: Frame[]
}

export async function bake(query: URLSearchParams) {
  const pass = query.get('pass') ?? 'color'
  const part = Number(query.get('part') ?? 0)
  const layout: Layout = await (await fetch('/assets-src/vegetation/impostors_layout.json')).json()
  const canvas = document.createElement('canvas')
  document.body.style.cssText = 'margin:0;background:#000;overflow:hidden'
  document.body.append(canvas)
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true })
  await renderer.init()
  renderer.setPixelRatio(devicePixelRatio)
  renderer.setSize(layout.width, layout.part)
  renderer.toneMapping = THREE.NoToneMapping
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0)
  const camera = new THREE.OrthographicCamera(0, layout.width, 0, -layout.part, 1, 3000)
  camera.position.z = 1500
  const library = await PlantLibrary.create({ assets: new Assets(renderer), quality: makeQuality('ultra', true) } as any)
  const materials = new Map<string, THREE.Material>()
  const material = (group: string, snow: boolean, hold = 1) => {
    const key = `${group}${snow}${hold}`
    const known = materials.get(key)
    if (known) return known
    const made = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
    made.alphaTest = group === 'bark' ? 0 : 0.5
    made.alphaToCoverage = group !== 'bark'
    made.colorNode = (Fn as any)(() => {
      const point = positionGeometry as any
      const bent: any = normalize(normalGeometry as any).toVar()
      const amount = snow ? float(0.86) : null
      let tone: any
      let alpha: any = float(1)
      if (group === 'bark') tone = barkSurface({ map: library.bark.color, layer: int(paint.w.mul(8).add(0.5)), bump: bent, paint, tint: float(1), snow: amount, lee: bent.x.mul(-0.92).sub(bent.z.mul(0.4)) }).tone
      else {
        const side = facet(point).toVar()
        const made = leafSurface({ map: library.atlases[group as 'conifer'].color, side, bent, paint, tint: float(1), snow: amount, turned: group === 'broadleaf' ? (facet(positionView) as any).z.abs() : null, hold: float(hold) })
        tone = made.tone
        alpha = made.alpha
      }
      tone = tone.mul(mix(float(group === 'bark' ? 0.7 : 0.46), float(1.08), smoothstep(0.08, 0.82, paint.x)))
      if (pass === 'alpha') tone = vec3(1)
      if (pass === 'normal') tone = (transformNormalToView as any)(bent).normalize().mul(0.5).add(0.5)
      return vec4(tone, alpha)
    })()
    materials.set(key, made)
    return made
  }
  const top = part * layout.part
  for (const frame of layout.frames) {
    const [x, y, w, h] = frame.rect
    if (y + h <= top || y >= top + layout.part) continue
    const info = layout.species[frame.species]
    const matrix = new THREE.Matrix4()
      .makeTranslation(x + w / 2, top - y - h / 2, 0)
      .multiply(new THREE.Matrix4().makeScale(info.scale, info.scale, info.scale))
      .multiply(new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(layout.elevations[frame.level])))
      .multiply(new THREE.Matrix4().makeRotationY((-frame.azimuth / layout.azimuths) * Math.PI * 2))
      .multiply(new THREE.Matrix4().makeTranslation(0, -(info.low + info.high) / 2, 0))
    for (const kind of ['leaf', 'bark'] as const) {
      const geometry = library.part(frame.species, 0, kind)
      if (!geometry) continue
      const mesh = new THREE.Mesh(geometry, material(kind === 'bark' ? 'bark' : info.group, frame.snow, motionOf(frame.species).hold ?? 1))
      mesh.frustumCulled = false
      mesh.matrixAutoUpdate = false
      mesh.matrix.copy(matrix)
      scene.add(mesh)
    }
  }
  await renderer.compileAsync(scene, camera)
  renderer.setAnimationLoop(() => renderer.render(scene, camera))
  setTimeout(() => (window.__ready = true), 900)
}
