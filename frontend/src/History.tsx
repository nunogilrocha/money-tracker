import { useEffect, useState } from 'react'
import { deleteExpense, type Account, type Category, type Expense, type ExpensePage } from './api'
import { dayName, periodName } from './dates'
import { ExpenseForm } from './ExpenseForm'
import { useApi } from './hooks'
import { formatCents } from './money'
import { Notice, Sheet } from './ui'

const PAGE = 60

interface Props {
  accounts: Account[]
  categories: Category[]
  version: number
  categoryId: string | null
  period: string | null
  onChanged: () => void
}

export function History({ accounts, categories, version, categoryId, period, onChanged }: Props) {
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [editing, setEditing] = useState<Expense>()

  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 250)
    return () => clearTimeout(timer)
  }, [text])

  const query = new URLSearchParams({ limit: String(limit) })
  if (search) query.set('q', search)
  if (categoryId) query.set('category_id', categoryId)
  if (period) query.set('period', period)
  const { data, failure, retry } = useApi<ExpensePage>(`/expenses?${query}`, version)

  const days = [...new Set(data?.items.map((e) => e.date))]
  const filter = [
    categoryId && (categories.find((c) => String(c.id) === categoryId)?.name ?? data?.items[0]?.category ?? 'Categoria'),
    period && periodName(period),
  ].filter(Boolean).join(', ')

  return (
    <main className="mx-auto max-w-xl px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
      <h1 className="text-2xl font-bold">Histórico</h1>
      <label className="mt-3 block">
        <span className="sr-only">Pesquisar despesas</span>
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Pesquisar despesas"
          autoComplete="off"
          className="h-12 w-full rounded-lg border border-line bg-transparent px-3 placeholder:text-soft focus-visible:outline-2 focus-visible:outline-coin"
        />
      </label>
      {filter && (
        <p className="mt-3 flex items-center justify-between gap-3">
          <span className="font-semibold">{filter}</span>
          <a href="#/historico" className="inline-flex min-h-11 items-center underline underline-offset-4">Ver tudo</a>
        </p>
      )}

      {failure && <Notice failure={failure} onRetry={retry} />}
      {data?.items.length === 0 && (
        <p className="mt-6 text-soft">
          {search || filter ? 'Nenhuma despesa encontrada.' : 'Ainda não há despesas. Regista a primeira no Início.'}
        </p>
      )}
      {days.map((day) => (
        <section key={day} className="mt-6">
          <h2 className="font-semibold text-soft">{dayName(day)}</h2>
          <ul className="divide-y divide-line">
            {data!.items.filter((e) => e.date === day).map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => setEditing(e)}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left active:bg-line focus-visible:outline-2 focus-visible:outline-coin"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{e.description || e.category}</span>
                    <span className="block truncate text-sm text-soft">{e.category}, {e.account}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatCents(e.amount_cents)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {data?.has_more && limit < 500 && (
        <button
          type="button"
          onClick={() => setLimit((n) => Math.min(500, n + PAGE))}
          className="mt-4 min-h-12 w-full rounded-lg border border-line font-semibold"
        >
          Mostrar mais
        </button>
      )}

      {editing && (
        <EditDialog
          key={editing.id}
          expense={editing}
          accounts={accounts}
          categories={categories}
          onClose={() => setEditing(undefined)}
          onChanged={() => { setEditing(undefined); onChanged() }}
        />
      )}
    </main>
  )
}

function EditDialog({ expense, accounts, categories, onClose, onChanged }: {
  expense: Expense
  accounts: Account[]
  categories: Category[]
  onClose: () => void
  onChanged: () => void
}) {
  const [failed, setFailed] = useState(false)

  const remove = async () => {
    if (!confirm(`Apagar "${expense.description || expense.category}", ${formatCents(expense.amount_cents)}?`)) return
    try {
      await deleteExpense(expense.id)
      onChanged()
    } catch {
      setFailed(true)
    }
  }

  return (
    <Sheet title="Editar despesa" green onClose={onClose}>
      <ExpenseForm expense={expense} accounts={accounts} categories={categories} suggestions={[]} onSaved={onChanged} />
      <button type="button" onClick={remove} className="mt-2 min-h-12 w-full font-semibold text-[#ffb4a6]">Apagar despesa</button>
      {failed && <p role="alert" className="text-center text-[#ffd98a]">Não foi apagada. Verifica a ligação e tenta outra vez.</p>}
    </Sheet>
  )
}
