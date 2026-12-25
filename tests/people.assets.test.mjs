import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { CAST } from '../src/people/cast.ts'

globalThis.self ??= globalThis
const { Motion, ROWS, strideOf } = await import('../src/people/motion.ts')
const { WEAR } = await import('../src/people/look.ts')

const root = fileURLToPath(new URL('../public/assets/people/', import.meta.url))
const meta = JSON.parse(fs.readFileSync(path.join(root, 'clips.json'), 'utf8'))
const raw = fs.readFileSync(path.join(root, 'clips.bin'))
const motion = new Motion(meta, new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)))
const RIGS = ['man', 'woman', 'boy', 'girl']
const STEPS = ['stroll', 'walk', 'brisk', 'run']
const COUNT = meta.bones.length

const reader = (id) => {
  const rig = motion.rig(id)
  const { data, width } = rig.texture.image
  const place = meta.rigs[id].place
  const base = (row) => ((row % ROWS) * width + Math.floor(row / ROWS) * strideOf(COUNT)) * 4
  const point = (row, bone, p) => {
    const at = base(row) + bone * 12
    return [0, 1, 2].map((k) => data[at + k * 4] * p[0] + data[at + k * 4 + 1] * p[1] + data[at + k * 4 + 2] * p[2] + data[at + k * 4 + 3])
  }
  const soles = ['L', 'R'].map((side) => {
    const foot = meta.bones.indexOf(`foot${side}`)
    const toe = meta.bones.indexOf(`toe${side}`)
    return [
      [foot, [place[foot * 3], 0, place[foot * 3 + 2] + 0.045]],
      [foot, [place[toe * 3], 0, place[toe * 3 + 2]]],
      [toe, [place[toe * 3] + Math.sign(place[toe * 3]) * 0.02, 0, place[toe * 3 + 2] - 0.07]]
    ]
  })
  return { rig, data, base, point, soles }
}

test('clipes completos e coerentes com o arquivo binario', () => {
  assert.equal(COUNT, 34)
  assert.deepEqual(Object.keys(meta.rigs).sort(), [...RIGS].sort())
  const names = (set) => meta.clips.filter((c) => c.set === set).map((c) => c.name)
  assert.deepEqual(names('m'), names('f'))
  assert.equal(names('m').length, 26)
  let at = 0
  for (const c of meta.clips) {
    assert.equal(c.at, at)
    at += c.frames * (6 + COUNT * 6)
  }
  assert.equal(at, raw.byteLength)
  for (const id of RIGS) {
    const { data } = motion.rig(id).texture.image
    for (let i = 0; i < data.length; i += 7) assert.ok(Number.isFinite(data[i]))
  }
})

test('pe plantado nao escorrega na velocidade natural de cada clipe', () => {
  for (const id of RIGS) {
    const { rig, point, soles } = reader(id)
    for (const name of STEPS) {
      const c = rig.clips.get(name)
      assert.ok(c.speed > 0.4 && c.speed < 3.6, `${id} ${name} ${c.speed}`)
      for (const marks of soles) {
        const at = (m, f) => {
          const v = point(c.row + (f % c.frames), marks[m][0], marks[m][1])
          v[2] -= (c.speed * f) / c.fps
          return v
        }
        const pace = Array.from({ length: c.frames }, (_, f) => {
          let best = 9
          for (let m = 0; m < 3; m++) {
            const a = at(m, f)
            const b = at(m, f + 1)
            if (a[1] < 0.035) best = Math.min(best, Math.hypot(b[0] - a[0], b[2] - a[2]) * c.fps)
          }
          return best
        })
        let start = 0
        let size = 0
        for (let s = 0; s < c.frames; s++) {
          let n = 0
          while (n < c.frames && pace[(s + n) % c.frames] < 0.6) n++
          if (n > size) [start, size] = [s, n]
        }
        assert.ok(size / c.frames > (name === 'run' ? 0.2 : 0.5), `${id} ${name} apoio curto ${size}/${c.frames}`)
        const a = at(1, start + Math.round(size * 0.2))
        const b = at(1, start + Math.round(size * 0.7))
        const drift = Math.hypot(b[0] - a[0], b[2] - a[2])
        assert.ok(drift < 0.02, `${id} ${name} escorrega ${(drift * 100).toFixed(1)} cm`)
      }
    }
  }
})

