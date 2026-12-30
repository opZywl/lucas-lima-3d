import * as THREE from 'three/webgpu'
import { Fn, cameraPosition, dot, exp, float, length, max, mix, normalize, output, positionWorld, vec3, vec4 } from 'three/tsl'
import type { Sky } from '../sky/sky'
import { hold } from './held'
import { shared, uOrbDirection, uSunColor } from './uniforms'

export class Haze {
  readonly floor = shared(0)
  readonly node: any
  readonly #sky: Sky
  readonly #amount = shared(0.002)
  readonly #height = shared(60)
  readonly #tint = shared(new THREE.Vector3(1, 1, 1))
  readonly #glow = shared(0.3)

  constructor(sky: Sky) {
    this.#sky = sky
    this.node = (Fn as any)((builder: any) => {
      const ray = positionWorld.sub(cameraPosition).toVar()
      const distance = length(ray).toVar()
      const direction = ray.div(max(distance, 0.001)).toVar()
      const low = cameraPosition.y.sub(this.floor).max(0).div(this.#height)
      const climb = direction.y.mul(distance).div(this.#height).clamp(-8, 8).toVar()
      const steady = climb.abs().lessThan(0.01).select(float(0.01), climb).toVar()
      const spread = float(1).sub(exp(steady.negate())).div(steady)
      const amount = exp(low.negate()).mul(spread.max(0)).mul(distance).mul(this.#amount)
      const veil = float(1).sub(exp(amount.negate())).clamp(0, 0.985).toVar()
      const shown = output as any
      if (builder.material.blending === THREE.AdditiveBlending) return vec4(shown.rgb.mul(veil.oneMinus()), shown.a)
      const horizon = normalize(vec3(direction.x, max(direction.y, 0.015), direction.z))
      const facing = max(dot(direction, uOrbDirection), 0)
      const air = sky.radiance(horizon).mul(this.#tint as any).add((uSunColor as any).mul(facing.max(0).pow(9)).mul(this.#glow).mul(0.16))
      return vec4(hold(mix(shown.rgb, air, veil).toVar()), shown.a)
    })()
  }

  sync() {
    const { mood } = this.#sky
    this.#amount.value = mood.haze
    this.#height.value = mood.hazeHeight
    this.#tint.value.fromArray(mood.hazeTint)
    this.#glow.value = mood.glow
  }
}
