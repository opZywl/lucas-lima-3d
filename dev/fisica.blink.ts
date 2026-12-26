import type { World } from '../src/world/world.ts'

export async function blink(frames = 90) {
  const w = (window as any).__world as World
  const { renderer } = w.engine.ctx
  const calls: number[] = []
  const seen: Record<string, number> = {}
  const own = (renderer as any)._pipelines
  const backend = (renderer as any).backend
  const ready = own?.isReady
  let missing = 0
  const names = new Map<string, number>()
  if (ready)
    own.isReady = function (object: any) {
      const ok = ready.call(this, object)
      if (!ok) {
        missing++
        const key = `${object.object?.name || object.object?.type}/${object.material?.name || object.material?.type}`
        names.set(key, (names.get(key) ?? 0) + 1)
      }
      return ok
    }
  for (let i = 0; i < frames; i++) {
    await new Promise((done) => requestAnimationFrame(done))
    calls.push(renderer.info.render.drawCalls)
  }
  if (ready) own.isReady = ready
  for (const call of calls) seen[call] = (seen[call] ?? 0) + 1
  return { backend: backend?.constructor?.name, calls: calls.slice(0, 40), hasReady: !!ready, missing, names: [...names].sort((a, b) => b[1] - a[1]).slice(0, 12) }
}

export async function strip(count = 16, columns = 4, wide = 480) {
  const w = (window as any).__world as World
  const { renderer, car } = w.engine.ctx
  const source = renderer.domElement as HTMLCanvasElement
  const tall = Math.round((wide * source.height) / source.width)
  document.querySelectorAll('canvas[data-film]').forEach((node) => node.remove())
  const sheet = document.createElement('canvas')
  sheet.dataset.film = 'strip'
  sheet.width = columns * wide
  sheet.height = Math.ceil(count / columns) * tall
  sheet.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#111;z-index:99999'
  const ink = sheet.getContext('2d')!
  const notes: string[] = []
  for (let i = 0; i < count; i++) {
    await new Promise((done) => requestAnimationFrame(done))
    const x = (i % columns) * wide
    const y = Math.floor(i / columns) * tall
    ink.drawImage(source, x, y, wide, tall)
    ink.fillStyle = '#000'
    ink.fillRect(x, y, 150, 20)
    ink.fillStyle = '#fff'
    ink.font = '13px monospace'
    ink.fillText(`${i} calls ${renderer.info.render.drawCalls}`, x + 5, y + 14)
    notes.push(`${renderer.info.render.drawCalls}:${car.position.z.toFixed(1)}`)
  }
  document.body.append(sheet)
  return notes.join(' ')
}
