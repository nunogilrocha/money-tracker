import { useState } from 'react'
import type { Account, Category, Movement, Suggestion } from './api'
import { dayName } from './dates'
import { amountOf, detailOf, titleOf } from './movement'
import { MovementForm } from './MovementForm'
import { EditSheet, Row } from './MovementList'
import { queueDelete, useOutbox } from './outbox'
import { band, textLink } from './styles'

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
      <div className="mx-auto max-w-xl px-5 pt-4">
        <MovementForm
          type="expense"
          title="Registar"
          accounts={accounts}
          categories={categories}
          suggestions={suggestions}
          onSaved={setLast}
        />
        <div role="status">
          {last && (
            <p className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-band px-3">
              <span className="min-w-0 truncate">Guardado: {titleOf(last)}, {amountOf(last)}</span>
              <button
                type="button"
                onClick={() => { queueDelete(last.id); setLast(undefined) }}
                className={`font-semibold ${textLink}`}
              >
                Anular
              </button>
            </p>
          )}
        </div>
      </div>

      {latest.length > 0 && (
        <main className="mx-auto max-w-xl px-5 pt-5">
          <div className={band}>
            <h2>Últimos registos</h2>
            <a href="#/historico" className={`font-normal ${textLink}`}>Ver todos</a>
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
