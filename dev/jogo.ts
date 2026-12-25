const points = [
  { name: 'panel', at: [6, 14, 40], yaw: 0, radius: 6, panel: { kind: 'project', index: 0 } },
  { name: 'panel', at: [-8, 14, 40], yaw: 0, radius: 5, panel: { kind: 'social', id: 'github' } },
  { name: 'panel', at: [0, 14, 20], yaw: 0, panel: { kind: 'about' } },
  { name: 'spark', at: [0, 14, 50], yaw: 0 },
  { name: 'spark', at: [4, 14, 30], yaw: 0 },
  { name: 'spark', at: [-14, 14, 34], yaw: 0 },
  { name: 'spark', at: [12, 14, 20], yaw: 0 },
  { name: 'start', at: [0, 14, 8], yaw: 0 },
  { name: 'ring', at: [0, 14, -14], yaw: 0, index: 0 },
  { name: 'ring', at: [20, 14, -34], yaw: -Math.PI / 2, index: 1 },
  { name: 'ring', at: [40, 14, -6], yaw: Math.PI, index: 2 },
  { name: 'ring', at: [20, 14, 26], yaw: Math.PI / 2, index: 3 },
  { name: 'ball', at: [-20, 14, 30], yaw: 0, radius: 0.9 },
  { name: 'goal', at: [-20, 14, 8], yaw: Math.PI }
]
const fake = { id: 'jogo', center: [9000, 0, 9000], half: 1, instances: {}, protos: {}, props: [], plants: {}, colliders: [], lights: [], points, walks: [], spots: [], texts: [], screens: [], movers: [] }
const real = window.fetch.bind(window)
const reply = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } })
window.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input)
  if (url.endsWith('biomes/index.json')) return reply(['jogo'])
  if (url.endsWith('biomes/jogo.json')) return reply(fake)
  return real(input, init)
}
await import('../src/main.ts')
export {}
