import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = path.join(os.tmpdir(), 'lucas-lima-3d-locks')
const NEEDS = { chrome: 2.6e9, blender: 1.6e9 }
const LEAST = { chrome: 1.7e9, blender: 1.2e9 }
const ROOMY = 5.8e9
const PATIENCE = 240000
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

const holder = (file) => {
  try {
    return Number(fs.readFileSync(file, 'utf8'))
  } catch {
    return 0
  }
}

const sweep = (file) => {
  const pid = holder(file)
  if (pid && !alive(pid)) fs.rmSync(file, { force: true })
  return pid && alive(pid)
}

const taken = () => fs.readdirSync(root).filter((name) => /^(chrome|blender)-/.test(name) && sweep(path.join(root, name))).length

const ahead = (kind, ticket) => fs.readdirSync(root).filter((name) => name.startsWith(`line-${kind}-`) && name < ticket && sweep(path.join(root, name))).length

export async function slot(kind, count, limitMs = 540000) {
  fs.mkdirSync(root, { recursive: true })
  const start = Date.now()
  const ticket = `line-${kind}-${process.env.LOCK_FIRST ? 0 : 1}-${start}-${process.pid}`
  const line = path.join(root, ticket)
  const leave = () => fs.rmSync(line, { force: true })
  fs.writeFileSync(line, String(process.pid))
  process.once('exit', leave)
  let warned = false
  for (;;) {
    const spare = os.freemem()
    const tight = spare < (NEEDS[kind] ?? 0) && (taken() > 0 || (spare < (LEAST[kind] ?? 0) && Date.now() - start < PATIENCE))
    const room = tight ? 0 : spare < ROOMY && NEEDS[kind] ? 1 : Math.max(count, NEEDS[kind] ? 2 : 1)
    const turn = ahead(kind, ticket) < Math.max(1, room)
    for (let i = 0; turn && i < room; i++) {
      const file = path.join(root, `${kind}-${i}`)
      try {
        fs.writeFileSync(file, String(process.pid), { flag: 'wx' })
        leave()
        const free = () => holder(file) === process.pid && fs.rmSync(file, { force: true })
        process.once('exit', free)
        return free
      } catch {
        sweep(file)
      }
    }
    if (!warned) {
      console.error(`[${kind}] ${tight ? 'pouca memoria livre' : 'fila cheia'}, aguardando vaga`)
      warned = true
    }
    if (Date.now() - start > limitMs) {
      leave()
      throw new Error(`sem vaga de ${kind}`)
    }
    await sleep(400)
  }
}
