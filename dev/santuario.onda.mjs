import { openRig, local, DT } from './santuario.rig.ts'
const rig = await openRig()
await rig.ready()
const { giant } = rig.sanctuary
for (const [x, z] of [[96, -10], [30, 104], [-110, 60], [-160, 20]]) {
  rig.put(x, 0.5, z, Math.atan2(x, z))
  for (let i = 0; i < 120; i++) { rig.input({}); rig.step() }
  giant.act = 'sleep'
  giant.roar(90, 0)
  const line = []
  for (let i = 0; i < 60 * 9; i++) {
    rig.input({})
    rig.step()
    const at = local(rig.state.position)
    const q = rig.state.quaternion
    if (i % 20 === 0 && giant.rings[0].radius > Math.hypot(at[0], at[2]) - 14 && giant.rings[0].live && line.length < 9) line.push(`${(i / 60).toFixed(1)}s anel ${giant.rings[0].radius.toFixed(0)} r ${Math.hypot(at[0], at[2]).toFixed(1)} y ${at[1].toFixed(1)} plano ${(1 - 2 * (q.x * q.x + q.z * q.z)).toFixed(2)}`)
  }
  console.log(`(${x},${z})\n  ` + line.join('\n  '))
}
process.exit(0)
