import type { Summary } from './api'
import { addMonths, monthName, monthOf, periodName, today } from './dates'
import type { Failure } from './hooks'
import { formatCents } from './money'
import { Notice } from './ui'

interface Props {
  /** The month in view, also while the whole year is shown. */
  month: string
  /** What `data` is about: the month, or its year. */
  period: string
  yearly: boolean
  data?: Summary
  failure?: Failure
  stale: boolean
  retry: () => void
  onYearly: (yearly: boolean) => void
  onMonth: (month: string) => void
}

const focus = 'focus-visible:outline-2 focus-visible:outline-bar'

export function Spending({ month, period, yearly, data, failure, stale, retry, onYearly, onMonth }: Props) {
  const step = yearly ? 12 : 1
  const unit = yearly ? 'Ano' : 'Mês'
  const isNow = yearly ? period === today().slice(0, 4) : period === monthOf(today())
  const biggest = Math.max(1, ...(data?.categories.map((c) => c.amount_cents) ?? []))
  const arrow = `grid size-11 place-items-center rounded-lg active:bg-line ${focus}`

  return (
    <main className="mx-auto max-w-xl px-5">
      <div className="mt-4 flex items-center justify-between gap-2">
        <div className="-ml-3 flex min-w-0 items-center">
          <button type="button" className={arrow} aria-label={`${unit} anterior`} onClick={() => onMonth(addMonths(month, -step))}>
            <Chevron left />
          </button>
          <h2 className="truncate text-lg font-semibold">{periodName(period)}</h2>
          <button type="button" className={arrow} aria-label={`${unit} seguinte`} onClick={() => onMonth(addMonths(month, step))}>
            <Chevron />
          </button>
        </div>
        <div role="group" aria-label="Período" className="flex shrink-0 rounded-lg bg-line p-1">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={yearly === value}
              onClick={() => onYearly(value)}
              className={`min-h-10 rounded-md px-3.5 ${focus} ${yearly === value ? 'bg-paper font-semibold' : 'text-soft'}`}
            >
              {value ? 'Ano' : 'Mês'}
            </button>
          ))}
        </div>
      </div>

      {failure && <Notice failure={failure} onRetry={retry} />}
      {data && !stale && (
        <>
          <p className="mt-2 text-soft">Total gasto</p>
          <p className="text-4xl font-bold tracking-tight tabular-nums">{formatCents(data.total_cents)}</p>

          {data.months && data.categories.length > 0 && (
            <Months
              year={period}
              months={data.months}
              onOpen={(m) => { onYearly(false); onMonth(m) }}
            />
          )}
          {data.categories.length === 0 && (
            <p className="mt-5 text-soft">
              {isNow
                ? `Ainda não há despesas este ${unit.toLowerCase()}. Regista a primeira aqui em cima.`
                : `Não há despesas neste ${unit.toLowerCase()}.`}
            </p>
          )}

          <ul className="mt-4">
            {data.categories.map((c) => (
              <li key={c.id}>
                <a
                  href={`#/historico?categoria=${c.id}&periodo=${period}`}
                  className={`block rounded-md py-2.5 active:bg-line ${focus}`}
                >
                  <span className="flex justify-between gap-4">
                    <span className="min-w-0 truncate">{c.name}</span>
                    <span className="font-semibold tabular-nums">{formatCents(c.amount_cents)}</span>
                  </span>
                  <span aria-hidden className="mt-1.5 block h-1.5 rounded-full bg-line">
                    <span
                      className="block h-full rounded-full bg-bar"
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
  )
}

/** One column per month. Tapping a column opens that month. */
function Months({ year, months, onOpen }: { year: string; months: number[]; onOpen: (month: string) => void }) {
  const top = Math.max(1, ...months)
  const now = monthOf(today())
  const highest = months.indexOf(Math.max(...months))
  // Months still to come would drag the average down.
  const counted = months.filter((cents, i) => cents !== 0 || `${year}-${String(i + 1).padStart(2, '0')}` <= now)
  const first = counted.findIndex((cents) => cents !== 0)
  const lived = counted.slice(first)
  const average = Math.round(lived.reduce((a, b) => a + b, 0) / Math.max(1, lived.length))

  return (
    <>
      <p className="mt-1 text-soft">
        Média por mês: <span className="tabular-nums">{formatCents(average)}</span>
      </p>
      <ul className="mt-4 grid grid-cols-12 border-b border-line pt-6">
        {months.map((cents, i) => {
          const month = `${year}-${String(i + 1).padStart(2, '0')}`
          const name = monthName(month)
          return (
            <li key={month}>
              <button
                type="button"
                onClick={() => onOpen(month)}
                aria-label={`${name}, ${formatCents(cents)}`}
                title={`${name}: ${formatCents(cents)}`}
                className={`group flex w-full flex-col items-center rounded-md ${focus}`}
              >
                <span className="flex h-28 w-full items-end justify-center">
                  <span
                    className="relative w-4 rounded-t-[4px] bg-bar group-hover:opacity-80 group-active:opacity-80 sm:w-6"
                    style={{ height: cents > 0 ? `max(3px, ${(cents / top) * 100}%)` : 0 }}
                  >
                    {i === highest && cents > 0 && (
                      <span
                        className={`absolute bottom-full mb-1 text-sm font-semibold whitespace-nowrap tabular-nums ${i < 4 ? 'left-0' : i > 7 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}
                      >
                        {formatCents(cents)}
                      </span>
                    )}
                  </span>
                </span>
                <span className={`grid h-8 place-items-center text-sm ${month === now ? 'font-bold' : 'text-soft'}`}>
                  {name.charAt(0)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Chevron({ left = false }: { left?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`size-6 ${left ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 5 7 7-7 7" />
    </svg>
  )
}
