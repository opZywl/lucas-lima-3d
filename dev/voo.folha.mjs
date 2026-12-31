import './dragoes.hook.mjs'

globalThis.self ??= globalThis
const { Group, PerspectiveCamera } = await import('three/webgpu')
const { Canvas, MOODS, assets, paintFlock, sheet } = await import('./dragoes.raster.mjs')
const { Part, Stage } = await import('../src/skies/draw/stage.ts')
const { Crew, Guest } = await import('../src/skies/draw/crew.ts')
const { BROOM, cloak } = await import('../src/skies/draw/tones.ts')
const { Owl, owlBones } = await import('../src/skies/owls/owl.ts')
const { Rider, riderBones } = await import('../src/skies/brooms/rider.ts')
const { Mode } = await import('../src/wings/birds/bird.ts')
const { attitude } = await import('../src/wings/math.ts')
const { readFolk } = await import('../src/people/draw/folk.ts')
const { FACE_AT, PLACE_AT, TONES_AT } = await import('../src/people/draw/board.ts')

const folk = readFolk(await assets.json('people/folk.json'), await assets.binary('people/folk.bin'))
const p = new Float32Array(9)
const n = new Float32Array(9)
const ao = new Float32Array(3)
const EYES = [-1, 1].flatMap((side) => Array.from({ length: 8 }, (_, i) => [0, i, i + 1].map((k, c) => {
  const a = (k * Math.PI) / 4
  return c ? [side * 0.081 + Math.cos(a) * 0.036, 1.416 + Math.sin(a) * 0.052, -0.226] : [side * 0.081, 1.416, -0.23]
})))

const paintFolk = (canvas, crew, runs) => {
  const { data } = crew.crowd.board
  const { parts, unit } = folk.meta
  let count = 0
  for (const [row, level, kit, many] of runs) {
    const mask = new Set(kit.subarray(0, many))
    const { packed, normal, color, joints, weights, info, index } = folk.levels[level]
    const start = crew.crowd.board.start(row)
    const at = start + PLACE_AT * 4
    const hat = data[at + 5]
    const apply = (rest, bones, shares, o, nx, ny, nz) => {
      const m = new Float64Array(12)
      let all = 0
      bones.forEach((bone, k) => {
        if (!shares[k]) return
        all += shares[k]
        for (let j = 0; j < 12; j++) m[j] += data[start + bone * 12 + j] * shares[k]
      })
      for (let j = 0; j < 12; j++) m[j] /= all
      for (let r = 0; r < 3; r++) {
        p[o + r] = data[at + r] + m[r * 4] * rest[0] + m[r * 4 + 1] * rest[1] + m[r * 4 + 2] * rest[2] + m[r * 4 + 3]
        n[o + r] = m[r * 4] * nx + m[r * 4 + 1] * ny + m[r * 4 + 2] * nz
      }
    }
    for (let t = 0; t < index.length; t += 3) {
      if (!mask.has(info[index[t] * 4])) continue
      count++
      let tone = [0, 0, 0]
      for (let c = 0; c < 3; c++) {
        const v = index[t + c]
        const o = v * 4
        const k = 1 - (info[o + 2] / 255) * hat
        const rest = [(packed[o] / unit) * k, 1.415 + (packed[o + 1] / unit - 1.415) * k, (packed[o + 2] / unit) * k]
        apply(rest, [...joints.subarray(o, o + 4)], [...weights.subarray(o, o + 4)], c * 3, normal[o], normal[o + 1], normal[o + 2])
        ao[c] = color[o + 3] / 255
        const z = start + (TONES_AT + info[o + 1]) * 4
        tone = tone.map((sum, i) => sum + (data[z + i] * color[o + i]) / 255 / 3)
      }
      canvas.triangle(p, n, tone, ao, 0, 1)
    }
    const open = data[start + FACE_AT * 4]
    for (const spots of EYES) {
      ao.fill(1)
      spots.forEach((rest, c) => apply([rest[0], 1.416 + (rest[1] - 1.416) * Math.max(0.12, open), rest[2]], [3], [1], c * 3, 0, 0, -1))
      canvas.triangle(p, n, [0.02, 0.012, 0.04], ao, 0, 1)
    }
    void parts
  }
  return count
}

export async function studio(tier = 'high') {
  const camera = new PerspectiveCamera(45, 1, 0.1, 4000)
  const parent = new Group()
  const ctx = { assets, camera, quality: { tier }, car: { position: { x: 0, y: -900, z: 0 } } }
  const stage = await Stage.open(ctx, parent)
  const crew = await Crew.open(ctx, parent, null)
  const runs = []
  const folks = []
  const push = stage.flock.push.bind(stage.flock)
  stage.flock.push = (row, run) => {
    if (run[1]) runs.push([row, run])
    push(row, run)
  }
  const begin = stage.begin.bind(stage)
  stage.begin = () => {
    runs.length = 0
    begin()
  }
  const crowd = crew.crowd.push.bind(crew.crowd)
  crew.crowd.push = (row, level, kit, count) => {
    folks.push([row, level, kit, count])
    crowd(row, level, kit, count)
  }
  const start = crew.begin.bind(crew)
  crew.begin = () => {
    folks.length = 0
    start()
  }
  const shot = async (eye, at, fov, paint, size = [360, 360], mood = MOODS.noite, close = null, dt = 1 / 60, extra = null) => {
    camera.position.set(...eye)
    camera.fov = fov
    camera.aspect = size[0] / size[1]
    camera.updateProjectionMatrix()
    camera.lookAt(...at)
    camera.updateMatrixWorld(true)
    if (close) camera.position.set(...close)
    stage.begin()
    crew.begin()
    paint(stage, crew, dt)
    crew.end()
    stage.end()
    const canvas = new Canvas(size[0] * 2, size[1] * 2, mood)
    canvas.sea = null
    canvas.look(eye, at, fov)
    extra?.(canvas)
    const count = paintFlock(canvas, { stage, runs }) + paintFolk(canvas, crew, folks)
    return { image: await canvas.image(0.5), count }
  }
  return { stage, crew, runs, camera, shot }
}

export { BROOM, Canvas, Guest, MOODS, Mode, Owl, Part, Rider, attitude, cloak, owlBones, riderBones, sheet }
