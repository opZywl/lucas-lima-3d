import { openRig, Robot, toHead, journey, local } from './santuario.rig.ts'
const [, , which = 'head', top = '13', from = '0', until = '30', every = '20', wait = '0', boost = ''] = process.argv
const rig = await openRig()
await rig.ready()
for (let i = 0; i < Number(wait) * 60; i++) rig.step()
const way = rig.sanctuary.plan.way
const route = which === 'head' ? toHead(way) : journey(way)
const robot = new Robot(rig, { route, top: Number(top), boost: !!boost })
rig.put(118, 0.6, 5, Math.PI / 2, 6)
for (let i = 0; i < 60 * Number(until); i++) {
  robot.drive()
  rig.step()
  if (i / 60 >= Number(from) && i % Number(every) === 0) { const [x, y, z] = local(rig.state.position); console.log(`${(i / 60).toFixed(1)} s${robot.at.toFixed(0)}/${robot.length.toFixed(0)} (${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}) v${rig.state.speed.toFixed(1)} yaw ${((rig.heading() * 180) / Math.PI).toFixed(0)} ${rig.state.afloat ? 'barco' : ''} ${rig.state.airborne ? 'ar' : ''} still ${robot.still.toFixed(1)} g ${rig.sanctuary.tide.geysers.map((v) => v.toFixed(1)).join('/')} cestos ${rig.sanctuary.tide.baskets.map((b) => b.x.toFixed(0) + ',' + b.z.toFixed(0)).join(' ')}`) }
}
process.exit(0)
