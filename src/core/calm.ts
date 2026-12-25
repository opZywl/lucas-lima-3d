import type * as THREE from 'three/webgpu'

export class CalmPrograms {
  active = false
  #waiting = 0
  #free: (() => void)[] = []

  constructor(renderer: THREE.WebGPURenderer) {
    const programs = (renderer as any)._pipelines
    programs.updateForRender = (object: unknown) => {
      if (!this.active) return void programs.getForRender(object)
      const later: Promise<void>[] = []
      programs.getForRender(object, later)
      for (const job of later) this.#hold(job)
    }
  }

  get waiting() {
    return this.#waiting
  }

  settled() {
    return this.#waiting ? new Promise<void>((done) => this.#free.push(done)) : Promise.resolve()
  }

  #hold(job: Promise<void>) {
    this.#waiting++
    void job.finally(() => {
      if (--this.#waiting) return
      for (const done of this.#free.splice(0)) done()
    })
  }
}
