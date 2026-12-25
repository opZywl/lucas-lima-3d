import { Painter, type Job, type Painted, type Setup } from './painter'

type Answer = Painted | { ready: true } | { failed: true } | { id: number; error: string }

const PATIENCE = 5000

export class Studio {
  #worker: Worker | null = null
  #painter: Painter | null = null
  #line: Promise<unknown> = Promise.resolve()
  readonly #waiting = new Map<number, (painted: Painted | null) => void>()

  static async create(setup: Setup, threaded = true) {
    const studio = new Studio()
    if (threaded && (await studio.#hire(setup))) return studio
    studio.#painter = new Painter(setup)
    return studio
  }

  get threaded() {
    return !!this.#worker
  }

  get pending() {
    return this.#waiting.size
  }

  #hire(setup: Setup) {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return false
    return new Promise<boolean>((done) => {
      let worker: Worker
      try {
        worker = new Worker(new URL('./painter.worker.ts', import.meta.url), { type: 'module' })
      } catch {
        done(false)
        return
      }
      const quit = () => {
        clearTimeout(timer)
        if (this.#worker === worker) {
          this.#worker = null
          this.#painter = new Painter(setup)
          for (const answer of this.#waiting.values()) answer(null)
          this.#waiting.clear()
        }
        worker.terminate()
        done(false)
      }
      const timer = setTimeout(quit, PATIENCE)
      worker.onerror = quit
      worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        if ('ready' in data) {
          clearTimeout(timer)
          this.#worker = worker
          done(true)
        } else if ('failed' in data) quit()
        else {
          const answer = this.#waiting.get(data.id)
          this.#waiting.delete(data.id)
          if ('error' in data) console.warn('board', data.error)
          answer?.('error' in data ? null : data)
        }
      }
      worker.postMessage({ setup })
    })
  }

  paint(job: Job): Promise<Painted | null> {
    if (this.#worker) {
      const worker = this.#worker
      return new Promise((done) => {
        this.#waiting.set(job.id, done)
        worker.postMessage({ job })
      })
    }
    const next = this.#line.then(() => this.#painter!.paint(job)).catch((error) => {
      console.warn('board', error)
      return null
    })
    this.#line = next
    return next
  }

  dispose() {
    this.#worker?.terminate()
    this.#worker = null
    this.#waiting.clear()
  }
}
