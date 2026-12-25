import { CarSynth, DIALS } from './car.ts'

declare const sampleRate: number
declare const registerProcessor: (name: string, processor: unknown) => void
declare class AudioWorkletProcessor {}

class CarProcessor extends AudioWorkletProcessor {
  static parameterDescriptors = DIALS.map((name) => ({ name, defaultValue: 0, automationRate: 'k-rate' }))
  #synth = new CarSynth(sampleRate)

  process(_: Float32Array[][], outputs: Float32Array[][], dials: Record<string, Float32Array>) {
    const out = outputs[0]
    for (let i = 0; i < DIALS.length; i++) this.#synth.set(i, dials[DIALS[i]][0])
    this.#synth.render(out[0], out[1], out[2], out[3], out[4])
    return true
  }
}

registerProcessor('car', CarProcessor)
