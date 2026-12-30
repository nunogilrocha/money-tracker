import { useState } from 'react'
import { deleteMovement, type Account, type Category, type Movement, type Suggestion, type Summary } from './api'
import { monthOf } from './dates'
import { useApi } from './hooks'
import { formatCents } from './money'
import { MovementForm } from './MovementForm'
import { Spending } from './Spending'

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
  const [last, setLast] = useState<{ expense: Movement; undoFailed?: boolean }>()
  const [yearly, setYearly] = useState(false)
  const period = yearly ? month.slice(0, 4) : month
  const { data, failure, stale, retry } = useApi<Summary>(`/summary?period=${period}`, version)

  const undo = async (expense: Movement) => {
    try {
      await deleteMovement(expense.id)
      setLast(undefined)
      onChanged()
    } catch {
      setLast({ expense, undoFailed: true })
    }
  }

  return (
    <>
      <header className="bg-note text-white">
        <div className="mx-auto max-w-xl px-5 pt-[calc(env(safe-area-inset-top)+0.9rem)] pb-5">
          <h1 className="mb-3 flex items-center gap-2 font-semibold">
            <img src="/public/icon-192.png" alt="" className="size-7 rounded-md" />
            {appName}
          </h1>
          <MovementForm
            type="expense"
            accounts={accounts}
            categories={categories}
            suggestions={suggestions}
            onSaved={(expense) => {
              setLast({ expense })
              // Show the period the expense went to, so its effect is visible.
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

      <Spending period={period} data={data} failure={failure} stale={stale} retry={retry}
        yearly={yearly} onYearly={setYearly} onMonth={onMonth} month={month} />
    </>
  )
}
