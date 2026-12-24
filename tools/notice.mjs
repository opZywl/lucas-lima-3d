import fs from 'node:fs'

const file = new URL('../notes/aviso.txt', import.meta.url)

export const notice = () => {
  if (fs.existsSync(file)) console.log(fs.readFileSync(file, 'utf8').trim())
}
