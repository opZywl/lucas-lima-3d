import { AnalyticLightNode, Light } from 'three/webgpu'
import { clamp, mix, normalWorld, positionWorld, smoothstep, vec3 } from 'three/tsl'
import { uLamp } from '../core/uniforms'
import type { WorldMaps } from '../terrain/maps'

class LampLightNode extends (AnalyticLightNode as any) {
  static get type() {
    return 'LampLightNode'
  }

  setup(builder: any) {
    const maps = this.light.maps as WorldMaps | null
    if (!maps || builder.material.userData?.baked) return
    const facing = smoothstep(-1, 1, normalWorld.y).mul(0.5).add(0.5)
    const pool = maps.lamps(positionWorld).mul(facing).mul(uLamp).toVar()
    builder.context.irradiance.addAssign(pool.mul(mix(vec3(1.9, 1.35, 0.72), vec3(1), clamp(pool.r.sub(pool.b).mul(4), 0, 1))))
  }
}

export class LampLight extends Light {
  maps: WorldMaps | null = null
  readonly isLampLight = true

  constructor(maps: WorldMaps) {
    super(0xffffff, 1)
    this.maps = maps
  }
}

;(LampLight as any).registerNode(LampLightNode)
