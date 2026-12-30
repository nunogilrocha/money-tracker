import { useRef, useState, type FormEvent } from 'react'
import {
  adjustBalance, createAccount, deleteAccount, updateAccount,
  type Account, type Category, type EntryType, type Suggestion,
} from './api'
import { explain } from './errors'
import { centsToInput, formatCents, parseBalance } from './money'
import { MovementForm } from './MovementForm'
import { focusRing, mainButton, plainButton, slimButton, textInput } from './styles'
import { Chevron, Sheet } from './ui'

interface Props {
  accounts: Account[]
  categories: Category[]
  suggestions: Suggestion[]
  onChanged: () => void
}

interface NewEntry { title: string; type: EntryType; from?: number; to?: number }

export function Accounts({ accounts, categories, suggestions, onChanged }: Props) {
  const [entry, setEntry] = useState<NewEntry>()
  const [open, setOpen] = useState<Account | 'new'>()
  const [done, setDone] = useState('')

  const shown = accounts.filter((a) => !a.hidden)
  const hidden = accounts.filter((a) => a.hidden)
  // Meal card money is left out of the total: it cannot pay for everything.
  const total = shown.filter((a) => a.type !== 'meal_card').reduce((sum, a) => sum + a.balance_cents, 0)
  const bank = shown.find((a) => a.type === 'bank')
  const cash = shown.find((a) => a.type === 'cash')

  const start = (e: NewEntry) => { setDone(''); setEntry(e) }
  const row = (a: Account) => (
    <li key={a.id}>
      <button type="button" onClick={() => { setDone(''); setOpen(a) }} className={`flex min-h-14 w-full items-center gap-2 py-2 text-left active:bg-line ${focusRing}`}>
        <span className="min-w-0 flex-1">
          <span className="block truncate">{a.name}</span>
          {a.type === 'meal_card' && <span className="block text-sm text-soft">Fora do total</span>}
        </span>
        <span className="font-semibold tabular-nums">{formatCents(a.balance_cents)}</span>
        <span className="-mr-1.5 text-soft"><Chevron to="right" /></span>
      </button>
    </li>
  )

  return (
    <main className="mx-auto max-w-xl px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
      <h1 className="text-2xl font-bold">Contas</h1>
      <p className="mt-3 text-soft">Bancos e dinheiro</p>
      <p className="text-4xl font-bold tracking-tight tabular-nums">{formatCents(total)}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={`flex-auto ${slimButton}`} onClick={() => start({ title: 'Novo rendimento', type: 'income' })}>Rendimento</button>
        {bank && cash && (
          <button type="button" className={`flex-auto ${slimButton}`} onClick={() => start({ title: 'Levantar dinheiro', type: 'transfer', from: bank.id, to: cash.id })}>Levantar</button>
        )}
        {shown.length > 1 && (
          <button type="button" className={`flex-auto ${slimButton}`} onClick={() => start({ title: 'Nova transferência', type: 'transfer' })}>Transferir</button>
        )}
      </div>
      <p role="status" className={done ? 'mt-3 font-medium' : ''}>{done}</p>

      <ul className="mt-3 divide-y divide-line">{shown.map(row)}</ul>
      {hidden.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold text-soft">Escondidas</h2>
          <ul className="divide-y divide-line text-soft">{hidden.map(row)}</ul>
        </section>
      )}
      <button type="button" onClick={() => { setDone(''); setOpen('new') }} className={`mt-4 w-full ${plainButton}`}>Nova conta</button>

      {entry && (
        <Sheet title={entry.title} green onClose={() => setEntry(undefined)}>
          <MovementForm
            type={entry.type}
            from={entry.from}
            to={entry.to}
            accounts={accounts}
            categories={categories}
            suggestions={suggestions}
            onSaved={(m) => {
              setEntry(undefined)
              setDone(m.type === 'transfer'
                ? `Guardado: ${formatCents(m.amount_cents)}, ${m.account} para ${m.to_account}`
                : `Guardado: ${m.description || m.category}, ${formatCents(m.amount_cents)}`)
              onChanged()
            }}
          />
        </Sheet>
      )}
      {open && (
        <AccountSheet
          key={open === 'new' ? 'new' : open.id}
          account={open === 'new' ? undefined : open}
          onClose={() => setOpen(undefined)}
          onChanged={() => { setOpen(undefined); onChanged() }}
        />
      )}
    </main>
  )
}

