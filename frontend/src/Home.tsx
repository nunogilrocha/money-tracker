import { useState } from 'react'
import type { Account, Category, Movement, Suggestion, Summary } from './api'
import { monthOf } from './dates'
import { useApi } from './hooks'
import { formatCents } from './money'
import { MovementForm } from './MovementForm'
import { queueDelete } from './outbox'
import { Spending } from './Spending'

interface Props {
  appName: string
  accounts: Account[]
  categories: Category[]
  suggestions: Suggestion[]
  version: number
  month: string
  onMonth: (month: string) => void
}

export function Home({ appName, accounts, categories, suggestions, version, month, onMonth }: Props) {
  const [last, setLast] = useState<Movement>()
  const [yearly, setYearly] = useState(false)
  const period = yearly ? month.slice(0, 4) : month
  const { data, failure, stale, retry } = useApi<Summary>(`/summary?period=${period}`, version)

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
              setLast(expense)
              // Show the period the expense went to, so its effect is visible.
              onMonth(monthOf(expense.date))
            }}
          />
          <div role="status">
            {last && (
              <p className="mt-3 flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  Guardado: {last.description || last.category}, {formatCents(last.amount_cents)}
                </span>
                <button
                  type="button"
                  onClick={() => { queueDelete(last.id); setLast(undefined) }}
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
