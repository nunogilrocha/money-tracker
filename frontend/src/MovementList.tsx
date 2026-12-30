import { useState } from 'react'
import { deleteMovement, type Account, type Category, type Movement } from './api'
import { explain } from './errors'
import { amountOf, detailOf, isRefund, titleOf } from './movement'
import { MovementForm } from './MovementForm'
import { queueDelete } from './outbox'
import { focusRing } from './styles'
import { Sheet } from './ui'

export function Row({ movement: m, accountId = null, detail, problem, onOpen }: {
  movement: Movement
  /** Show the effect on this account. */
  accountId?: string | null
  /** Shown under the title, in place of the category and account. */
  detail?: string
  /** Something to fix, shown instead of the detail. */
  problem?: string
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
        <span className={`block text-sm ${problem ? 'text-alert' : 'truncate text-soft'}`}>{problem ?? detail ?? detailOf(m)}</span>
      </span>
      <span className={`shrink-0 font-semibold tabular-nums ${m.type === 'income' || isRefund(m) ? 'text-gain' : m.type === 'expense' ? '' : 'text-soft'}`}>
        {amountOf(m, accountId)}
      </span>
    </button>
  )
}

export function EditSheet({ movement, pending, accounts, categories, onClose, onChanged }: {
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
    expense: isRefund(movement) ? 'Editar devolução' : 'Editar despesa', income: 'Editar entrada', transfer: 'Editar transferência', adjustment: 'Acerto de saldo',
  }[type]

  const remove = async () => {
    if (!confirm(`Apagar "${titleOf(movement)}", ${amountOf(movement)}?`)) return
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
            O saldo de {movement.account} foi acertado em {amountOf(movement)}. Se foi engano, apaga o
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
