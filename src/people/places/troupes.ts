import { TAU } from '../mind/dice.ts'
import type { Flat, Point, PoseId } from '../types.ts'
import { ahead, toward } from './scout.ts'
import { circle, type Stage } from './stage.ts'

export interface Troupe {
  room: number
  size: number
  play(stage: Stage, x: number, z: number, face: number, view?: Point): void
}

const ring = (stage: Stage, x: number, z: number, radius: number, poses: readonly PoseId[], turn: number, extra = {}) => {
  for (const [i, [px, pz]] of circle(x, z, radius, poses.length, turn).entries()) stage.put(px, pz, toward(px, pz, x, z), poses[i], extra)
}

const row = (stage: Stage, x: number, z: number, face: number, poses: readonly PoseId[], gap: number, bow: number, extra = {}) => {
  const middle = (poses.length - 1) / 2
  for (const [i, pose] of poses.entries()) {
    const side = (i - middle) * gap
    const turn = middle ? ((i - middle) / middle) * bow : 0
    const deep = middle ? Math.abs((i - middle) / middle) * bow * gap : 0
    stage.put(x + Math.cos(face) * side - Math.sin(face) * deep, z - Math.sin(face) * side - Math.cos(face) * deep, face + turn, pose, extra)
  }
}

const pairOf = (first: PoseId, second: PoseId): Troupe => ({
  room: 1,
  size: 2,
  play(stage, x, z, face) {
    ring(stage, x, z, 0.52, [first, second], face + Math.PI / 2 + stage.between(-0.45, 0.45))
  }
})

export const duo = pairOf('talk', 'listen')

export const trio: Troupe = {
  room: 1.3,
  size: 3,
  play(stage, x, z, face) {
    ring(stage, x, z, 0.78, ['talk', 'listen', 'idle'], face + Math.PI + stage.between(-0.3, 0.3))
  }
}

export const family: Troupe = {
  room: 1.3,
  size: 3,
  play(stage, x, z, face) {
    row(stage, x, z, face, ['wave', 'wave', 'idle'], 0.8, 0.3)
  }
}

export const greeter: Troupe = {
  room: 0.8,
  size: 2,
  play(stage, x, z, face) {
    const [px, pz] = ahead(x, z, face, 0.45)
    stage.put(px, pz, face, 'wave', { age: 'child' })
    stage.put(x + Math.cos(face) * 0.75, z - Math.sin(face) * 0.75, face + 0.25, 'wave')
  }
}

export const dancers: Troupe = {
  room: 2.1,
  size: 5,
  play(stage, x, z, face) {
    ring(stage, x, z, 1.45, ['dance', 'dance', 'clap', 'dance', 'dance'], face + TAU / 10 + Math.PI / 5)
  }
}

export const jammers: Troupe = {
  room: 1.5,
  size: 3,
  play(stage, x, z, face) {
    row(stage, x, z, face, ['dance', 'dance', 'dance'], 1.15, 0.35)
  }
}

export const portrait: Troupe = {
  room: 1.8,
  size: 2,
  play(stage, x, z, face) {
    const a = face + Math.PI / 2 + stage.between(-0.5, 0.5)
    const far = 1.55
    const [px, pz] = [x + Math.sin(a) * far, z + Math.cos(a) * far]
    const [qx, qz] = [x - Math.sin(a) * far, z - Math.cos(a) * far]
    const view = stage.view(qx, qz, 1.2)
    stage.put(px, pz, toward(px, pz, qx, qz), 'photo', { view })
    stage.put(qx, qz, toward(qx, qz, px, pz), stage.chance(0.5) ? 'wave' : 'cheer', { view: stage.view(px, pz, 1.3) })
  }
}

export const readers: Troupe = {
  room: 1.1,
  size: 2,
  play(stage, x, z, face, view) {
    row(stage, x, z, face, ['map', 'watch'], 0.85, 0.35, view ? { view } : {})
  }
}

export const singers: Troupe = {
  room: 1.6,
  size: 4,
  play(stage, x, z, face) {
    row(stage, x, z, face, ['sing', 'sing', 'sing', 'sing'], 0.78, 0.5)
  }
}

export const gym: Troupe = {
  room: 2,
  size: 4,
  play(stage, x, z, face) {
    const [px, pz] = ahead(x, z, face, 1.3)
    stage.put(px, pz, face + Math.PI, 'train')
    const [qx, qz] = ahead(x, z, face, -0.8)
    row(stage, qx, qz, face, ['train', 'train', 'train'], 1.3, 0.25)
  }
}

export const kickers: Troupe = {
  room: 3.1,
  size: 3,
  play(stage, x, z, face) {
    stage.play('kick', [x, z], circle(0, 0, 2.7, 3, face + stage.between(-0.4, 0.4)), { young: true })
  }
}

export const catchers: Troupe = {
  room: 3,
  size: 3,
  play(stage, x, z, face) {
    stage.play('catch', [x, z], circle(0, 0, 2.6, 3, face + stage.between(-0.4, 0.4)))
  }
}

export const snowballs: Troupe = {
  room: 4.2,
  size: 4,
  play(stage, x, z, face) {
    const turned = (a: number, b: number): Flat => [Math.cos(face) * a + Math.sin(face) * b, Math.cos(face) * b - Math.sin(face) * a]
    stage.play('snow', [x, z], [turned(-3.4, -1.6), turned(-3.1, 1.9), turned(3.2, 1.7), turned(3.4, -1.7)], { young: true })
  }
}

export const skippers: Troupe = {
  room: 4.6,
  size: 3,
  play(stage, x, z, face) {
    stage.walk(circle(x, z, 3.7, 16, face), 3, { pace: 'skip' })
  }
}

export const resters: Troupe = {
  room: 1.5,
  size: 2,
  play(stage, x, z, face, view) {
    row(stage, x, z, face, ['sitGround', 'sitGround'], 1.1, 0.35, view ? { view } : {})
  }
}

export const loner = (pose: PoseId): Troupe => ({
  room: 0.5,
  size: 1,
  play(stage, x, z, face, view) {
    stage.put(x, z, face, pose, view ? { view } : {})
  }
})
