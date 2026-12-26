import * as THREE from 'three/webgpu'
import { CORNERS, boneOf } from './bones.ts'
import { Mason, type Model } from './model.ts'
import type { Rig } from './rig.ts'

const LISTS: Record<string, string[]> = {
  hood: ['hood'],
  door_l: ['door_l', 'stripe_door_l', 'seal_door_l', 'handle_l', 'mirror_l', 'mirror_face_l'],
  door_r: ['door_r', 'stripe_door_r', 'seal_door_r', 'handle_r', 'mirror_r', 'mirror_face_r'],
  roof: ['roof', 'rack', 'bar', 'lens_bar', 'lens_stop'],
  bumper: ['bumper'],
  spare: ['carrier', 'cover', 'cover_mark'],
  wheel: ['tyre', 'tread', 'rim', 'rim_well', 'rim_back', 'cap', 'bolts']
}
const BONE: Record<string, string> = { hood: 'hood', door_l: 'door_l', door_r: 'door_r', roof: 'roof', bumper: 'bumper', spare: 'spare' }

export interface Piece {
  name: string
  mesh: THREE.Mesh
  half: THREE.Vector3
  bone: number
}

export const makePieces = (model: Model, material: THREE.Material): Piece[] => {
  const make = (name: string, list: string[], bone: number): Piece => {
    const mason = new Mason()
    for (const part of list) mason.lay(model.pick(part), { bone: 0 })
    const geometry = mason.build()
    geometry.deleteAttribute('skinIndex')
    geometry.deleteAttribute('skinWeight')
    geometry.computeBoundingBox()
    const home = geometry.boundingBox!.getCenter(new THREE.Vector3())
    const half = geometry.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5)
    geometry.translate(-home.x, -home.y, -home.z)
    geometry.computeBoundingSphere()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.home = home
    return { name, mesh, half, bone }
  }
  const whole = Object.keys(BONE).map((name) => make(name, LISTS[name], boneOf(BONE[name])))
  const wheel = make('wheel', LISTS.wheel, 0)
  const wheels = CORNERS.map((corner): Piece => {
    const mesh = new THREE.Mesh(wheel.mesh.geometry, material)
    mesh.name = `wheel_${corner}`
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.home = wheel.mesh.userData.home
    return { name: mesh.name, mesh, half: wheel.half, bone: boneOf(`wheel_${corner}`) }
  })
  return [...whole, ...wheels]
}

const matrix = new THREE.Matrix4()
const shift = new THREE.Matrix4()

export const posePiece = ({ mesh, bone }: Piece, rig: Rig, world: THREE.Matrix4) => {
  const { x, y, z } = mesh.userData.home as THREE.Vector3
  matrix.multiplyMatrices(world, rig.read(bone, shift)).multiply(shift.makeTranslation(x, y, z))
  matrix.decompose(mesh.position, mesh.quaternion, mesh.scale)
  mesh.updateMatrixWorld()
}
