import { BoxGeometry, Group, Mesh, MeshStandardNodeMaterial } from 'three/webgpu'
import { installPaint } from '../src/core/paint.ts'
import { dyed } from '../src/life/data/coats.ts'
import { Board, LOOKS_AT, PLACE_AT, SPIN_AT } from '../src/life/draw/board.ts'
import { Flock } from '../src/life/draw/flock.ts'
import { openZoo, type Beast } from '../src/life/draw/zoo.ts'
import { TRAITS } from '../src/life/mind/traits.ts'
import { Body } from '../src/life/skin/body.ts'
import type { Clip } from '../src/life/skin/clip.ts'
import { allClips } from '../src/life/skin/clips.ts'
import { Puppet } from '../src/life/skin/puppet.ts'
import { Rig } from '../src/life/skin/rig.ts'
import type { SpeciesId } from '../src/life/types.ts'
import { createStage } from './stage.ts'

const query = new URLSearchParams(location.search)
const number = (name: string, fallback: number) => Number(query.get(name) ?? fallback)
installPaint()
const stage = await createStage({ eye: [3, 1.4, -4], at: [0, 0.4, 0], fov: number('fov', 32) })
const root = new Group()
stage.scene.add(root)
if (query.has('film')) stage.floor.visible = false
const who = (query.get('who') ?? 'capybara').split(',') as SpeciesId[]
const wanted = (query.get('clip') ?? 'idle').split(',')
const film = number('film', 0)
const gap = number('gap', 1.9)
const rows = number('rows', 1.9)
const yaw = (number('yaw', 0) * Math.PI) / 180
const level = query.get('far') === '1' ? 1 : 0
const line = query.get('line') === '1'
const crown = query.get('crown') === '1'
const zoo = await openZoo(stage.assets)
const board = new Board(160)
const flock = new Flock(zoo, board, root, true, 24000)
const actors: { beast: Beast; puppet: Puppet; clip: Clip; row: number; x: number; y: number; z: number; phase: number; frozen: boolean; scale: number }[] = []

const widths = who.map((id) => Math.max(0.6, (zoo.meta.species[id].box[5] - zoo.meta.species[id].box[2]) * TRAITS[id].size * 0.62 + 0.35))
let cursor = -widths.reduce((sum, wide) => sum + wide, 0) / 2
for (const [w, id] of who.entries()) {
  const beast = zoo.meta.species[id]
  const rig = new Rig(id, beast)
  cursor += widths[w]
  const middle = cursor - widths[w] / 2
  const clips = allClips(new Body(rig))
  console.log(id, [...clips.keys()].join(' '))
  const puppet = new Puppet(rig)
  const list = wanted[0] === 'all' ? [...clips.keys()] : wanted
  list.forEach((name, c) => {
    const clip = clips.get(name) ?? clips.get('idle')!
    const count = film || 1
    const floor = (who.length * list.length - 1 - c - w * list.length) * rows
    for (let f = 0; f < count; f++) {
      const x = line ? middle : film ? (f - (count - 1) / 2) * gap : (c - (list.length - 1) / 2) * gap
      actors.push({ beast, puppet, clip, row: board.take(dyed(id, number('coat', 0), [1, 1, 1], query.get('snow') === '1', () => 0)), x, y: film ? floor : number('lift', 0), z: film || line ? 0 : w * rows, phase: film ? f / count : 0, frozen: film > 0, scale: TRAITS[id].size })
    }
    if (!film) return
    const plank = new Mesh(new BoxGeometry(gap * count + 1, 0.02, 1.4), new MeshStandardNodeMaterial({ color: 0x9fcf72, roughness: 1 }))
    plank.position.set(0, floor - 0.011, 0)
    plank.receiveShadow = true
    stage.scene.add(plank)
  })
}

let time = number('from', 0)
stage.onFrame((frame) => {
  time += frame.dt
  flock.begin()
  for (const { beast, puppet, clip, row, x, y, z, phase, frozen, scale } of actors) {
    puppet.play(clip, frozen ? phase : time / clip.seconds)
    const lid = puppet.rig.lids[0].bone * 4
    const start = board.start(row)
    puppet.solve(board.data, start)
    board.data.set([x, y, z, scale], start + PLACE_AT * 4)
    board.data.set([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], start + SPIN_AT * 4)
    board.data.set([Math.max(number('blink', 0), Math.min(1, (puppet.q[lid] * 2) / puppet.q[lid + 3])), number('water', -1e5), number('wet', 0), 1], start + LOOKS_AT * 4)
    flock.push(row, beast.parts.body[level])
    flock.push(row, beast.parts[crown ? 'crown' : 'plain'][level])
  }
  board.flush()
  flock.end()
})
await stage.start()
