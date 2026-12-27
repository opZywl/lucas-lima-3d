const PAUSES = [350, 1100, 2800, 6000, 12000]

const rest = (ms: number) => new Promise((done) => setTimeout(done, ms))

export const flaky = (status: number) => status === 429 || status >= 500

export const within = (base: string, page: string) => {
  const { href } = new URL(base, page)
  return (url: URL) => url.href.startsWith(href)
}

export async function again<T>(job: () => Promise<T>, pauses = PAUSES): Promise<T> {
  for (const pause of pauses) {
    try {
      return await job()
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') throw error
      await rest(pause)
    }
  }
  return job()
}

export function steady(scope: Pick<typeof globalThis, 'fetch'>, mine: (url: URL) => boolean, home: string, pauses = PAUSES) {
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
    }, pauses).catch((error) => {
      if (answer) return answer
      throw error
    })
  }
}
