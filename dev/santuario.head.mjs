import { openRig, Robot, toHead, local } from './santuario.rig.ts'
const rig = await openRig()
await rig.ready()
const route = toHead(rig.sanctuary.plan.way)
const robot = new Robot(rig, { route, top: 13 })
rig.put(route[10 + 60][0], 15.8, route[10 + 60][1], Math.PI, 0)
robot.at = robot.sums[70] - 3
console.log(route.slice(66).map((p) => p.map((v) => v.toFixed(1)).join()).join(' | '))
for (let i = 0; i < 60 * 14; i++) {
  if (robot.at > robot.length - 3) rig.input({ brake: Math.abs(rig.state.speed) > 0.5 ? 1 : 0, handbrake: 1 })
  else robot.drive()
  rig.step()
  if (i % 20 === 0) { const [x, y, z] = local(rig.state.position); console.log(`${(i / 60).toFixed(1)} s${robot.at.toFixed(0)}/${robot.length.toFixed(0)} (${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}) v${rig.state.speed.toFixed(1)} yaw ${((rig.heading() * 180) / Math.PI).toFixed(0)} ${rig.state.airborne ? 'ar' : ''} ${rig.sanctuary.giant.aboard ? 'a bordo' : ''}`) }
}
process.exit(0)
