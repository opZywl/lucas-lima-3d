import { again } from '../core/net.ts'
import { CarSynth, DIALS, STEMS } from './synth/car.ts'

export interface Live {
  node: AudioNode
  set(index: number, value: number): void
  stop(): void
}

const modern = async (context: BaseAudioContext): Promise<Live> => {
  const { default: url } = await again(() => import('./synth/worklet.ts?worker&url'))
  await again(() => context.audioWorklet.addModule(url))
  const node = new AudioWorkletNode(context, 'car', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [STEMS] })
  const params = DIALS.map((name) => node.parameters.get(name)!)
  const sent = new Float32Array(DIALS.length)
  return {
    node,
    set(index, value) {
      if (sent[index] === Math.fround(value)) return
      sent[index] = value
      params[index].value = value
    },
    stop: () => node.disconnect()
  }
}

const plain = (context: BaseAudioContext): Live => {
  const synth = new CarSynth(context.sampleRate)
  const node = context.createScriptProcessor(1024, 0, STEMS)
  node.onaudioprocess = ({ outputBuffer: out }) => synth.render(out.getChannelData(0), out.getChannelData(1), out.getChannelData(2), out.getChannelData(3), out.getChannelData(4))
  return {
    node,
    set: (index, value) => synth.set(index, value),
    stop() {
      node.onaudioprocess = null
      node.disconnect()
    }
  }
}

export const createLive = async (context: BaseAudioContext) => {
  if (!context.audioWorklet) return plain(context)
  try {
    return await modern(context)
  } catch (error) {
    console.warn(`[audio] worklet: ${error instanceof Error ? error.message : error}`)
    return plain(context)
  }
}