function AccountSheet({ account, onClose, onChanged }: {
  account?: Account
  onClose: () => void
  onChanged: () => void
}) {
  // Kept while the sheet is open, so trying again cannot correct the balance twice.
  const adjustmentId = useRef(crypto.randomUUID())
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState<Account['type']>('bank')
  const [balance, setBalance] = useState(account ? centsToInput(Math.abs(account.balance_cents)) : '0,00')
  const [negative, setNegative] = useState((account?.balance_cents ?? 0) < 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (action: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
      onChanged()
    } catch (e) {
      setError(explain(e))
      setBusy(false)
    }
  }

  const withBalance = (action: (cents: number) => Promise<unknown>) => {
    const cents = parseBalance(balance)
    if (cents === null) return setError('Escreve o saldo, por exemplo 250,00.')
    run(() => action(negative ? -cents : cents))
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Escreve o nome da conta.')
    if (account) run(() => updateAccount(account.id, { name, hidden: account.hidden }))
    else withBalance((balance_cents) => createAccount({ name, type, balance_cents }))
  }

  const balanceFields = (
    <>
      <label className="block">
        <span className="text-sm text-soft">{account ? 'Saldo verdadeiro' : 'Saldo hoje'}</span>
        <input value={balance} onChange={(e) => setBalance(e.target.value)} onFocus={(e) => e.target.select()} inputMode="decimal" autoComplete="off" className={`tabular-nums ${textInput}`} />
      </label>
      <label className="flex min-h-11 items-center gap-2.5">
        <input type="checkbox" checked={negative} onChange={(e) => setNegative(e.target.checked)} className="size-5 accent-bar" />
        Saldo negativo
      </label>
    </>
  )
  const problem = error && <p role="alert" className="mt-3 font-medium text-alert">{error}</p>

  return (
    <Sheet title={account?.name ?? 'Nova conta'} onClose={onClose}>
      {account && (
        <>
          <p className="flex items-center justify-between gap-3">
            <span className="text-3xl font-bold tracking-tight tabular-nums">{formatCents(account.balance_cents)}</span>
            <a href={`#/historico?conta=${account.id}`} className={`inline-flex min-h-11 items-center underline underline-offset-4 ${focusRing}`}>Ver movimentos</a>
          </p>
          {problem}
          <form noValidate onSubmit={(e) => { e.preventDefault(); withBalance((cents) => adjustBalance(account.id, adjustmentId.current, cents)) }} className="mt-3 border-t border-line pt-4">
            <h3 className="font-semibold">Acertar saldo</h3>
            <p className="mb-2 text-sm text-soft">Escreve quanto há mesmo na conta. A diferença fica no histórico e não conta como despesa.</p>
            {balanceFields}
            <button type="submit" disabled={busy} className={`w-full ${mainButton}`}>Acertar saldo</button>
          </form>
        </>
      )}
      <form noValidate onSubmit={save} className={account ? 'mt-6 border-t border-line pt-4' : ''}>
        <label className="block">
          <span className="text-sm text-soft">Nome</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" className={textInput} />
        </label>
        {!account && (
          <>
            <label className="my-3 block">
              <span className="text-sm text-soft">Tipo</span>
              <select value={type} onChange={(e) => setType(e.target.value as Account['type'])} className={textInput}>
                <option value="bank">Banco</option>
                <option value="cash">Dinheiro</option>
                <option value="meal_card">Cartão refeição</option>
              </select>
            </label>
            {balanceFields}
            {problem}
          </>
        )}
        <button type="submit" disabled={busy} className={`mt-3 w-full ${account ? plainButton : mainButton}`}>
          {account ? 'Mudar nome' : 'Criar conta'}
        </button>
      </form>
      {account && (
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={busy} onClick={() => run(() => updateAccount(account.id, { name: account.name, hidden: !account.hidden }))} className={`flex-1 ${plainButton}`}>
            {account.hidden ? 'Mostrar' : 'Esconder'}
          </button>
          {!account.used && (
            <button type="button" disabled={busy} onClick={() => confirm(`Apagar "${account.name}"?`) && run(() => deleteAccount(account.id))} className={`flex-1 text-alert ${plainButton}`}>
              Apagar
            </button>
          )}
        </div>
      )}
      {account && !account.hidden && <p className="mt-2 text-sm text-soft">Escondida, a conta sai do total e deixa de aparecer ao registar.</p>}
    </Sheet>
  )
}
