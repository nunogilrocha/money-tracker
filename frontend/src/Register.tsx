import { useState } from 'react'
import type { Account, Category, Movement, Suggestion } from './api'
import { dayName } from './dates'
import { amountOf, detailOf, titleOf } from './movement'
import { MovementForm } from './MovementForm'
import { EditSheet, Row } from './MovementList'
import { queueDelete, useOutbox } from './outbox'
import { focusRing } from './styles'

const SHOWN = 5

interface Props {
  accounts: Account[]
  categories: Category[]
  suggestions: Suggestion[]
  /** The latest movements on the server, newest first. */
  recent: Movement[]
  onChanged: () => void
}

export function Register({ accounts, categories, suggestions, recent, onChanged }: Props) {
  const [last, setLast] = useState<Movement>()
  const [editing, setEditing] = useState<Movement>()
  const { entries, problem } = useOutbox()
  const waiting = entries.flatMap((e) => e.movement ?? []).reverse()
  const latest = [...waiting, ...recent.filter((m) => !entries.some((e) => e.id === m.id))].slice(0, SHOWN)

  return (
    <>
      <div className="bg-note text-white">
        <div className="mx-auto max-w-xl px-5 pb-5">
          <h1 className="sr-only">Registar</h1>
          <MovementForm
            type="expense"
            switchable
            accounts={accounts}
            categories={categories}
            suggestions={suggestions}
            onSaved={setLast}
          />
          <div role="status">
            {last && (
              <p className="mt-3 flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">Guardado: {titleOf(last)}, {amountOf(last)}</span>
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
      </div>

      {latest.length > 0 && (
        <main className="mx-auto max-w-xl px-5 pt-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-soft">Últimos registos</h2>
            <a href="#/historico" className={`inline-flex min-h-11 items-center underline underline-offset-4 ${focusRing}`}>Ver todos</a>
          </div>
          <ul className="divide-y divide-line">
            {latest.map((m) => {
              const when = problem && waiting.includes(m) ? 'Por enviar' : dayName(m.date)
              return (
                <li key={m.id}>
                  <Row movement={m} detail={`${when}, ${detailOf(m)}`} onOpen={() => setEditing(m)} />
                </li>
              )
            })}
          </ul>
        </main>
      )}

      {editing && (
        <EditSheet
          key={editing.id}
          movement={editing}
          pending={waiting.some((m) => m.id === editing.id)}
          accounts={accounts}
          categories={categories}
          onClose={() => setEditing(undefined)}
          onChanged={() => {
            // The message above could now be about something that changed.
            if (last?.id === editing.id) setLast(undefined)
            setEditing(undefined)
            onChanged()
          }}
        />
      )}
    </>
  )
}
