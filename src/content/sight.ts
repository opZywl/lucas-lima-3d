import * as THREE from 'three/webgpu'

const joint = new THREE.Matrix4()
const wide = new THREE.Sphere()

export class Sight {
  readonly eye = new THREE.Vector3()
  readonly #frustum = new THREE.Frustum()

  aim(camera: THREE.PerspectiveCamera) {
    camera.updateMatrixWorld()
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    joint.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.#frustum.setFromProjectionMatrix(joint)
  }

  gap(sphere: THREE.Sphere) {
    return Math.max(0, this.eye.distanceTo(sphere.center) - sphere.radius)
  }

  sees(sphere: THREE.Sphere, slack: number) {
    wide.center.copy(sphere.center)
    wide.radius = sphere.radius + slack
    return this.#frustum.intersectsSphere(wide)
  }
}
