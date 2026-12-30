import { useCallback, useEffect, useState } from 'react'
import { Accounts } from './Accounts'
import type { Account, Category, Me, MovementPage, Suggestion } from './api'
import { monthOf, today } from './dates'
import { History } from './History'
import { Home } from './Home'
import { useApi, useRoute } from './hooks'
import { flush, onSynced, useOutbox } from './outbox'
import { RECENT } from './recent'
import { Settings } from './Settings'
import { SyncBar } from './SyncBar'
import { Notice } from './ui'

const TABS = [
  { page: '', label: 'Início', icon: 'M4 11 12 4l8 7v9h-5.5v-6h-5v6H4z' },
  { page: 'historico', label: 'Histórico', icon: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01' },
  { page: 'contas', label: 'Contas', icon: 'M4 7h15v12H4zM4 7l11-3v3M15.5 13h.01' },
  { page: 'definicoes', label: 'Definições', icon: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4' },
]

export function App() {
  const { page, params } = useRoute()
  const [version, setVersion] = useState(0)
  // Empty means the current month, so an app left open moves on by itself.
  const [month, setMonth] = useState('')
  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  // Coming back to the app shows what the other person added meanwhile.
  // It is also a good moment to send what is waiting.
  const sync = useCallback(() => { void flush(); refresh() }, [refresh])
  useEffect(() => {
    void flush()
    const onVisible = () => { if (document.visibilityState === 'visible') sync() }
    document.addEventListener('visibilitychange', onVisible)
    addEventListener('online', sync)
    const stop = onSynced(refresh)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      removeEventListener('online', sync)
      stop()
    }
  }, [refresh, sync])

  const me = useApi<Me>('/me', 0)
  const accounts = useApi<Account[]>('/accounts', version)
  const categories = useApi<Category[]>('/categories', version)
  const suggestions = useApi<Suggestion[]>('/suggestions', version)

  // Kept on the phone, so the history also opens without a connection.
  useApi<MovementPage>(RECENT, version)

  // Phones do not always say when the connection is back, so keep trying.
  const outbox = useOutbox()
  const problem = outbox.problem ?? accounts.failure
  useEffect(() => {
    if (problem !== 'error') return
    const timer = setInterval(sync, 20000)
    return () => clearInterval(timer)
  }, [problem, sync])

  if (!me.data || !accounts.data || !categories.data || !suggestions.data) {
    const all = [me, accounts, categories, suggestions]
    const failure = all.find((r) => r.failure === 'login')?.failure ?? all.find((r) => r.failure)?.failure
    if (!failure) return null
    return (
      <main className="mx-auto max-w-xl px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
        <Notice failure={failure} onRetry={() => all.forEach((r) => r.failure && r.retry())} />
      </main>
    )
  }

  const now = monthOf(today())
  return (
    <div className="pb-[calc(env(safe-area-inset-bottom)+8.5rem)]">
      {/* Kept while on other screens, so a half-written expense is not lost. */}
      <div hidden={TABS.some((t) => t.page && t.page === page)}>
        <Home
          appName={me.data.app_name}
          accounts={accounts.data}
          categories={categories.data}
          suggestions={suggestions.data}
          version={version}
          month={month || now}
          onMonth={(m) => setMonth(m === now ? '' : m)}
        />
      </div>
      {page === 'historico' && (
        <History
          key={params.toString()}
          accounts={accounts.data}
          categories={categories.data}
          version={version}
          categoryId={params.get('categoria')}
          accountId={params.get('conta')}
          startType={params.get('tipo')}
          period={params.get('periodo')}
          onChanged={refresh}
        />
      )}
      {page === 'contas' && (
        <Accounts
          accounts={accounts.data}
          categories={categories.data}
          suggestions={suggestions.data}
          onChanged={refresh}
        />
      )}
      {page === 'definicoes' && (
        <Settings me={me.data} categories={categories.data} onChanged={refresh} />
      )}

      <div className="fixed inset-x-0 bottom-0">
        <SyncBar entries={outbox.entries} problem={problem} onHistory={page === 'historico'} onRetry={sync} />
        <nav className="border-t border-line bg-paper pb-[env(safe-area-inset-bottom)]">
          <ul className="mx-auto flex max-w-xl">
            {TABS.map((t) => {
              const active = t.page === page
              return (
                <li key={t.page} className="flex-1">
                  <a
                    href={`#/${t.page}`}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-15 flex-col items-center justify-center gap-0.5 border-t-3 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coin ${active ? 'border-coin font-bold' : 'border-transparent text-soft'}`}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden className="size-6" fill="none" stroke="currentColor" strokeWidth={active ? 2.25 : 1.75} strokeLinecap="round" strokeLinejoin="round">
                      <path d={t.icon} />
                    </svg>
                    {t.label}
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
    </div>
  )
}
