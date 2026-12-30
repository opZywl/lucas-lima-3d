import './dragoes.hook.mjs'
const { BREU_BONES, BreuBody, SIZE, TALL } = await import('../src/wings/beasts/breu/body.ts')
const { Field } = await import('../src/wings/beasts/field.ts')
const { assets, openStudio, paintFlock } = await import('./dragoes.raster.mjs')

const PARTS = {
  head: (x, y, z) => z < -8.4 && Math.abs(x) < 2.2,
  snout: (x, y, z) => z < -10.2 && Math.abs(x) < 0.7,
  neck: (x, y, z) => z >= -8.4 && z < -4 && Math.abs(x) < 1.3 && y > -1,
  trunk: (x, y, z, kind) => Math.abs(z) < 2.6 && Math.abs(x) < 0.8 && kind !== 2 && kind !== 9,
  tail: (x, y, z) => z > 5 && z < 11.5 && Math.abs(x) < 1,
  blade: (x, y, z) => z >= 11.5 && Math.abs(x) < 1.6,
  wing: (x, y) => Math.abs(x) > 3.2 && y > 0.6
}
const LEVEL = () => 0
const VIEW = [10, 6, -26]
const AWAY = Math.hypot(...VIEW)

export async function modelled() {
  const studio = await openStudio()
  const { stage, camera } = studio
  const field = await Field.open(assets, { height: () => -50, water: () => 0 })
  const bones = stage.bones('breu', BREU_BONES)
  return (floor = LEVEL) => {
    const body = new BreuBody(field, bones)
    body.flyer.place(0, floor(0, 0) + TALL, 0, 0)
    body.settle(1)
    body.plant(floor)
    const draw = (measure, away = AWAY) => {
      camera.position.fromArray(VIEW).multiplyScalar(away / AWAY)
      for (let k = 0; k < 3; k++) camera.position.setComponent(k, camera.position.getComponent(k) + body.flyer.spot[k])
      stage.begin()
      stage.sight.sees = () => true
      body.show(stage)
      const got = measure?.()
      stage.end()
      return got
    }
    const tick = (wish, look, dt) => {
      body.easy()
      Object.assign(body.wish, { stand: 1, power: 0, crouch: 0.1 }, wish)
      if (look) body.look(...look, dt, 9)
      else body.ahead(dt, 0.4, -0.35, 1.4)
      body.walk(dt, floor)
      body.update(dt)
    }
    return {
      body,
      land() {
        body.plant(floor)
        body.spring(9)
      },
      run(seconds, wish, { look = null, each = null, dt = 1 / 60 } = {}) {
        for (let t = 0; t < seconds - 1e-6; t += dt) {
          tick(typeof wish === 'function' ? wish(t) : wish, look, dt)
          if (each) draw(() => each(t + dt))
        }
      },
      signs: (away) => draw(() => Float32Array.from(body.extra.signs), away),
      spots(...names) {
        return names.map((name) => {
          const at = [0, 0, 0]
          stage.spot(bones[name], at)
          return at
        })
      },
      extent: () => draw(() => {
        const out = {}
        paintFlock({ triangle(p, n, tone, ao, line, wet, more) {
          if (!more?.bare) return
          for (let c = 0; c < 9; c += 3) {
            const [x, y, z] = [0, 1, 2].map((k) => more.bare[c + k] * SIZE)
            for (const name in PARTS) if (PARTS[name](x, y, z, more.kind)) {
              const one = (out[name] ??= { low: Infinity, high: -Infinity })
              one.low = Math.min(one.low, p[c + 1])
              one.high = Math.max(one.high, p[c + 1])
            }
          }
        } }, studio)
        return out
      })
    }
  }
}
