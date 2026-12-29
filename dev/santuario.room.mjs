import './santuario.hook.mjs'

const { openRig } = await import('./santuario.rig.ts')

export const nap = () => new Promise((done) => setTimeout(done, 0))
export const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
let opened = null

export async function room() {
  opened ??= openRig().then(async (rig) => {
    if (!(await rig.ready())) throw new Error('as paredes nao carregaram')
    return rig
  })
  const rig = await opened
  rig.put(20, 0.4, 2, 1.5)
  for (let i = 0; i < 3600 && rig.sanctuary.giant.act !== 'sleep'; i++) rig.step()
  rig.sanctuary.giant.wait = 280
  return rig
}