test('quem esta de pe encosta no chao sem afundar', () => {
  for (const id of RIGS) {
    const { rig, point, soles } = reader(id)
    for (const c of rig.clips.values()) {
      if (['lie', 'sitGround', 'sit', 'sitCross', 'sitLean', 'run', 'cheer', 'dance', 'skate', 'startle', 'signal'].includes(c.name)) continue
      for (let f = 0; f < c.frames; f++) {
        const low = Math.min(...soles.flat().map(([bone, p]) => point(c.row + f, bone, p)[1]))
        assert.ok(low > -0.016 && low < 0.02, `${id} ${c.name} quadro ${f}: ${low}`)
      }
    }
  }
})

test('lacos fecham sem salto', () => {
  const turn = (data, a, b) => {
    let dot = 0
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) dot += data[a + k * 4 + j] * data[b + k * 4 + j]
    return Math.acos(Math.min(1, Math.max(-1, (dot - 1) / 2)))
  }
  for (const id of RIGS) {
    const { rig, data, base } = reader(id)
    for (const c of rig.clips.values()) {
      if (!c.loop) continue
      const steps = Array.from({ length: c.frames }, (_, f) => {
        let most = 0
        for (let i = 0; i < COUNT; i++) most = Math.max(most, turn(data, base(c.row + f) + i * 12, base(c.row + ((f + 1) % c.frames)) + i * 12))
        return most * c.fps
      })
      const seam = steps.pop()
      assert.ok(seam < Math.max(1.8, Math.max(...steps) * 1.1), `${id} ${c.name}: emenda ${seam.toFixed(2)} rad/s, maximo ${Math.max(...steps).toFixed(2)}`)
    }
  }
})

const glb = (file) => {
  const bytes = fs.readFileSync(file)
  assert.equal(bytes.readUInt32LE(0), 0x46546c67)
  const size = bytes.readUInt32LE(12)
  return { json: JSON.parse(bytes.subarray(20, 20 + size).toString()), bin: bytes.subarray(28 + size) }
}

test('cada pessoa tem tres niveis, um material e texturas no tamanho certo', () => {
  assert.equal(CAST.length, 14)
  assert.equal(CAST.filter((role) => role.child).length, 2)
  for (const role of CAST) {
    const { json, bin } = glb(path.join(root, `${role.id}.glb`))
    assert.equal(json.materials.length, 1, role.id)
    assert.deepEqual(json.nodes.map((n) => n.name).filter((n) => /^lod/.test(n)).sort(), ['lod0', 'lod1', 'lod2'])
    const triangles = json.nodes.filter((n) => /^lod/.test(n.name)).sort((a, b) => a.name.localeCompare(b.name)).map((n) => {
      const { attributes, indices } = json.meshes[n.mesh].primitives[0]
      assert.ok('_EXTRA' in attributes && 'JOINTS_0' in attributes && 'WEIGHTS_0' in attributes && !('WEIGHTS_1' in attributes))
      return json.accessors[indices].count / 3
    })
    assert.ok(triangles[0] < 12500 && triangles[1] < 4200 && triangles[2] < 1450, `${role.id} ${triangles}`)
    const sizes = json.images.map((image) => {
      const { byteOffset = 0 } = json.bufferViews[image.bufferView]
      assert.equal(image.mimeType, 'image/ktx2')
      return bin.readUInt32LE(byteOffset + 20)
    })
    assert.deepEqual(sizes.sort((a, b) => b - a), [1024, 512], role.id)
    for (const looks of Object.values(role.looks)) for (const outfit of looks) for (const kind of outfit.wear ?? []) assert.ok(kind in WEAR)
  }
})

test('pasta publica cabe em 12 MB e leva a licenca', () => {
  const files = fs.readdirSync(root)
  const total = files.reduce((sum, name) => sum + fs.statSync(path.join(root, name)).size, 0)
  assert.ok(total <= 12 * 1024 * 1024, `${(total / 1048576).toFixed(2)} MB`)
  assert.match(fs.readFileSync(path.join(root, 'LICENSE'), 'utf8'), /MIT License[\s\S]*Permission is hereby granted/)
  assert.deepEqual(files.filter((name) => name.endsWith('.glb')).sort(), CAST.map((role) => `${role.id}.glb`).sort())
})
