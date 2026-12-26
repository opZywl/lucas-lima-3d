import * as THREE from 'three/webgpu'
import { SPECS, type Materials } from '../core/materials'
import type { Batch } from './batch'
import { Corral } from './corral'

export async function rehearsal(materials: Materials) {
  const group = new THREE.Group()
  const box = new THREE.BoxGeometry(0.1, 0.1, 0.1)
  const names = Object.keys(SPECS)
  const plain = names.find((name) => !materials.special(name))!
  const scenes: [string[], boolean, boolean][] = [
    [[plain, ...names.filter((name) => materials.special(name))], false, false],
    [[plain], false, true],
    [[plain], true, false],
    [[plain], true, true]
  ]
  for (const [cast, fine, snowy] of scenes) {
    const corral = new Corral(materials)
    corral.seat('box', corral.cast('box', cast.map((name) => ({ geometry: box, name }))), [{ matrix: new THREE.Matrix4() }])
    for (const batch of await corral.close('rehearsal', { fine, snowy })) group.add(batch as Batch as unknown as THREE.Object3D)
  }
  return group
}
