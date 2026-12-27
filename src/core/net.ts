const PAUSES = [350, 1100, 2800, 6000, 12000]
const LULL = 5000
const PATIENCE = 60

const rest = (ms: number) =>
  new Promise<void>((done) => {
    const wake = () => {
      clearTimeout(timer)
      globalThis.removeEventListener?.('online', wake)
      done()
    }
    const timer = setTimeout(wake, ms)
    globalThis.addEventListener?.('online', wake)
  })

export const flaky = (status: number) => status === 429 || status >= 500

export const reachable = () =>
  fetch(location.href, { method: 'HEAD', cache: 'no-store' }).then(
    ({ status }) => !flaky(status),
    () => false
  )

export const within = (base: string, page: string) => {
  const { href } = new URL(base, page)
  return (url: URL) => url.href.startsWith(href)
}

export async function again<T>(job: () => Promise<T>, pauses = PAUSES, reach = reachable, lull = LULL): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await job()
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') throw error
      if (i < pauses.length) await rest(pauses[i])
      else if (!(error instanceof TypeError) || i >= pauses.length + PATIENCE) throw error
      else if (await reach()) return job()
      else await rest(lull)
    }
  }
}

export function steady(scope: Pick<typeof globalThis, 'fetch'>, mine: (url: URL) => boolean, home: string, pauses = PAUSES, reach = reachable, lull = LULL) {
  const plain = scope.fetch.bind(scope)
  scope.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = typeof input === 'object' && 'url' in input ? input : null
    const method = init?.method ?? request?.method ?? 'GET'
    if (method !== 'GET' || !mine(new URL(request ? request.url : String(input), home))) return plain(input, init)
    const send = () => plain(request ? request.clone() : input, init)
    let answer: Response | null = null
    return again(async () => {
      answer = await send()
      if (flaky(answer.status)) throw new Error(String(answer.status))
      return answer
    }, pauses, reach, lull).catch((error) => {
      if (answer) return answer
      throw error
    })
  }
}
