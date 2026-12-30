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
  hidden: boolean
  /** How many movements use it. */
  used: number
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

/** The server refused the request. `code` says why, when it is something the user can fix. */
export class Refused extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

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
  if (res.status >= 400 && res.status < 500) {
    const { detail } = await res.json().catch(() => ({}))
    throw new Refused(typeof detail === 'string' ? detail : '')
  }
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return res.status === 204 ? (undefined as T) : res.json()
}

export const get = <T>(path: string) => request<T>(path)
export const saveExpense = (id: string, expense: ExpenseInput) =>
  request<Expense>(`/expenses/${id}`, 'PUT', expense)
export const createCategory = (c: Pick<Category, 'kind' | 'name' | 'group_name'>) =>
  request<{ id: number }>('/categories', 'POST', c)
export const updateCategory = (id: number, c: Pick<Category, 'name' | 'group_name' | 'hidden'>) =>
  request<void>(`/categories/${id}`, 'PUT', c)
export const orderCategories = (ids: number[]) =>
  request<void>('/categories/order', 'PUT', { ids })
export const mergeCategory = (id: number, into: number) =>
  request<void>(`/categories/${id}/merge`, 'POST', { into_id: into })
export const deleteCategory = (id: number) => request<void>(`/categories/${id}`, 'DELETE')
export const deleteExpense = (id: string) => request<void>(`/expenses/${id}`, 'DELETE')
