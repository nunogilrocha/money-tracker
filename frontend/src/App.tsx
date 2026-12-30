import { useCallback, useEffect, useState } from 'react'
import { Accounts } from './Accounts'
import type { Account, Category, Me, Suggestion } from './api'
import { monthOf, today } from './dates'
import { History } from './History'
import { Home } from './Home'
import { useApi, useRoute } from './hooks'
import { Notice } from './ui'

const TABS = [
  { page: '', label: 'Início' },
  { page: 'historico', label: 'Histórico' },
  { page: 'contas', label: 'Contas' },
]

export function App() {
  const { page, params } = useRoute()
  const [version, setVersion] = useState(0)
  // Empty means the current month, so an app left open moves on by itself.
  const [month, setMonth] = useState('')
  const refresh = useCallback(() => setVersion((v) => v + 1), [])

  // Coming back to the app shows what the other person added meanwhile.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const me = useApi<Me>('/me', 0)
  const accounts = useApi<Account[]>('/accounts', version)
  const categories = useApi<Category[]>('/categories', version)
  const suggestions = useApi<Suggestion[]>('/suggestions', version)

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
    <div className="pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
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
          onChanged={refresh}
        />
      </div>
      {page === 'historico' && (
        <History
          key={params.toString()}
          accounts={accounts.data}
          categories={categories.data}
          version={version}
          categoryId={params.get('categoria')}
          period={params.get('periodo')}
          onChanged={refresh}
        />
      )}
      {page === 'contas' && <Accounts accounts={accounts.data} me={me.data} />}

      <nav className="fixed inset-x-0 bottom-0 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto flex max-w-xl">
          {TABS.map((t) => {
            const active = t.page === page
            return (
              <li key={t.page} className="flex-1">
                <a
                  href={`#/${t.page}`}
                  aria-current={active ? 'page' : undefined}
                  className={`grid min-h-14 place-items-center border-t-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coin ${active ? 'border-coin font-bold' : 'border-transparent text-soft'}`}
                >
                  {t.label}
                </a>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
