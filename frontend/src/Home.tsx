import { useState } from 'react'
import { deleteExpense, type Account, type Category, type Expense, type Suggestion, type Summary } from './api'
import { addMonths, monthName, monthOf, today } from './dates'
import { ExpenseForm } from './ExpenseForm'
import { useApi } from './hooks'
import { formatCents } from './money'
import { Notice } from './ui'

interface Props {
  appName: string
  accounts: Account[]
  categories: Category[]
  suggestions: Suggestion[]
  version: number
  month: string
  onMonth: (month: string) => void
  onChanged: () => void
}

export function Home({ appName, accounts, categories, suggestions, version, month, onMonth, onChanged }: Props) {
  const [last, setLast] = useState<{ expense: Expense; undoFailed?: boolean }>()
  const { data, failure, stale, retry } = useApi<Summary>(`/summary?month=${month}`, version)

  const undo = async (expense: Expense) => {
    try {
      await deleteExpense(expense.id)
      setLast(undefined)
      onChanged()
    } catch {
      setLast({ expense, undoFailed: true })
    }
  }

  const arrow = 'grid size-11 place-items-center rounded-lg text-2xl active:bg-line focus-visible:outline-2 focus-visible:outline-coin'
  const biggest = Math.max(1, ...(data?.categories.map((c) => c.amount_cents) ?? []))

  return (
    <>
      <header className="bg-note text-white">
        <div className="mx-auto max-w-xl px-5 pt-[calc(env(safe-area-inset-top)+0.9rem)] pb-5">
          <h1 className="mb-3 flex items-center gap-2 font-semibold">
            <img src="/public/icon-192.png" alt="" className="size-7 rounded-md" />
            {appName}
          </h1>
          <ExpenseForm
            accounts={accounts}
            categories={categories}
            suggestions={suggestions}
            onSaved={(expense) => {
              setLast({ expense })
              // Show the month the expense went to, so its effect is visible.
              onMonth(monthOf(expense.date))
              onChanged()
            }}
          />
          <div role="status">
            {last && (
              <p className="mt-3 flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  {last.undoFailed
                    ? 'Não foi possível anular. Tenta outra vez.'
                    : `Guardado: ${last.expense.description || last.expense.category}, ${formatCents(last.expense.amount_cents)}`}
                </span>
                <button
                  type="button"
                  onClick={() => undo(last.expense)}
                  className="min-h-11 shrink-0 px-2 font-semibold text-coin underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-coin"
                >
                  Anular
                </button>
              </p>
            )}
          </div>
        </div>
        <div className="coin-edge" />
      </header>

      <main className="mx-auto max-w-xl px-5">
        <div className="mt-4 -mx-2 flex items-center justify-between">
          <button type="button" className={arrow} aria-label="Mês anterior" onClick={() => onMonth(addMonths(month, -1))}>‹</button>
          <h2 className="text-lg font-semibold">{monthName(month)}</h2>
          <button type="button" className={arrow} aria-label="Mês seguinte" onClick={() => onMonth(addMonths(month, 1))}>›</button>
        </div>

        {failure && <Notice failure={failure} onRetry={retry} />}
        {data && !stale && (
          <>
            <p className="mt-1 flex items-baseline justify-between gap-3">
              <span className="text-soft">Total gasto</span>
              <span className="text-3xl font-bold tracking-tight tabular-nums">{formatCents(data.total_cents)}</span>
            </p>
            {data.categories.length === 0 && (
              <p className="mt-6 text-soft">
                {month === monthOf(today())
                  ? 'Ainda não há despesas este mês. Regista a primeira aqui em cima.'
                  : 'Não há despesas neste mês.'}
              </p>
            )}
            <ul className="mt-3">
              {data.categories.map((c) => (
                <li key={c.id}>
                  <a
                    href={`#/historico?categoria=${c.id}&mes=${month}`}
                    className="block rounded-md py-2.5 active:bg-line focus-visible:outline-2 focus-visible:outline-coin"
                  >
                    <span className="flex justify-between gap-4">
                      <span className="min-w-0 truncate">{c.name}</span>
                      <span className="font-semibold tabular-nums">{formatCents(c.amount_cents)}</span>
                    </span>
                    <span aria-hidden className="mt-1.5 block h-1.5 rounded-full bg-line">
                      <span
                        className="block h-full rounded-full bg-coin"
                        style={{ width: `${(Math.max(0, c.amount_cents) / biggest) * 100}%` }}
                      />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </>
  )
}
