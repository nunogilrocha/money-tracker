import { useId, useRef, useState, type FormEvent } from 'react'
import { saveMovement, type Account, type Category, type EntryType, type Movement, type Suggestion } from './api'
import { today } from './dates'
import { explain } from './errors'
import { byGroup } from './groups'
import { centsToInput, parseAmount } from './money'
import { queueSave } from './outbox'
import { bestMatch, matches } from './suggest'

interface Props {
  type: EntryType
  accounts: Account[]
  categories: Category[]
  suggestions: Suggestion[]
  /** The movement to edit. Without it, the form adds a new one. */
  movement?: Movement
  /** The movement being edited has not reached the server yet. */
  pending?: boolean
  /** Accounts chosen to start with, for a new movement. */
  from?: number
  to?: number
  onSaved: (saved: Movement) => void
}

const TEXT = {
  expense: { save: 'Guardar despesa', description: 'Onde ou em quê?' },
  income: { save: 'Guardar rendimento', description: 'De onde veio? (opcional)' },
  transfer: { save: 'Guardar transferência', description: 'Nota (opcional)' },
}

const field =
  'w-full min-w-0 rounded-lg bg-white/10 px-3 text-white placeholder:text-white/60 ' +
  'focus-visible:outline-2 focus-visible:outline-coin'

