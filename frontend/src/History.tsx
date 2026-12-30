import { useEffect, useState } from 'react'
import type { Account, Category, Movement, MovementPage } from './api'
import { dayName, periodName } from './dates'
import { useApi } from './hooks'
import { EditSheet, Row } from './MovementList'
import { useOutbox } from './outbox'
import { PAGE } from './recent'
import { focusRing, plainButton, textInput } from './styles'
import { Notice } from './ui'

const TYPES = [
  { value: '', label: 'Tudo' },
  { value: 'expense', label: 'Despesas' },
  { value: 'income', label: 'Entradas' },
  { value: 'transfer', label: 'Transferências' },
]

interface Props {
  accounts: Account[]
  categories: Category[]
  version: number
  categoryId: string | null
  accountId: string | null
  startType: string | null
  period: string | null
  onChanged: () => void
}

export function History({ accounts, categories, version, categoryId, accountId, startType, period, onChanged }: Props) {
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [type, setType] = useState(startType ?? '')
  const [limit, setLimit] = useState(PAGE)
  const [editing, setEditing] = useState<Movement>()
  const { entries } = useOutbox()
  const waiting = entries.filter((e) => e.movement)

  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 250)
    return () => clearTimeout(timer)
  }, [text])

  const query = new URLSearchParams({ limit: String(limit) })
  if (search) query.set('q', search)
  if (type) query.set('type', type)
  if (categoryId) query.set('category_id', categoryId)
  if (accountId) query.set('account_id', accountId)
  if (period) query.set('period', period)
  const { data, failure, retry } = useApi<MovementPage>(`/movements?${query}`, version)

  // What is waiting is newer than what the server has.
  const items = data?.items.filter((m) => !entries.some((e) => e.id === m.id)) ?? []
  const days = [...new Set(items.map((m) => m.date))]
  const filter = [
    categoryId && (categories.find((c) => String(c.id) === categoryId)?.name ?? 'Categoria'),
    accountId && (accounts.find((a) => String(a.id) === accountId)?.name ?? 'Conta'),
    period && periodName(period),
  ].filter(Boolean).join(', ')

  return (
    <main className="mx-auto max-w-xl px-5 pt-5">
      <h1 className="text-2xl font-bold">Histórico</h1>
      <label className="mt-3 block">
        <span className="sr-only">Pesquisar</span>
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Pesquisar"
          autoComplete="off"
          className={textInput}
        />
      </label>
      {!categoryId && (
        <div role="group" aria-label="Mostrar" className="-mx-5 mt-2 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none]">
          {TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={type === t.value}
              onClick={() => setType(t.value)}
              className={`min-h-10 shrink-0 rounded-full border px-3.5 text-sm ${focusRing} ${type === t.value ? 'border-ink bg-ink font-semibold text-paper' : 'border-line'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {filter && (
        <p className="mt-2 flex items-center justify-between gap-3">
          <span className="font-semibold">{filter}</span>
          <a href="#/historico" className={`inline-flex min-h-11 shrink-0 items-center underline underline-offset-4 ${focusRing}`}>Ver tudo</a>
        </p>
      )}

      {failure && !data && <Notice failure={failure} onRetry={retry} />}
      {waiting.length > 0 && (
        <section className="mt-5">
          <h2 className="font-semibold text-soft">Por enviar</h2>
          <ul className="divide-y divide-line">
            {waiting.map(({ id, movement: m, refused }) => m && (
              <li key={id}>
                <Row movement={m} onOpen={() => setEditing(m)}
                  problem={refused ? 'Não foi aceite. Toca para corrigir a categoria ou a conta.' : undefined} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {data && items.length === 0 && waiting.length === 0 && (
        <p className="mt-6 text-soft">
          {search || filter || type ? 'Nada encontrado.' : 'Ainda não há registos. O que registares aparece aqui.'}
        </p>
      )}
      {days.map((day) => (
        <section key={day} className="mt-5">
          <h2 className="font-semibold text-soft">{dayName(day)}</h2>
          <ul className="divide-y divide-line">
            {items.filter((m) => m.date === day).map((m) => (
              <li key={m.id}>
                <Row movement={m} accountId={accountId} onOpen={() => setEditing(m)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {data?.has_more && limit < 500 && (
        <button type="button" onClick={() => setLimit((n) => Math.min(500, n + PAGE))} className={`mt-4 w-full ${plainButton}`}>
          Mostrar mais
        </button>
      )}

      {editing && (
        <EditSheet
          key={editing.id}
          movement={editing}
          pending={waiting.some((e) => e.id === editing.id)}
          accounts={accounts}
          categories={categories}
          onClose={() => setEditing(undefined)}
          onChanged={() => { setEditing(undefined); onChanged() }}
        />
      )}
    </main>
  )
}
