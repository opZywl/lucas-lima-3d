import { Extra } from '../src/wings/draw/extra.ts'
import { Canvas, MOODS, openStudio, paintFlock, sheet } from './dragoes.raster.mjs'

const args = process.argv.slice(2)
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const kins = (args[0] ?? 'brasa').split(',')
const chosen = MOODS[flag('mood', 'dia')]
const mood = { ...chosen, sun: [-Math.abs(chosen.sun[0]), chosen.sun[1], -Math.abs(chosen.sun[2])] }
const pick = Number(flag('pick', 0))
const shut = Number(flag('shut', 0))
const zoom = Number(flag('zoom', 1))
const views = JSON.parse(flag('views', '[[-35,12,1],[-90,4,1],[180,20,1],[0,85,1],[-30,8,0.42],[-35,12,1,1]]'))
const [width, height] = flag('size', '480x360').split('x').map(Number)
const studio = await openStudio()
const { NIGHT, FUSE, LOOK, RIM } = await import('../src/wings/draw/signs.ts')
const { Face } = await import('../src/wings/beasts/breu/face.ts')
const { twist } = await import('../src/wings/draw/turn.ts')
const faces = JSON.parse(flag('faces', '[{}]'))
const face = new Face()
if (kins.includes('breu')) face.bind((name) => studio.stage.bones('breu', [name])[name])
const blank = { ...face }
let turn = 0
const dress = (extra) => {
  if (!extra.signs) return
  const s = extra.signs
  const { gaze = [0, 0, -1], ...rest } = faces[turn++ % faces.length]
  Object.assign(face, blank, rest)
  face.gaze.splice(0, 3, ...gaze)
  s.set([Number(flag('night', 0)), 1, 0, 0.3], NIGHT)
  s.set([Number(flag('fuse', 1.3)), 0.05, 0, 1], FUSE)
  s.set([1, 1, Number(flag('rim', 1)), 0], LOOK)
  s.set([Number(flag('far', 0)), 0, 0, 0], RIM)
  face.write(s)
}
const stand = JSON.parse(flag('bones', '{}'))
const wings = JSON.parse(flag('wings', '[[]]'))
let flap = 0
const posed = (kin) => (puppet) => {
  const wing = wings[flap++ % wings.length]
  wing.forEach(([x, y, z], i) => {
    for (const [side, s] of [['R', 1], ['L', -1]]) {
      const bone = puppet.rig.index(`wing${i + 1}${side}`)
      twist(puppet, bone, x, 0, 0)
      twist(puppet, bone, 0, y * s, 0)
      twist(puppet, bone, 0, 0, z * s)
    }
  })
  for (const [name, [x, y, z]] of Object.entries(stand)) twist(puppet, puppet.rig.index(name), x, y, z)
  if (kin === 'breu') face.pose(puppet)
}
const images = []
for (const kin of kins) {
  const { box } = studio.stage.casts.get(kin)
  const mid = [0, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2]
  const big = Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2
  const head = studio.stage.zoo.meta.species[kin].bones.find((bone) => bone[0] === 'head')?.slice(2) ?? mid
  for (const [yaw, pitch, close, far] of views) {
    const canvas = new Canvas(width * 2, height * 2, mood)
    canvas.sea = null
    const at = close < 0.7 ? head : mid
    const away = (big * 1.75 * close) / zoom
    const a = (yaw * Math.PI) / 180
    const e = (pitch * Math.PI) / 180
    const eye = [at[0] + Math.sin(a) * Math.cos(e) * away, at[1] + Math.sin(e) * away, at[2] - Math.cos(a) * Math.cos(e) * away]
    canvas.look(eye, at, 40)
    studio.camera.position.set(...(far ? [0, 0, 9000] : eye))
    const extra = new Extra(kin, pick, flag('crown') !== undefined)
    extra.shut = shut
    dress(extra)
    studio.stage.begin()
    studio.stage.sight.sees = () => true
    if (far) {
      const cast = studio.stage.casts.get(kin)
      studio.camera.position.set(...eye)
      studio.stage.draw(extra, 0, 0, 0, 1, 0, 0, 0, posed(kin))
      studio.runs.length = 0
      studio.runs.push([extra.row, cast.parts.body[1]])
    } else studio.stage.draw(extra, 0, 0, 0, 1, 0, 0, 0, posed(kin))
    const count = paintFlock(canvas, studio)
    if (far || images.length % views.length === 0) console.log(kin, far ? 'longe' : 'perto', count, 'triangulos')
    images.push(await canvas.image(0.5))
  }
}
if (args.includes('--shots')) {
  const scale = Number(flag('scale', 1))
  images.length = 0
  for (const [ex, ey, ez, tx, ty, tz, lens = 50] of JSON.parse(flag('shots'))) {
    const canvas = new Canvas(width * 2, height * 2, mood)
    canvas.sea = args.includes('--dry') ? null : 0
    canvas.look([ex, ey, ez], [tx, ty, tz], lens)
    studio.camera.position.set(ex, ey, ez)
    const extra = new Extra(kins[0], pick)
    extra.shut = shut
    dress(extra)
    studio.stage.begin()
    studio.stage.sight.sees = () => true
    studio.stage.draw(extra, 0, 0, 0, scale, 0, 0, 0, posed(kins[0]))
    paintFlock(canvas, studio)
    images.push(await canvas.image(0.5))
  }
}
await sheet(images, Math.min(views.length, Number(flag('cols', 3))), flag('out', 'notes/dragoes/modelo.jpg'))
