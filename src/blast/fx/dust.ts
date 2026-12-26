import * as THREE from 'three/webgpu'
import { exp, max, positionLocal, smoothstep, varyingProperty, vec3 } from '../../weather/tsl'
import { moving } from '../../weather/air'
import { shy } from '../../weather/puffy'
import { painted } from '../../core/paint'
import { lumps } from './fire'
import { Swarm, ageOf, aliveAt, clock, drifted, traits } from './swarm'

export function makeDust(count: number) {
  const material: any = painted({ rough: 0.95 })
  const dye = varyingProperty('vec3', 'dustDye') as any
  const place = (time: any) => {
    const { form, tint } = traits()
    const age = ageOf(time).toVar()
    const size = form.x.mul(exp(age.mul(-9)).oneMinus()).mul(smoothstep(1, 0.42, age)).mul(aliveAt(age)).toVar()
    const at = drifted(time).toVar()
    at.y.assign(max(at.y, form.w.add(size.mul(0.42))))
    const bulge = lumps((positionLocal as any).mul(1.35).add(tint.w.mul(23))).sub(0.5).mul(0.3).add(1)
    return at.add((positionLocal as any).mul(size).mul(bulge).mul(shy(at, size)))
  }
  material.positionNode = moving(
    () => {
      const { tint } = traits()
      dye.assign(tint.rgb.mul((positionLocal as any).y.mul(0.1).add(0.95)))
      return place(clock.now)
    },
    () => place(clock.past)
  )
  material.colorNode = vec3(dye)
  const swarm = new Swarm('dust', new THREE.SphereGeometry(1, 14, 9), material, count)
  swarm.mesh.receiveShadow = true
  return swarm
}
