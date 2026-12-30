import { useId, useRef, useState, type FormEvent } from 'react'
import { saveExpense, type Account, type Category, type Expense, type Suggestion } from './api'
import { today } from './dates'
import { failureOf } from './hooks'
import { centsToInput, parseAmount } from './money'
import { bestMatch, matches } from './suggest'

interface Props {
  accounts: Account[]
  categories: Category[]
  suggestions: Suggestion[]
  /** The expense to edit. Without it, the form adds a new one. */
  expense?: Expense
  onSaved: (saved: Expense) => void
}

const field =
  'w-full min-w-0 rounded-lg bg-white/10 px-3 text-white placeholder:text-white/60 ' +
  'focus-visible:outline-2 focus-visible:outline-coin'

export function ExpenseForm({ accounts, categories, suggestions, expense, onSaved }: Props) {
  // Kept until the save succeeds, so trying again cannot add the expense twice.
  const id = useRef(expense?.id ?? crypto.randomUUID())
  const amountInput = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const [amount, setAmount] = useState(expense ? centsToInput(Math.abs(expense.amount_cents)) : '')
  const [description, setDescription] = useState(expense?.description ?? '')
  // Empty means "not chosen by hand": the suggestion decides.
  const [category, setCategory] = useState(expense ? String(expense.category_id) : '')
  const [account, setAccount] = useState(expense ? String(expense.account_id) : '')
  const [date, setDate] = useState(expense?.date ?? '')
  const [refund, setRefund] = useState(expense ? expense.amount_cents < 0 : false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const suggested = bestMatch(description, suggestions)
  const categoryId = category || String(suggested?.category_id ?? '')
  const accountId = account || String(suggested?.account_id ?? accounts[0]?.id ?? '')
  const expenseCategories = categories.filter((c) => c.kind === 'expense')
  const groups = [...new Set(expenseCategories.map((c) => c.group_name))]
  // An old expense may use a category or account that is now hidden.
  const oldCategory = expense && !expenseCategories.some((c) => c.id === expense.category_id)
  const oldAccount = expense && !accounts.some((a) => a.id === expense.account_id)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const cents = parseAmount(amount)
    if (cents === null) {
      setError('Escreve um valor, por exemplo 12,50.')
      amountInput.current?.focus()
      return
    }
    if (!categoryId) return setError('Escolhe a categoria.')
    setSaving(true)
    setError('')
    try {
      const saved = await saveExpense(id.current, {
        date: date || today(),
        amount_cents: refund ? -cents : cents,
        description,
        category_id: Number(categoryId),
        account_id: Number(accountId),
      })
      if (!expense) {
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
      setError(failureOf(err) === 'login'
        ? 'A tua sessão terminou. Abre a app outra vez para entrar.'
        : 'Não ficou guardada. Verifica a ligação e tenta outra vez.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="text-white [color-scheme:dark]">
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
          placeholder="Onde ou em quê?"
          className={`${field} h-12`}
        />
      </label>

      {!expense && matches(description, suggestions).length > 0 && (
        <div className="-mx-5 mt-1 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none]" aria-label="Sugestões" role="group">
          {matches(description, suggestions).map((s) => (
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
        <label className="min-w-0">
          <span className="text-sm text-white/70">Categoria</span>
          <select value={categoryId} onChange={(e) => setCategory(e.target.value)} className={`${field} h-11`}>
            <option value="" disabled>Escolher</option>
            {oldCategory && <option value={expense.category_id}>{expense.category}</option>}
            {groups.map((group) => (
              <optgroup key={group} label={group}>
                {expenseCategories.filter((c) => c.group_name === group).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className="text-sm text-white/70">Conta</span>
          <select value={accountId} onChange={(e) => setAccount(e.target.value)} className={`${field} h-11`}>
            {oldAccount && <option value={expense.account_id}>{expense.account}</option>}
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label className="min-w-0">
          <span className="text-sm text-white/70">Data</span>
          <input
            type="date"
            value={date || today()}
            min="2000-01-01"
            max="2099-12-31"
            onChange={(e) => setDate(e.target.value)}
            className={`${field} h-11 appearance-none`}
          />
        </label>
        <label className="flex min-h-11 items-center gap-2.5 self-end px-1">
          <input
            type="checkbox"
            checked={refund}
            onChange={(e) => setRefund(e.target.checked)}
            className="size-5 accent-coin"
          />
          Devolução
        </label>
      </div>

      {error && <p id={errorId} role="alert" className="mt-3 font-medium text-[#ffd98a]">{error}</p>}

      <button
        type="submit"
        disabled={saving}
        className="mt-4 min-h-13 w-full rounded-lg bg-coin text-lg font-bold text-note active:brightness-90 disabled:opacity-60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {saving ? 'A guardar…' : expense ? 'Guardar alterações' : 'Guardar despesa'}
      </button>
    </form>
  )
}
