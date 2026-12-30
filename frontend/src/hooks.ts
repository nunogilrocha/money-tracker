import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { get, LoginNeeded } from './api'
import { readCache, writeCache } from './cache'

export type Failure = 'login' | 'error'

export const failureOf = (e: unknown): Failure => (e instanceof LoginNeeded ? 'login' : 'error')

/**
 * Load a path, and again whenever `version` changes. Starts with the last answer saved on the
 * phone, if there is one, and keeps it when loading fails.
 */
export function useApi<T>(path: string, version: number) {
  const [state, setState] = useState<{ path: string; data?: T; failure?: Failure }>({ path })
  const [attempt, setAttempt] = useState(0)
  const saved = useMemo(() => readCache<T>(path), [path])

  useEffect(() => {
    let current = true
    get<T>(path)
      .then((data) => {
        writeCache(path, data)
        if (current) setState({ path, data })
      })
      .catch((e: unknown) => current && setState((old) => ({
        path,
        data: old.path === path ? old.data : undefined,
        failure: failureOf(e),
      })))
    return () => { current = false }
  }, [path, version, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const own = (state.path === path ? state.data : undefined) ?? saved
  return {
    // Until there is an answer for this path, the previous one stays, marked as stale.
    data: own ?? state.data,
    stale: own === undefined,
    failure: state.path === path ? state.failure : undefined,
    retry,
  }
}

const subscribe = (notify: () => void) => {
  addEventListener('hashchange', notify)
  return () => removeEventListener('hashchange', notify)
}

/** The current screen, kept in the URL so the phone's back button works. */
export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  const [page, query] = hash.replace(/^#\/?/, '').split('?')
  return { page, params: new URLSearchParams(query) }
}
