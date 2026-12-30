import type { Category } from './api'

/** Categories by group. Groups appear in the order of their first category. */
export function byGroup(categories: Category[]): { name: string; items: Category[] }[] {
  const groups = new Map<string, Category[]>()
  for (const c of categories) groups.set(c.group_name, [...(groups.get(c.group_name) ?? []), c])
  return [...groups].map(([name, items]) => ({ name, items }))
}

const swap = <T,>(list: T[], i: number, j: number): T[] => {
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/** Move a whole group up or down, and return all categories in the new order. */
export function moveGroup(categories: Category[], name: string, by: 1 | -1): Category[] {
  const groups = byGroup(categories)
  const i = groups.findIndex((g) => g.name === name)
  return swap(groups, i, i + by).flatMap((g) => g.items)
}

/** Move a category up or down inside its group, and return all categories in the new order. */
export function moveCategory(categories: Category[], id: number, by: 1 | -1): Category[] {
  return byGroup(categories).flatMap(({ items }) => {
    const i = items.findIndex((c) => c.id === id)
    return i < 0 ? items : swap(items, i, i + by)
  })
}