export function MovementForm({ type, accounts, categories, suggestions, movement, pending, from, to, onSaved }: Props) {
  // Kept until the save succeeds, so trying again cannot add it twice.
  const id = useRef(movement?.id ?? crypto.randomUUID())
  const amountInput = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const text = (value?: number | null) => (value == null ? '' : String(value))
  const [amount, setAmount] = useState(movement ? centsToInput(Math.abs(movement.amount_cents)) : '')
  const [description, setDescription] = useState(movement?.description ?? '')
  // Empty means "not chosen by hand": the suggestion decides.
  const [category, setCategory] = useState(text(movement?.category_id))
  const [account, setAccount] = useState(text(movement?.account_id ?? from))
  const [toAccount, setToAccount] = useState(text(movement?.to_account_id ?? to))
  const [date, setDate] = useState(movement?.date ?? '')
  const [refund, setRefund] = useState(movement ? movement.amount_cents < 0 : false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const known = suggestions.filter((s) => s.type === type)
  const offered = movement || type === 'transfer' ? [] : matches(description, known)
  const suggested = bestMatch(description, known)
  const openAccounts = accounts.filter((a) => !a.hidden)
  const categoryId = category || text(suggested?.category_id)
  const accountId = account || text(suggested?.account_id ?? openAccounts[0]?.id)
  // Something old may use a category or account that is now hidden: keep it in the list.
  const groups = byGroup(categories.filter((c) =>
    c.kind === type && (!c.hidden || c.id === movement?.category_id)))
  const accountOptions = accounts
    .filter((a) => !a.hidden || a.id === movement?.account_id || a.id === movement?.to_account_id)
    .map((a) => <option key={a.id} value={a.id}>{a.name}</option>)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const cents = parseAmount(amount)
    if (cents === null) {
      setError('Escreve um valor, por exemplo 12,50.')
      amountInput.current?.focus()
      return
    }
    if (type !== 'transfer' && !categoryId) return setError('Escolhe a categoria.')
    if (type === 'transfer' && !toAccount) return setError('Escolhe para que conta vai o dinheiro.')
    if (type === 'transfer' && toAccount === accountId) return setError('Escolhe duas contas diferentes.')
    setSaving(true)
    setError('')
    try {
      const input = {
        type,
        date: date || today(),
        amount_cents: refund ? -cents : cents,
        description: description.trim(),
        category_id: type === 'transfer' ? null : Number(categoryId),
        account_id: Number(accountId),
        to_account_id: type === 'transfer' ? Number(toAccount) : null,
      }
      const nameOf = (list: { id: number; name: string }[], key: number | null) =>
        list.find((x) => x.id === key)?.name ?? null
      const saved: Movement = {
        ...input,
        id: id.current,
        category: nameOf(categories, input.category_id),
        account: nameOf(accounts, input.account_id) ?? '',
        to_account: nameOf(accounts, input.to_account_id),
      }
      // New ones are stored on the phone and sent in the background.
      if (!movement || pending) queueSave(saved)
      else await saveMovement(id.current, input)
      if (!movement) {
        id.current = crypto.randomUUID()
        setAmount('')
        setDescription('')
        setCategory('')
        setAccount('')
        setDate('')
        setRefund(false)
      }
      onSaved(saved)
    } catch (err) {
      setError(explain(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="on-green text-white [color-scheme:dark]">
      <label className="flex items-baseline gap-2 border-b-2 border-white/25 focus-within:border-coin">
        <span className="sr-only">Valor em euros</span>
        <input
          ref={amountInput}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="next"
          placeholder="0,00"
          aria-describedby={error ? errorId : undefined}
          className="w-full min-w-0 bg-transparent py-1 text-5xl font-bold tracking-tight tabular-nums outline-none placeholder:text-white/35"
        />
        <span aria-hidden className="text-3xl font-semibold text-white/60">€</span>
      </label>

      <label className="mt-4 block">
        <span className="sr-only">Descrição</span>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          autoComplete="off"
          enterKeyHint="done"
          maxLength={120}
          placeholder={TEXT[type].description}
          className={`${field} h-12`}
        />
      </label>

      {offered.length > 0 && (
        <div className="-mx-5 mt-1 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none]" aria-label="Sugestões" role="group">
          {offered.map((s) => (
            <button
              key={s.description}
              type="button"
              onClick={() => {
                setDescription(s.description)
                setCategory('')
                setAccount('')
                if (!amount) amountInput.current?.focus()
              }}
              className="min-h-10 max-w-56 shrink-0 truncate rounded-full border border-white/30 px-3.5 text-sm active:bg-white/15 focus-visible:outline-2 focus-visible:outline-coin"
            >
              {s.description}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        {type !== 'transfer' && (
          <label className="min-w-0">
            <span className="sr-only">Categoria</span>
            <select value={categoryId} onChange={(e) => setCategory(e.target.value)} className={`${field} h-11`}>
              <option value="" disabled>Categoria</option>
              {groups.map((g) => (
                <optgroup key={g.name} label={g.name}>
                  {g.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        <label className="min-w-0">
          <span className={type === 'transfer' ? 'text-sm text-white/75' : 'sr-only'}>
            {type === 'transfer' ? 'Sai de' : 'Conta'}
          </span>
          <select value={accountId} onChange={(e) => setAccount(e.target.value)} className={`${field} h-11`}>
            {accountOptions}
          </select>
        </label>
        {type === 'transfer' && (
          <label className="min-w-0">
            <span className="text-sm text-white/75">Entra em</span>
            <select value={toAccount} onChange={(e) => setToAccount(e.target.value)} className={`${field} h-11`}>
              <option value="" disabled>Conta</option>
              {accountOptions}
            </select>
          </label>
        )}
        <label className="min-w-0">
          <span className="sr-only">Data</span>
          <input
            type="date"
            value={date || today()}
            min="2000-01-01"
            max="2099-12-31"
            onChange={(e) => setDate(e.target.value)}
            className={`${field} h-11 appearance-none`}
          />
        </label>
        {type === 'expense' && (
          <label className="flex min-h-11 items-center gap-2.5 px-2">
            <input
              type="checkbox"
              checked={refund}
              onChange={(e) => setRefund(e.target.checked)}
              className="size-5 accent-coin"
            />
            Devolução
          </label>
        )}
      </div>

      {error && <p id={errorId} role="alert" className="mt-3 font-medium text-[#ffd98a]">{error}</p>}

      <button
        type="submit"
        disabled={saving}
        className="mt-4 min-h-13 w-full rounded-lg bg-coin text-lg font-bold text-note active:brightness-90 disabled:opacity-60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {saving ? 'A guardar…' : movement ? 'Guardar alterações' : TEXT[type].save}
      </button>
    </form>
  )
}
