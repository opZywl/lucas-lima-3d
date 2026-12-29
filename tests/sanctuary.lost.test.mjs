import assert from 'node:assert/strict'
import test from 'node:test'
import { dice, nap, room } from '../dev/santuario.room.mjs'

const { DT, local } = await import('../dev/santuario.rig.ts')

const BORED = 8
const LEAVING = [{ brake: 1, steer: 1 }, { throttle: 1, steer: -1 }, { brake: 1, steer: -1 }, { throttle: 1, steer: 1 }]

test('dez pessoas dirigindo sem rumo la dentro, ninguem fica preso', async () => {
  const rig = await room()
  const { way } = rig.sanctuary.plan
  const starts = [[20, 0.4, 2], [way[12][0], way[12][1] + 1, way[12][2]], [way[50][0], way[50][1] + 1, way[50][2]], [way[75][0], way[75][1] + 1, way[75][2]], [way[100][0], way[100][1] + 1, way[100][2]], [-6, 0.4, -14], [-34, 38, 6], [0, 26, 0], [14, 0.4, 14], [34, 0.4, 13]]
  for (const [who, [x, y, z]] of starts.entries()) {
    const random = dice((who + 11) * 7919)
    rig.put(x, y, z, random() * 6.28, 3)
    let [wish, left, still, held, worst, where, low] = [{}, 0, 0, 0, 0, null, 99]
    let anchor = [x, y, z]
    for (let i = 0; i < 120 / DT; i++) {
      const at = local(rig.state.position)
      left -= DT
      still = Math.abs(rig.state.speed) < 0.8 ? still + DT : 0
      if (left < 0 || still > 1.1) {
        const k = random()
        const steer = random() < 0.3 ? 0 : random() * 2 - 1
        left = 0.6 + random() * 1.9
        wish = still > 1.1 ? (random() < 0.7 ? { brake: 1, steer: Math.sign(steer) } : { throttle: 1, steer: Math.sign(steer) }) : k < 0.68 ? { throttle: 1, steer } : k < 0.85 ? { throttle: 1, boost: true, steer: steer * 0.4 } : k < 0.95 ? { brake: 1, steer } : { throttle: 1, hop: 1, steer }
        still = 0
      }
      rig.input(held > BORED ? LEAVING[Math.floor((held - BORED) / 1.5) % 4] : wish)
      rig.step()
      low = Math.min(low, at[1])
      if (Math.hypot(at[0] - anchor[0], at[1] - anchor[1], at[2] - anchor[2]) > 3) {
        anchor = at
        held = 0
      } else if ((held += DT) > worst) [worst, where] = [held, at]
      if (Math.hypot(at[0], at[2]) > 120) {
        rig.put(66, 0.5, 6, Math.PI / 2, 8)
        anchor = [66, 0, 6]
        held = 0
      }
      if (i % 600 === 0) await nap()
    }
    assert.ok(worst < BORED * 2, `motorista ${who} ficou ${worst.toFixed(1)} s em ${where}`)
    assert.ok(low > -5, `motorista ${who} afundou ate ${low}`)
  }
})
