import { openRig, Robot, toHead, local, DT } from './santuario.rig.ts'
const rig = await openRig()
await rig.ready()
const { giant } = rig.sanctuary
const nap = () => new Promise((d) => setTimeout(d, 0))
const route = toHead(rig.sanctuary.plan.way)
const robot = new Robot(rig, { route, top: 13 })
rig.put(118, 0.6, 5, Math.PI / 2, 6)
for (let i = 0; i < 60 * 60; i++) {
  if (robot.at > robot.length - 3) { rig.input({ brake: Math.abs(rig.state.speed) > 0.5 ? 1 : 0, handbrake: 1 }); if (Math.abs(rig.state.speed) < 0.3) { console.log('na testa em', (i / 60).toFixed(1), 's', local(rig.state.position).map((v) => v.toFixed(2)).join(), 'a bordo', giant.aboard, 'pior parada', robot.worst.toFixed(1)); break } }
  else robot.drive()
  rig.step()
  if (i % 200 === 0) await nap()
}
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const random = dice(4242)
let lostRuns = 0
for (let run = 0; run < 10; run++) {
  const spin = random() * Math.PI * 2
  const [x, z] = [52.5 + (random() - 0.5) * 8, -7 + (random() - 0.5) * 8]
  if (run) {
    rig.put(20, 0.4, 2, 1.5)
    for (let i = 0; i < 3600 && giant.act !== 'sleep'; i++) rig.step()
    rig.put(x, 19, z, spin)
  }
  for (let i = 0; i < 90; i++) { rig.input({ handbrake: run % 2 ? 0 : 1 }); rig.step() }
  const spin0 = local(rig.state.position)
  const l0 = [...giant.spine.back(...spin0, [0, 0, 0])]
  rig.events.emit('horn')
  let worst = 0, top = 0, lost = false, jolt = 0, last = rig.state.velocity.clone(), t = 0, tilt = 1
  const began = giant.act
  for (let i = 0; i < 60 * 60; i++) {
    rig.input(run % 3 === 2 ? { steer: Math.sin(i * 0.05) } : { handbrake: run % 2 ? 0 : 1 })
    rig.step()
    const at = local(rig.state.position)
    const l = giant.spine.back(...at, [0, 0, 0])
    worst = Math.max(worst, Math.hypot(l[0] - l0[0], l[1] - l0[1], l[2] - l0[2]))
    top = Math.max(top, at[1])
    jolt = Math.max(jolt, rig.state.velocity.distanceTo(last))
    last.copy(rig.state.velocity)
    const q = rig.state.quaternion
    tilt = Math.min(tilt, 1 - 2 * (q.x * q.x + q.z * q.z))
    t = i / 60
    if (!giant.aboard && giant.act !== 'sleep') { lost = true; console.log('  PERDIDO em', giant.act, giant.clock.toFixed(1), at.map((v) => v.toFixed(1)).join()); break }
    if (i > 60 && giant.act === 'sleep') break
    if (i % 200 === 0) await nap()
  }
  if (lost) lostRuns++
  console.log(`#${run} ${began}->${giant.act} ${t.toFixed(1)}s topo ${top.toFixed(1)}m escorregou ${worst.toFixed(2)}m solavanco ${jolt.toFixed(2)}m/s inclinou ${tilt.toFixed(3)} ${lost ? 'PERDIDO' : 'a salvo'}`)
}
console.log('perdidos', lostRuns)
process.exit(0)
