import type { Movement } from './api'
import { formatCents } from './money'

/** Money back from an expense. It is stored as a negative expense, so it lowers that spending. */
export const isRefund = (m: Movement) => m.type === 'expense' && m.amount_cents < 0

export const titleOf = (m: Movement) =>
  m.description || m.category || (m.type === 'transfer' ? 'Transferência' : 'Acerto de saldo')

export const detailOf = (m: Movement) =>
  m.type === 'transfer' ? `${m.account} para ${m.to_account}`
    // Without a description, the category is already the title.
    : [isRefund(m) && 'Devolução', m.description && m.category, m.account].filter(Boolean).join(', ')

/** Spending is plain and money in has a plus. Seen from one account, everything shows its effect on it. */
export function amountOf(m: Movement, accountId: string | null = null): string {
  const plus = (cents: number) => (cents > 0 ? '+' : '') + formatCents(cents)
  if (accountId) {
    const into = m.type === 'income' || m.type === 'adjustment' || String(m.to_account_id) === accountId
    return plus(into ? m.amount_cents : -m.amount_cents)
  }
  if (isRefund(m)) return plus(-m.amount_cents)
  return m.type === 'income' || m.type === 'adjustment' ? plus(m.amount_cents) : formatCents(m.amount_cents)
}
