import { bales, grind, type Order } from './grind.ts'

let line: Promise<unknown> = Promise.resolve()
const post = self.postMessage.bind(self) as (message: unknown, transfer?: Transferable[]) => void

self.onmessage = ({ data: { id, cloth, step, bolts } }: MessageEvent<Order>) => {
  line = line
    .then(() => grind(cloth, step, bolts, () => null))
    .then((ground) => post({ id, ground }, bales(ground.cloth)))
    .catch((error) => post({ id, error: String(error) }))
}
post({ ready: true })
