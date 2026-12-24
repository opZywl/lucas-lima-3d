import { AnalyticLightNode, Light } from 'three/webgpu'
import { normalWorld, positionWorld, smoothstep } from 'three/tsl'
import type { WorldMaps } from '../terrain/maps'

class LampLightNode extends (AnalyticLightNode as any) {
  static get type() {
    return 'LampLightNode'
  }

  setup(builder: any) {
    const maps = this.light.maps as WorldMaps | null
    if (!maps || !maps.lit || builder.material.userData?.baked) return
    const facing = smoothstep(-1, 1, normalWorld.y).mul(0.5).add(0.5)
    builder.context.irradiance.addAssign(maps.lamps(positionWorld).mul(facing))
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
