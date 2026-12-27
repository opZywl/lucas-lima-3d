import { journey, openRig, Robot, local } from './santuario.rig.ts'
const boost = process.argv.includes('--boost')
const top = Number(process.argv.find((a) => a.startsWith('--top='))?.slice(6) ?? (boost ? 24 : 14))
const from = Number(process.argv.find((a) => a.startsWith('--from='))?.slice(7) ?? 0)
const rig = await openRig()
const born = Date.now()
console.log('pronto', await rig.ready(), Date.now() - born, 'ms')
const way = rig.sanctuary.plan.way
console.log('caminho', way.length, way[0], way[way.length - 1])
const route = journey(way)
const robot = new Robot(rig, { route, boost, top })
rig.put(118, 0.6, 5, Math.PI / 2, 6)
let next = 0
for (let i = 0; i < 60 * 150; i++) {
  const off = robot.drive()
  rig.step()
  if (i % (robot.at > robot.length - 140 && robot.at < robot.length - 30 ? 15 : 60) === 0) {
    const [x, y, z] = local(rig.state.position)
    console.log(`${(i / 60).toFixed(0)}s s${robot.at.toFixed(0)}/${robot.length.toFixed(0)} (${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}) v${rig.state.speed.toFixed(1)} ${rig.state.afloat ? 'barco' : 'carro'}${rig.state.airborne ? ' ar' : ''} off ${off.toFixed(1)} act ${rig.sanctuary.giant.act}`)
  }
  if (robot.at > robot.length - 4) { console.log('CHEGOU em', (i / 60).toFixed(1), 's'); break }
  if (i % 200 === 0) await new Promise((d) => setTimeout(d, 0))
}
console.log('pior parada', robot.worst.toFixed(2), robot.where.map((v) => v.toFixed(1)).join(), 'topo', robot.top.toFixed(1))
process.exit(0)
