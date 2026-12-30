import { useId, useRef, useState, type FormEvent } from 'react'
import { saveMovement, type Account, type Category, type EntryType, type Movement, type Suggestion } from './api'
import { today } from './dates'
import { explain } from './errors'
import { byGroup } from './groups'
import { centsToInput, parseAmount } from './money'
import { isRefund } from './movement'
import { queueSave } from './outbox'
import { chip, chipOff, mainButton, textInput } from './styles'
import { bestMatch, fold, matches } from './suggest'
import { Banknote, PageTitle, Segments } from './ui'

interface Props {
  type: EntryType
  /** Makes this a page of its own, with a choice between spending and money in. `type` is where it starts. */
  title?: string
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
  income: { save: 'Guardar entrada', description: 'De quem ou de quê? (opcional)' },
  transfer: { save: 'Guardar transferência', description: 'Nota (opcional)' },
}

export function MovementForm({ type, title, accounts, categories, suggestions, movement, pending, from, to, onSaved }: Props) {
  // Kept until the save succeeds, so trying again cannot add it twice.
  const id = useRef(movement?.id ?? crypto.randomUUID())
  const amountInput = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const text = (value?: number | null) => (value == null ? '' : String(value))
  // Money back from an expense is entered as money in, with an expense category.
  const [mode, setMode] = useState(movement && isRefund(movement) ? 'income' : type)
  const [amount, setAmount] = useState(movement ? centsToInput(Math.abs(movement.amount_cents)) : '')
  const [description, setDescription] = useState(movement?.description ?? '')
  // Empty means "not chosen by hand": the suggestion decides.
  const [category, setCategory] = useState(text(movement?.category_id))
  const [account, setAccount] = useState(text(movement?.account_id ?? from))
  const [toAccount, setToAccount] = useState(text(movement?.to_account_id ?? to))
  const [date, setDate] = useState(movement?.date ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // For money in, past expenses are only offered once something is typed.
  const known = [
    ...suggestions.filter((s) => s.type === mode),
    ...(mode === 'income' && description.trim() ? suggestions.filter((s) => s.type === 'expense') : []),
  ]
  const offered = movement || mode === 'transfer' ? [] : matches(description, known)
    .filter((s, i, all) => all.findIndex((x) => fold(x.description) === fold(s.description)) === i)
  const suggested = bestMatch(description, known)
  const openAccounts = accounts.filter((a) => !a.hidden)
  const categoryId = category || text(suggested?.category_id)
  const accountId = account || text(suggested?.account_id ?? openAccounts[0]?.id)
  // Something old may use a category or account that is now hidden: keep it in the list.
  const offeredCategories = (kind: Category['kind']) => categories.filter((c) =>
    c.kind === kind && (!c.hidden || c.id === movement?.category_id))
  const groups = byGroup(offeredCategories(mode === 'income' ? 'income' : 'expense'))
  if (mode === 'income') {
    const spending = byGroup(offeredCategories('expense')).flatMap((g) => g.items)
    groups.push({ name: 'Devolução de uma despesa', items: spending })
  }
  const refunded = mode === 'income'
    ? categories.find((c) => String(c.id) === categoryId && c.kind === 'expense')
    : undefined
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
    if (mode !== 'transfer' && !categoryId) return setError('Escolhe a categoria.')
    if (mode === 'transfer' && !toAccount) return setError('Escolhe para que conta vai o dinheiro.')
    if (mode === 'transfer' && toAccount === accountId) return setError('Escolhe duas contas diferentes.')
    setSaving(true)
    setError('')
    try {
      const input = {
        type: refunded ? 'expense' : mode,
        date: date || today(),
        amount_cents: refunded ? -cents : cents,
        description: description.trim(),
        category_id: mode === 'transfer' ? null : Number(categoryId),
        account_id: Number(accountId),
        to_account_id: mode === 'transfer' ? Number(toAccount) : null,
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
        setMode(type)
      }
      onSaved(saved)
    } catch (err) {
      setError(explain(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      {title && (
        <PageTitle title={title}>
          <Segments
            label="O que queres registar"
            value={mode === 'income' ? 'income' : 'expense'}
            options={[{ value: 'expense', label: 'Despesa' }, { value: 'income', label: 'Entrada' }]}
            onChange={(v) => { setMode(v); setCategory(''); setError('') }}
          />
        </PageTitle>
      )}
      <Banknote className="mt-3 outline-bar focus-within:outline-2">
        <label className="flex items-center">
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
            className="h-20 w-full min-w-0 bg-transparent pl-5 text-5xl font-bold tracking-tight tabular-nums outline-none placeholder:text-soft/70"
          />
          {/* In the middle of the rosette. */}
          <span aria-hidden className="mr-4 w-20 shrink-0 text-center text-3xl font-bold">€</span>
        </label>
      </Banknote>

      <label className="mt-3 block">
        <span className="sr-only">Descrição</span>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          autoComplete="off"
          enterKeyHint="done"
          maxLength={120}
          placeholder={TEXT[mode].description}
          className={textInput}
        />
      </label>

      {offered.length > 0 && (
        <div className="-mx-5 mt-1 flex gap-2 overflow-x-auto px-5 py-1.5 [scrollbar-width:none]" aria-label="Sugestões" role="group">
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
              className={`${chip} ${chipOff}`}
            >
              {s.description}
            </button>
          ))}
        </div>
      )}

      <div className={`${offered.length > 0 ? 'mt-1' : 'mt-3'} grid grid-cols-2 gap-3`}>
        {mode !== 'transfer' && (
          <label className="col-span-2 min-w-0">
            <span className="sr-only">Categoria</span>
            <select value={categoryId} onChange={(e) => setCategory(e.target.value)} className={`${textInput} ${categoryId ? '' : 'text-soft'}`}>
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
          <span className={mode === 'transfer' ? 'text-sm text-soft' : 'sr-only'}>
            {mode === 'transfer' ? 'Sai de' : 'Conta'}
          </span>
          <select value={accountId} onChange={(e) => setAccount(e.target.value)} className={textInput}>
            {accountOptions}
          </select>
        </label>
        {mode === 'transfer' && (
          <label className="min-w-0">
            <span className="text-sm text-soft">Entra em</span>
            <select value={toAccount} onChange={(e) => setToAccount(e.target.value)} className={`${textInput} ${toAccount ? '' : 'text-soft'}`}>
              <option value="" disabled>Conta</option>
              {accountOptions}
            </select>
          </label>
        )}
        <label className={mode === 'transfer' ? 'col-span-2 min-w-0' : 'min-w-0'}>
          <span className="sr-only">Data</span>
          <input
            type="date"
            value={date || today()}
            min="2000-01-01"
            max="2099-12-31"
            onChange={(e) => setDate(e.target.value)}
            className={textInput}
          />
        </label>
      </div>

      {refunded && (
        <p className="mt-2 text-sm text-soft">
          Desconta no que gastaram em {refunded.name}. Não conta como entrada no resumo.
        </p>
      )}
      {error && <p id={errorId} role="alert" className="mt-3 font-medium text-alert">{error}</p>}

      <button
        type="submit"
        disabled={saving}
        className={`mt-4 h-14 w-full text-lg ${mainButton}`}
      >
        {saving ? 'A guardar…' : movement ? 'Guardar alterações' : TEXT[mode].save}
      </button>
    </form>
  )
}
