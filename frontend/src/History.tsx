import { useEffect, useState } from 'react'
import { deleteMovement, type Account, type Category, type Movement, type MovementPage } from './api'
import { dayName, periodName } from './dates'
import { explain } from './errors'
import { useApi } from './hooks'
import { formatCents } from './money'
import { MovementForm } from './MovementForm'
import { queueDelete, useOutbox } from './outbox'
import { PAGE } from './recent'
import { focusRing, plainButton, textInput } from './styles'
import { Notice, Sheet } from './ui'

const TYPES = [
  { value: '', label: 'Tudo' },
  { value: 'expense', label: 'Despesas' },
  { value: 'income', label: 'Rendimentos' },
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

const titleOf = (m: Movement) =>
  m.description || m.category || (m.type === 'transfer' ? 'Transferência' : 'Acerto de saldo')

const detailOf = (m: Movement) =>
  m.type === 'transfer' ? `${m.account} para ${m.to_account}`
    // Without a description, the category is already the title.
    : [m.description && m.category, m.account].filter(Boolean).join(', ')

/** Spending is plain and money in has a plus. Seen from one account, everything shows its effect on it. */
function amountOf(m: Movement, accountId: string | null): string {
  const plus = (cents: number) => (cents > 0 ? '+' : '') + formatCents(cents)
  if (accountId) {
    const into = m.type === 'income' || m.type === 'adjustment' || String(m.to_account_id) === accountId
    return plus(into ? m.amount_cents : -m.amount_cents)
  }
  return m.type === 'income' || m.type === 'adjustment' ? plus(m.amount_cents) : formatCents(m.amount_cents)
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
    <main className="mx-auto max-w-xl px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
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
                <Row movement={m} accountId={null} onOpen={() => setEditing(m)}
                  detail={refused ? 'Não foi aceite. Toca para corrigir a categoria ou a conta.' : undefined} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {data && items.length === 0 && waiting.length === 0 && (
        <p className="mt-6 text-soft">
          {search || filter || type ? 'Nada encontrado.' : 'Ainda não há registos. Começa por uma despesa, no Início.'}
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

function Row({ movement: m, accountId, detail, onOpen }: {
  movement: Movement
  accountId: string | null
  detail?: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`flex w-full items-center justify-between gap-4 py-3 text-left active:bg-line ${focusRing}`}
    >
      <span className="min-w-0">
        <span className="block truncate">{titleOf(m)}</span>
        <span className={`block text-sm ${detail ? 'text-alert' : 'truncate text-soft'}`}>{detail ?? detailOf(m)}</span>
      </span>
      <span className={`shrink-0 font-semibold tabular-nums ${m.type === 'income' ? 'text-gain' : m.type === 'expense' ? '' : 'text-soft'}`}>
        {amountOf(m, accountId)}
      </span>
    </button>
  )
}

function EditSheet({ movement, pending, accounts, categories, onClose, onChanged }: {
  movement: Movement
  /** Still on the phone, waiting to be sent. */
  pending: boolean
  accounts: Account[]
  categories: Category[]
  onClose: () => void
  onChanged: () => void
}) {
  const [error, setError] = useState('')
  const { type } = movement
  const title = {
    expense: 'Editar despesa', income: 'Editar rendimento', transfer: 'Editar transferência', adjustment: 'Acerto de saldo',
  }[type]

  const remove = async () => {
    if (!confirm(`Apagar "${titleOf(movement)}", ${formatCents(movement.amount_cents)}?`)) return
    try {
      if (pending) queueDelete(movement.id)
      else await deleteMovement(movement.id)
      onChanged()
    } catch (e) {
      setError(explain(e))
    }
  }

  return (
    <Sheet title={title} green onClose={onClose}>
      {type === 'adjustment'
        ? (
          <p className="pb-2">
            O saldo de {movement.account} foi acertado em {amountOf(movement, null)}. Se foi engano, apaga o
            acerto e o saldo volta ao que era.
          </p>
        )
        : (
          <MovementForm type={type} movement={movement} pending={pending} accounts={accounts} categories={categories} suggestions={[]} onSaved={onChanged} />
        )}
      <button type="button" onClick={remove} className="mt-2 min-h-12 w-full font-semibold text-[#ffb4a6] focus-visible:outline-2 focus-visible:outline-coin">
        Apagar
      </button>
      {error && <p role="alert" className="text-center text-[#ffd98a]">{error}</p>}
    </Sheet>
  )
}
