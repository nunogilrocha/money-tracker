import { useRef, useState, type FormEvent } from 'react'
import {
  adjustBalance, createAccount, deleteAccount, updateAccount,
  type Account,
} from './api'
import { explain } from './errors'
import { centsToInput, formatCents, parseBalance } from './money'
import { MovementForm } from './MovementForm'
import { band, deleteButton, focusRing, mainButton, plainButton, quietButton, textInput } from './styles'
import { Banknote, Chevron, PageTitle, Plus, Sheet } from './ui'

interface Props {
  accounts: Account[]
  onChanged: () => void
}

/** Something to do with the number on a banknote, printed at its foot. */
const noteAction = `flex min-h-12 w-full items-center justify-between gap-3 rounded-b-md pr-2 pl-3.5 font-semibold active:bg-engraving/30 ${focusRing}`

export function Accounts({ accounts, onChanged }: Props) {
  const [transferring, setTransferring] = useState(false)
  const [open, setOpen] = useState<Account | 'new'>()
  const [done, setDone] = useState('')

  const shown = accounts.filter((a) => !a.hidden)
  const hidden = accounts.filter((a) => a.hidden)
  // Meal card money is left out of the total: it cannot pay for everything.
  const total = shown.filter((a) => a.type !== 'meal_card').reduce((sum, a) => sum + a.balance_cents, 0)
  const bank = shown.find((a) => a.type === 'bank')
  const cash = shown.find((a) => a.type === 'cash')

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
    <main className="mx-auto max-w-xl px-5 pt-4">
      <PageTitle title="Saldos" />
      <Banknote
        className="mt-3"
        footer={shown.length > 1 && (
          <button type="button" className={noteAction} onClick={() => { setDone(''); setTransferring(true) }}>
            Transferir <Chevron to="right" />
          </button>
        )}
      >
        <div className="px-5 pt-4 pb-3">
          <p className="text-soft">Bancos e dinheiro</p>
          <p className="text-4xl font-bold tracking-tight tabular-nums">{formatCents(total)}</p>
        </div>
      </Banknote>
      <p role="status" className={done ? 'mt-3 font-medium' : ''}>{done}</p>

      <ul className="mt-3 divide-y divide-line">{shown.map(row)}</ul>
      {hidden.length > 0 && (
        <section className="mt-6">
          <h2 className={band}>Escondidas</h2>
          <ul className="divide-y divide-line text-soft">{hidden.map(row)}</ul>
        </section>
      )}
      <button type="button" onClick={() => { setDone(''); setOpen('new') }} className={`mt-3 flex w-full items-center justify-center gap-2 ${plainButton}`}><Plus /> Nova conta</button>

      {transferring && (
        <Sheet title="Nova transferência" onClose={() => setTransferring(false)}>
          <MovementForm
            type="transfer"
            // Starts as a withdrawal, the most common transfer.
            from={bank?.id}
            to={cash?.id}
            accounts={accounts}
            categories={[]}
            suggestions={[]}
            onSaved={(m) => {
              setTransferring(false)
              setDone(`Guardado: ${formatCents(m.amount_cents)}, ${m.account} para ${m.to_account}`)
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
        <input type="checkbox" checked={negative} onChange={(e) => setNegative(e.target.checked)} className={`check ${focusRing}`} />
        Saldo negativo
      </label>
    </>
  )
  const problem = error && <p role="alert" className="mt-3 font-medium text-alert">{error}</p>

  return (
    <Sheet title={account?.name ?? 'Nova conta'} onClose={onClose}>
      {account && (
        <>
          <Banknote footer={<a href={`#/historico?conta=${account.id}`} className={noteAction}>Ver movimentos <Chevron to="right" /></a>}>
            <p className="px-5 pt-4 pb-3 text-4xl font-bold tracking-tight tabular-nums">{formatCents(account.balance_cents)}</p>
          </Banknote>
          {problem}
          <form noValidate onSubmit={(e) => { e.preventDefault(); withBalance((cents) => adjustBalance(account.id, adjustmentId.current, cents)) }} className="mt-5">
            <h3 className="font-semibold">Acertar saldo</h3>
            <p className="mb-2 text-sm text-soft">Escreve quanto há mesmo na conta. A diferença fica no histórico e não conta como despesa.</p>
            {balanceFields}
            <button type="submit" disabled={busy} className={`w-full ${mainButton}`}>Acertar saldo</button>
          </form>
        </>
      )}
      <form noValidate onSubmit={save} className={account ? 'mt-5 border-t border-line pt-4' : ''}>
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
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={busy} onClick={() => run(() => updateAccount(account.id, { name: account.name, hidden: !account.hidden }))} className={`flex-1 ${quietButton}`}>
            {account.hidden ? 'Mostrar' : 'Esconder'}
          </button>
          {!account.used && (
            <button type="button" disabled={busy} onClick={() => confirm(`Apagar "${account.name}"?`) && run(() => deleteAccount(account.id))} className={`flex-1 ${deleteButton}`}>
              Apagar
            </button>
          )}
        </div>
      )}
      {account && !account.hidden && <p className="text-center text-sm text-balance text-soft">Escondida, a conta sai do total e deixa de aparecer ao registar.</p>}
    </Sheet>
  )
}
