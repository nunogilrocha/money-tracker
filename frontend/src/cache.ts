/** The last answers from the server, so the app opens at once and also without a connection. */
declare const __BUILD__: string

const PREFIX = `cache:${__BUILD__}:`
const INDEX = `${PREFIX}index`
const LIMIT = 30

const readIndex = (): string[] => JSON.parse(localStorage.getItem(INDEX) ?? '[]')

export function readCache<T>(path: string): T | undefined {
  try {
    const saved = localStorage.getItem(PREFIX + path)
    return saved ? JSON.parse(saved) : undefined
  } catch {
    return undefined
  }
}

export function writeCache(path: string, data: unknown) {
  if (path.includes('q=')) return // searches are rarely repeated
  try {
    localStorage.setItem(PREFIX + path, JSON.stringify(data))
    const index = [path, ...readIndex().filter((p) => p !== path)]
    index.slice(LIMIT).forEach((p) => localStorage.removeItem(PREFIX + p))
    localStorage.setItem(INDEX, JSON.stringify(index.slice(0, LIMIT)))
  } catch {
    // Storage is full or blocked. The app works without it.
  }
}

/** Remove what older versions of the app saved. */
export function clearOldCaches() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('cache:') && !key.startsWith(PREFIX)) localStorage.removeItem(key)
  }
}
