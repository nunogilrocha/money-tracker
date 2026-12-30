import { describe, expect, it } from 'vitest'
import { addMonths, dayName, monthName } from './dates'
import { byGroup, moveCategory, moveGroup } from './groups'
import { centsToInput, parseAmount, parseBalance } from './money'
import { bestMatch, matches } from './suggest'

describe('parseAmount', () => {
  it.each([
    ['12', 1200], ['12,5', 1250], ['12.50', 1250], ['0,29', 29], [',5', 50], ['12,', 1200],
    ['1.234,56', 123456], ['1.234', 123400], [' 1 234,56 € ', 123456], ['1000000', 100000000],
  ])('reads %s', (text, cents) => expect(parseAmount(text)).toBe(cents))

  it.each(['', '0', '0,00', ',', '-5', 'abc', '12,345', '1,2,3', '1.23.4', '1000001'])(
    'refuses "%s"', (text) => expect(parseAmount(text)).toBeNull())

  it('accepts zero only as a balance', () => {
    expect(['0', '0,00', '12,5', '', 'x', ','].map(parseBalance)).toEqual([0, 0, 1250, null, null, null])
  })

  it('reads back what the edit form shows', () => {
    for (const cents of [1, 29, 1250, 123456]) expect(parseAmount(centsToInput(cents))).toBe(cents)
  })
})

describe('dates', () => {
  it('moves across years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2027-01', -1)).toBe('2026-12')
  })
  it('names months and days', () => {
    expect(monthName('2027-03')).toBe('Março 2027')
    expect(dayName('2027-01-01', '2027-01-01')).toBe('Hoje')
    expect(dayName('2026-12-31', '2027-01-01')).toBe('Ontem')
    expect(dayName('2027-01-05', '2027-01-20')).toBe('Terça-feira, 5 de janeiro')
  })
})

describe('suggestions', () => {
  const s = (description: string) => ({ type: 'expense' as const, description, category_id: 1, account_id: 1, count: 1 })
  const all = [s('Continente'), s('Farmácia'), s('Via Verde'), s('Conta')]
  it('ignores accents and offers matches', () => {
    expect(matches('farmac', all)).toEqual([all[1]])
    expect(matches('verde', all)).toEqual([all[2]])
    expect(matches('', all, 2)).toEqual(all.slice(0, 2))
  })
  it('follows a known shop only on whole words', () => {
    expect(bestMatch('continente Colombo', all)).toBe(all[0])
    expect(bestMatch('FARMACIA', all)).toBe(all[1])
    expect(bestMatch('Contabilista', all)).toBeUndefined()
  })
})

describe('category order', () => {
  const c = (id: number, group_name: string) =>
    ({ id, group_name, name: String(id), kind: 'expense' as const, hidden: false, used: 0 })
  const all = [c(1, 'A'), c(2, 'B'), c(3, 'A'), c(4, 'C')]
  const ids = (list: { id: number }[]) => list.map((x) => x.id)
  it('groups by first appearance', () => expect(byGroup(all).map((g) => ids(g.items))).toEqual([[1, 3], [2], [4]]))
  it('moves groups', () => {
    expect(ids(moveGroup(all, 'B', -1))).toEqual([2, 1, 3, 4])
    expect(ids(moveGroup(all, 'A', -1))).toEqual([1, 3, 2, 4])
  })
  it('moves a category only inside its group', () => {
    expect(ids(moveCategory(all, 3, -1))).toEqual([3, 1, 2, 4])
    expect(ids(moveCategory(all, 3, 1))).toEqual([1, 3, 2, 4])
  })
})
