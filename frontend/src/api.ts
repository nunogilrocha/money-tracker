export interface Me {
  email: string
  app_name: string
}

export interface Account {
  id: number
  name: string
  type: 'bank' | 'meal_card' | 'cash'
  balance_cents: number
  hidden: boolean
  used: boolean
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

export type EntryType = 'expense' | 'income' | 'transfer'

export interface MovementInput {
  type: EntryType
  date: string
  amount_cents: number
  description: string
  category_id: number | null
  account_id: number
  to_account_id: number | null
}

export interface Movement extends Omit<MovementInput, 'type'> {
  id: string
  type: EntryType | 'adjustment'
  category: string | null
  account: string
  to_account: string | null
}

export interface MovementPage {
  items: Movement[]
  has_more: boolean
}

export interface Summary {
  /** Spending, without transfers or adjustments. */
  total_cents: number
  income_cents: number
  /** Spending in each of the 12 months. Only for a year. */
  months?: number[]
  categories: { id: number; name: string; amount_cents: number; count: number }[]
}

export interface Suggestion {
  type: 'expense' | 'income'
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
  // Other errors, such as a server that is down, are worth trying again.
  if ([400, 404, 409, 413, 422].includes(res.status)) {
    const { detail } = await res.json().catch(() => ({}))
    throw new Refused(typeof detail === 'string' ? detail : '')
  }
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return res.status === 204 ? (undefined as T) : res.json()
}

export const get = <T>(path: string) => request<T>(path)
export const saveMovement = (id: string, movement: MovementInput) =>
  request<Movement>(`/movements/${id}`, 'PUT', movement)
export const createCategory = (c: Pick<Category, 'kind' | 'name' | 'group_name'>) =>
  request<{ id: number }>('/categories', 'POST', c)
export const updateCategory = (id: number, c: Pick<Category, 'name' | 'group_name' | 'hidden'>) =>
  request<void>(`/categories/${id}`, 'PUT', c)
export const renameGroup = (kind: Category['kind'], name: string, new_name: string) =>
  request<void>('/categories/group', 'PUT', { kind, name, new_name })
export const orderCategories = (ids: number[]) =>
  request<void>('/categories/order', 'PUT', { ids })
export const mergeCategory = (id: number, into: number) =>
  request<void>(`/categories/${id}/merge`, 'POST', { into_id: into })
export const deleteCategory = (id: number) => request<void>(`/categories/${id}`, 'DELETE')
export const deleteMovement = (id: string) => request<void>(`/movements/${id}`, 'DELETE')
export const createAccount = (a: Pick<Account, 'name' | 'type' | 'balance_cents'>) =>
  request<{ id: number }>('/accounts', 'POST', a)
export const updateAccount = (id: number, a: Pick<Account, 'name' | 'hidden'>) =>
  request<void>(`/accounts/${id}`, 'PUT', a)
export const deleteAccount = (id: number) => request<void>(`/accounts/${id}`, 'DELETE')
export const adjustBalance = (id: number, movementId: string, balance_cents: number) =>
  request<void>(`/accounts/${id}/adjust`, 'POST', { movement_id: movementId, balance_cents })
