import type { Rest } from '../core/rest'
import { bales, grind, type Bolt, type Cloth, type Ground, type Order } from './grind.ts'

type Answer = { ready: true } | { id: number; ground: Ground } | { id: number; error: string }

const PATIENCE = 5000
const IDLE = 20000

let hand: Promise<Worker | null> | null = null
let count = 0
let leave: ReturnType<typeof setTimeout> | undefined
const waiting = new Map<number, { done: (ground: Ground) => void; fail: (reason: Error) => void }>()

const hire = () =>
  (hand ??= new Promise((done) => {
    if (typeof Worker === 'undefined') {
      done(null)
      return
    }
    let worker: Worker
    try {
      worker = new Worker(new URL('./mill.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      done(null)
      return
    }
    const quit = () => {
      clearTimeout(timer)
      worker.terminate()
      hand = Promise.resolve(null)
      for (const { fail } of waiting.values()) fail(new Error('the mill stopped'))
      waiting.clear()
      done(null)
    }
    const timer = setTimeout(quit, PATIENCE)
    worker.onerror = quit
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('ready' in data) {
        clearTimeout(timer)
        done(worker)
        return
      }
      const order = waiting.get(data.id)
      waiting.delete(data.id)
      if ('error' in data) order?.fail(new Error(data.error))
      else order?.done(data.ground)
      clearTimeout(leave)
      if (waiting.size) return
      leave = setTimeout(() => {
        if (waiting.size) return
        worker.terminate()
        hand = null
      }, IDLE)
    }
  }))

export const wake = () => void hire()

export async function mill(cloth: Cloth, step: number, bolts: Bolt[], rest: Rest): Promise<Ground> {
  const worker = await hire()
  if (!worker) return grind(cloth, step, bolts, rest)
  const id = ++count
  return new Promise((done, fail) => {
    waiting.set(id, { done, fail })
    worker.postMessage({ id, cloth, step, bolts } satisfies Order, bales(cloth))
  })
}
