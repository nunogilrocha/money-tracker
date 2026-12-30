import type { Account, Me } from './api'
import { formatCents } from './money'

export function Accounts({ accounts, me }: { accounts: Account[]; me: Me }) {
  // Meal card money is left out of the total: it cannot pay for everything.
  const total = accounts
    .filter((a) => a.type !== 'meal_card')
    .reduce((sum, a) => sum + a.balance_cents, 0)
  return (
    <main className="mx-auto max-w-xl px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
      <h1 className="text-2xl font-bold">Contas</h1>
      <ul className="mt-3 divide-y divide-line">
        {accounts.map((a) => (
          <li key={a.id} className="flex justify-between gap-4 py-3">
            <span>
              {a.name}
              {a.type === 'meal_card' && <span className="block text-sm text-soft">Fora do total</span>}
            </span>
            <span className="font-semibold tabular-nums">{formatCents(a.balance_cents)}</span>
          </li>
        ))}
        <li className="flex justify-between gap-4 py-3 font-bold">
          <span>Bancos e dinheiro</span>
          <span className="tabular-nums">{formatCents(total)}</span>
        </li>
      </ul>
      <p className="mt-8 text-sm text-soft">Entraste como {me.email}</p>
    </main>
  )
}
