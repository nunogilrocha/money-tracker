import type { Summary as SummaryData } from './api'
import { addMonths, monthName, monthOf, periodName, today } from './dates'
import { useApi } from './hooks'
import { formatCents } from './money'
import { useOutbox } from './outbox'
import { focusRing } from './styles'
import { Chevron, Notice, Segments } from './ui'

interface Props {
  /** The month in view, also while the whole year is shown. */
  month: string
  yearly: boolean
  version: number
  onYearly: (yearly: boolean) => void
  onMonth: (month: string) => void
}

/** Spending by category, for a month or a year. */
export function Summary({ month, yearly, version, onYearly, onMonth }: Props) {
  const period = yearly ? month.slice(0, 4) : month
  const { data, failure, stale, retry } = useApi<SummaryData>(`/summary?period=${period}`, version)
  const step = yearly ? 12 : 1
  const unit = yearly ? 'Ano' : 'Mês'
  const outbox = useOutbox()
  // Sending normally takes a moment: only worth a mention when something is wrong.
  const waiting = outbox.problem
    ? outbox.entries.reduce((sum, { movement: m }) =>
      sum + (m?.type === 'expense' && m.date.startsWith(period) ? m.amount_cents : 0), 0)
    : 0
  const isNow = yearly ? period === today().slice(0, 4) : period === monthOf(today())
  const biggest = Math.max(1, ...(data?.categories.map((c) => c.amount_cents) ?? []))
  const arrow = `grid size-11 place-items-center rounded-lg active:bg-line ${focusRing}`

  return (
    <main className="mx-auto max-w-xl px-5 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Resumo</h1>
        <Segments
          label="Período"
          value={yearly ? 'ano' : 'mes'}
          options={[{ value: 'mes', label: 'Mês' }, { value: 'ano', label: 'Ano' }]}
          onChange={(v) => onYearly(v === 'ano')}
        />
      </div>
      <div className="-mx-3 mt-3 flex items-center justify-between">
        <button type="button" className={arrow} aria-label={`${unit} anterior`} onClick={() => onMonth(addMonths(month, -step))}>
          <Chevron to="left" />
        </button>
        <h2 className="truncate text-lg font-semibold">{periodName(period)}</h2>
        <button type="button" className={arrow} aria-label={`${unit} seguinte`} onClick={() => onMonth(addMonths(month, step))}>
          <Chevron to="right" />
        </button>
      </div>

      {failure && stale && <Notice failure={failure} onRetry={retry} />}
      {data && !stale && (
        <>
          <p className="mt-2 text-soft">Total gasto</p>
          <p className="text-4xl font-bold tracking-tight tabular-nums">{formatCents(data.total_cents)}</p>

          {waiting !== 0 && <p className="text-sm text-soft">Falta juntar {formatCents(waiting)} por enviar</p>}
          <div className="mt-3 grid grid-cols-2 border-y border-line py-2.5">
            <a href={`#/historico?tipo=income&periodo=${period}`} className={`rounded-md active:bg-line ${focusRing}`}>
              <span className="block text-sm text-soft">Entrou</span>
              <span className="font-semibold tabular-nums">{formatCents(data.income_cents)}</span>
            </a>
            <p className="border-l border-line pl-4">
              <span className="block text-sm text-soft">Balanço</span>
              <span className="font-semibold tabular-nums">{formatCents(data.income_cents - data.total_cents)}</span>
            </p>
          </div>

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
                ? `Ainda não há despesas este ${unit.toLowerCase()}.`
                : `Não há despesas neste ${unit.toLowerCase()}.`}
            </p>
          )}

          <ul className="mt-4">
            {data.categories.map((c) => (
              <li key={c.id}>
                <a
                  href={`#/historico?categoria=${c.id}&periodo=${period}`}
                  className={`block rounded-md py-2.5 active:bg-line ${focusRing}`}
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
                className={`group flex w-full flex-col items-center rounded-md ${focusRing}`}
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
