import { BRASA_BONES, Brasa } from '../src/wings/beasts/brasa.ts'
import { BREU_BONES, BreuBody } from '../src/wings/beasts/breu-body.ts'
import { DRAGON_BONES, small } from '../src/wings/beasts/cub.ts'

const brasa = (setup, run) => ({ studio, field }) => {
  const one = new Brasa(field, studio.stage.bones('brasa', BRASA_BONES), 0)
  one.flyer.place(0, 0, 0, 0)
  setup?.(one)
  return {
    step(dt, t) {
      one.easy()
      run(one, dt, t)
      one.update(dt)
    },
    at: () => [one.flyer.spot[0], one.flyer.spot[1] + 0.3, one.flyer.spot[2]],
    heading: () => one.flyer.yaw,
    show: (stage) => one.show(stage)
  }
}

const breu = (setup, run) => ({ studio, field }) => {
  const one = new BreuBody(field, studio.stage.bones('breu', BREU_BONES))
  one.flyer.place(0, 0, 0, 0)
  setup?.(one)
  return {
    step(dt, t) {
      one.easy()
      run(one, dt, t)
      one.update(dt)
    },
    at: () => [one.flyer.spot[0], one.flyer.spot[1] + 0.6, one.flyer.spot[2]],
    heading: () => one.flyer.yaw,
    show: (stage) => one.show(stage)
  }
}
const floor = () => 0

const wee = (kin, pick, setup, run) => ({ studio, field }) => {
  const one = small(kin, field, { cub: studio.stage.bones('dragon', DRAGON_BONES), brasa: studio.stage.bones('brasa', BRASA_BONES) }, pick)
  one.flyer.place(0, 0, 0, 0)
  setup?.(one)
  return {
    step(dt, t) {
      one.easy()
      run(one, dt, t)
      one.update(dt)
    },
    at: () => [one.flyer.spot[0], one.flyer.spot[1] + 0.2, one.flyer.spot[2]],
    heading: () => one.flyer.yaw,
    show: (stage) => one.show(stage)
  }
}
const cower = (one, dt, t) => {
  one.stand(1)
  Object.assign(one.wish, { power: 0, fold: 1, crouch: 1.25, ears: -1.2, drop: 2, squint: 0, lookPitch: -0.35, lookYaw: Math.sin(t * 2.4) * 0.9 })
}

export const TAPES = {
  filhote: (kit) => Object.assign(wee('cub', 0, (one) => one.settle(1), (one, dt, t) => {
    one.stand(1)
    Object.assign(one.wish, { power: 0, fold: 1, crouch: 0, ears: 0.6, lookYaw: Math.sin(t * 2) * 0.8 })
  })(kit), { every: 0.4, frames: 4, view: [-46, 12, 6.5] }),
  encolhe: (kit) => Object.assign(wee('cub', 1, (one) => one.settle(1), cower)(kit), { every: 0.4, frames: 4, view: [-46, 12, 6.5] }),
  encolhebrasa: (kit) => Object.assign(wee('brasa', 1, (one) => one.settle(1), cower)(kit), { every: 0.4, frames: 4, view: [-46, 12, 6.5] }),
  filhotevoa: (kit) => Object.assign(wee('cub', 2, null, (one, dt, t) => {
    one.wish.power = 1
  })(kit), { every: 0.09, frames: 4, view: [-50, 14, 7.5] }),
  breuvoa: (kit) => Object.assign(breu(null, (one, dt) => {
    one.wish.power = 0.95
    one.ahead(dt)
  })(kit), { every: 0.17, view: [-52, 10, 46] }),
  breufrente: (kit) => Object.assign(breu(null, (one, dt) => {
    one.wish.power = 0.95
    one.wish.hunt = 1
    one.wish.heat = 1.2
    one.flyer.speed = 16
    one.ahead(dt)
  })(kit), { every: 0.17, view: [-12, -16, 42] }),
  breucai: (kit) => Object.assign(breu(null, (one, dt, t) => {
    one.flyer.speed = 30
    one.wish.power = t < 1 ? 0 : 0.2
    one.wish.tuck = t < 1.1 ? 1 : 0
    one.wish.flare = t > 1.1 ? 1 : 0
    one.wish.hunt = 1
    one.wish.heat = t < 1 ? 1 + t * 1.5 : 2.6
    one.wish.jaw = t > 1.25 ? 1 : 0
    one.flyer.pitch = t < 1.1 ? -0.7 : 0
    one.ahead(dt)
  })(kit), { every: 0.24, frames: 8, view: [-60, 8, 44] }),
  breuespreita: (kit) => Object.assign(breu((one) => {
    one.flyer.speed = 0
    one.settle(1)
    one.plant(floor)
  }, (one, dt, t) => {
    one.wish.stand = 1
    one.wish.power = 0
    one.wish.crouch = 1
    one.wish.droop = 0.8
    one.flyer.spot[2] -= dt * (t > 0.5 && t < 3 ? 1.3 : 0)
    one.look(-14, 0, -12 + one.flyer.spot[2], dt)
    one.walk(dt, floor)
  })(kit), { every: 0.4, view: [-48, 7, 34] }),
  breude_frente: (kit) => Object.assign(breu((one) => {
    one.flyer.speed = 0
    one.settle(1)
    one.plant((x, z) => -Math.abs(z) * 0.55)
  }, (one, dt, t) => {
    one.wish.stand = 1
    one.wish.power = 0
    one.wish.crouch = t < 1 ? 1 : 0.6
    one.wish.droop = 0.8
    one.wish.hunt = t > 1.6 ? 1 : 0
    one.wish.heat = t > 2 ? 2.6 : 0
    one.wish.jaw = t > 2.4 ? 1 : 0
    one.look(Math.sin(t * 1.4) * 12, -5, -18, dt)
    one.walk(dt, (x, z) => -Math.abs(z) * 0.55)
  })(kit), { every: 0.5, view: [-16, 2, 32] }),
  cruzeiro: (kit) => Object.assign(brasa(null, (one) => {
    one.wish.power = 0.95
  })(kit), { every: 0.075, view: [-50, 14, 8] }),
  traseira: (kit) => Object.assign(brasa(null, (one) => {
    one.wish.power = 0.95
  })(kit), { every: 0.075, view: [155, 22, 8] }),
  plana: (kit) => Object.assign(brasa(null, (one) => {
    one.wish.power = 0.05
  })(kit), { every: 0.2, view: [-60, -14, 8] }),
  paira: (kit) => Object.assign(brasa(null, (one) => {
    one.wish.power = 1.15
    one.wish.flare = 0.8
    one.wish.fan = 1
    one.wish.drop = 1
    one.wish.legs = 0.4
    one.gaze(-6, -2, 4)
  })(kit), { every: 0.066, view: [-80, 6, 8] }),
  pousado: (kit) => Object.assign(brasa((one) => {
    one.stand(1)
    one.settle(1)
    one.flyer.speed = 0
  }, (one, dt, t) => {
    Object.assign(one.wish, { power: 0, fold: 1, lean: 0.2, fan: t > 1.4 ? 0.9 : 0.15, open: t > 1 && t < 2.2 ? 1 : 0, crouch: 0, squint: 0.3 })
    one.wish.lookYaw = t > 1 && t < 2.2 ? -1.6 : t > 2.4 ? 0.7 : 0
    one.wish.tilt = t > 2.4 ? 0.35 : 0
  })(kit), { every: 0.45, view: [-52, 12, 6.5] })
}
