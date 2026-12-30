export interface Me {
  email: string
  app_name: string
}

export interface Account {
  id: number
  name: string
  type: 'bank' | 'meal_card' | 'cash'
  balance_cents: number
}

export interface Category {
  id: number
  name: string
  kind: 'expense' | 'income'
  group_name: string
}

export interface ExpenseInput {
  date: string
  amount_cents: number
  description: string
  category_id: number
  account_id: number
}

export interface Expense extends ExpenseInput {
  id: string
  category: string
  account: string
}

export interface ExpensePage {
  items: Expense[]
  has_more: boolean
}

export interface Summary {
  total_cents: number
  /** Spending in each of the 12 months. Only for a year. */
  months?: number[]
  categories: { id: number; name: string; amount_cents: number; count: number }[]
}

export interface Suggestion {
  description: string
  category_id: number
  account_id: number
  count: number
}

/** The login has expired: the page must be reloaded to log in again. */
export class LoginNeeded extends Error {}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    // An expired login redirects to Cloudflare, which fetch cannot follow.
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.type === 'opaqueredirect' || res.status === 401) throw new LoginNeeded()
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return res.status === 204 ? (undefined as T) : res.json()
}

export const get = <T>(path: string) => request<T>(path)
export const saveExpense = (id: string, expense: ExpenseInput) =>
  request<Expense>(`/expenses/${id}`, 'PUT', expense)
export const deleteExpense = (id: string) => request<void>(`/expenses/${id}`, 'DELETE')
