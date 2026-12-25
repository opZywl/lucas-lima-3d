import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = path.join(os.tmpdir(), 'lucas-lima-3d-locks')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

export async function slot(kind, count, limitMs = 540000) {
  fs.mkdirSync(root, { recursive: true })
  const start = Date.now()
  let warned = false
  for (;;) {
    const room = kind === 'chrome' && os.freemem() > 6.5e9 ? count + 1 : count
    for (let i = 0; i < room; i++) {
      const file = path.join(root, `${kind}-${i}`)
      try {
        fs.writeFileSync(file, String(process.pid), { flag: 'wx' })
        const free = () => fs.rmSync(file, { force: true })
        process.once('exit', free)
        return free
      } catch {
        const pid = Number(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : 0)
        if (pid && !alive(pid)) fs.rmSync(file, { force: true })
      }
    }
    if (!warned) {
      console.error(`[${kind}] fila cheia, aguardando vaga`)
      warned = true
    }
    if (Date.now() - start > limitMs) throw new Error(`sem vaga de ${kind}`)
    await sleep(400)
  }
}
