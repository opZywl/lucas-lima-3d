import { Painter, type Job, type Setup } from './painter'

let painter: Painter | null = null
let line: Promise<unknown> = Promise.resolve()
const post = self.postMessage.bind(self) as (message: unknown, transfer?: Transferable[]) => void

self.onmessage = ({ data }: MessageEvent<{ setup?: Setup; job?: Job }>) => {
  if (data.setup) {
    try {
      painter = new Painter(data.setup)
      post({ ready: true })
    } catch {
      post({ failed: true })
    }
    return
  }
  const { job } = data
  if (!job) return
  line = line
    .then(() => painter!.paint(job))
    .then((done) => post(done, [done.near, done.far].filter((buffer): buffer is ArrayBuffer => !!buffer)))
    .catch((error) => post({ id: job.id, error: String(error) }))
}
