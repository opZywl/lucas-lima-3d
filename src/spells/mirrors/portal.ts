import { Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import { sharedArray } from '../../core/uniforms.ts'
import type { Pane } from './pane.ts'

const { cameraPosition, exp, float, mix, select, vec2, vec3 } = tsl as any

const ROOM = 0.84
const FRONT = 0.05
const LAYER = 0.026
const FAR = 7

export const depthOf = (behind: number, deep: number) => {
  const room = deep * ROOM
  return room > 0 ? room * (1 - Math.exp(-behind / room)) : LAYER * Math.min(1, Math.max(0, behind / FAR)) - FRONT
}

export class Portal {
  #at: any
  #way: any

  constructor(panes: readonly Pane[]) {
    this.#at = sharedArray(panes.map(({ at, deep }) => new Vector4(at[0], at[1], at[2], deep * ROOM)))
    this.#way = sharedArray(panes.map(({ nx, nz, wide, tall }) => new Vector4(nx, nz, wide / 2, tall)))
  }

  #view(index: any) {
    const at = this.#at.element(index).toVar()
    const way = this.#way.element(index).toVar()
    const eye = cameraPosition.xz.sub(at.xz).dot(way.xy).max(0.3).toVar()
    return { at, way, eye }
  }

  squeeze(point: any, index: any) {
    const { at, way, eye } = this.#view(index)
    const behind = point.xz.sub(at.xz).dot(way.xy).negate().toVar()
    const { w: room } = at
    const stage = room.max(0.01).mul(exp(behind.negate().div(room.max(0.01))).oneMinus())
    const sheet = behind.div(FAR).clamp(0, 1).mul(LAYER).sub(FRONT)
    const big = room.greaterThan(0.01)
    const share = eye.add(select(big, stage, sheet)).div(eye.add(behind).max(0.2)).toVar()
    const level = select(big, at.y, cameraPosition.y)
    const flat = mix(cameraPosition.xz, point.xz, share)
    return vec3(flat.x, mix(level, point.y, share), flat.y)
  }

  through(spot: any, index: any) {
    const { at, way, eye } = this.#view(index)
    const behind = spot.xz.sub(at.xz).dot(way.xy).negate()
    const hit = mix(cameraPosition, spot, eye.div(eye.add(behind).max(0.05))).toVar()
    const aside = hit.xz.sub(at.xz).dot(vec2(way.y, way.x.negate())).abs()
    const high = hit.y.sub(at.y)
    return aside.lessThan(way.z).and(high.greaterThan(float(-0.02))).and(high.lessThan(way.w))
  }
}
