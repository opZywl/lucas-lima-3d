import * as THREE from 'three/webgpu'
import page from '@shared/strokes.json'
import { solid } from './assets'
import { readPixels } from './pixels'
import { spend } from './spend'

const POWER: Record<string, number> = {
  brush: 0.4,
  boards: 0.8,
  deck: 0.8,
  logs: 0.85,
  bricks: 0.8,
  rubble: 0.75,
  blocks: 0.7,
  cobbles: 0.7,
  pavers: 0.55,
  tiles: 0.75,
  scales: 0.85,
  shingles: 0.8,
  straw: 0.75,
  leaves: 0.9,
  ribs: 0.75,
  slats: 0.75,
  plate: 0.55,
  shingle: 0.75,
  cliffs: 0.65,
  husk: 0.8,
  knitted: 0.8,
  woven: 0.35,
  frozen: 0.75,
  surf: 1,
  stripes: 1,
  battens: 0.7,
  canes: 0.9,
  grainy: 0.7,
  meadow: 0.5,
  dunes: 0.5,
  earth: 0.6,
  drift: 0.35
}

export const strokeOf = (name: string): [layer: number, power: number] => {
  const layer = page.names.indexOf(name)
  return layer < 0 ? [0, 0] : [layer, POWER[name] ?? 0.6]
}

export async function loadStrokes(anisotropy: number): Promise<THREE.Texture> {
  const image = await readPixels('tex/strokes.webp').catch(() => null)
  if (!image) return solid(128, 128, 128)
  const { side, columns, names } = page
  const data = new Uint8Array(side * side * names.length)
  for (let layer = 0, to = 0; layer < names.length; layer++) {
    const left = (layer % columns) * side
    const top = Math.floor(layer / columns) * side
    for (let y = 0; y < side; y++) {
      let from = ((top + y) * image.width + left) * 4
      for (let x = 0; x < side; x++, from += 4) data[to++] = image.data[from]
    }
  }
  const sheet = new THREE.DataArrayTexture(data, side, side, names.length)
  sheet.format = THREE.RedFormat
  sheet.colorSpace = THREE.NoColorSpace
  sheet.wrapS = sheet.wrapT = THREE.RepeatWrapping
  sheet.minFilter = THREE.LinearMipmapLinearFilter
  sheet.magFilter = THREE.LinearFilter
  sheet.generateMipmaps = true
  sheet.anisotropy = anisotropy
  sheet.needsUpdate = true
  spend(sheet)
  return sheet as unknown as THREE.Texture
}
