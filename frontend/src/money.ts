const euros = new Intl.NumberFormat('pt-PT', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
})

export const formatCents = (cents: number) => euros.format(cents / 100)

/** The amount as typed in the form: 1250 becomes "12,50". */
export const centsToInput = (cents: number) =>
  `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`

/** Read a typed balance, which can be zero, into cents. */
export const parseBalance = (text: string) =>
  /^[0\s€]*([.,]0{0,2})?[\s€]*$/.test(text) && text.includes('0') ? 0 : parseAmount(text)

/**
 * Read a typed amount into cents, or null if it is not a valid positive amount.
 * Accepts "12", "12,5", "12.50" and "1.234,56".
 */
export function parseAmount(text: string): number | null {
  let value = text.replace(/[\s€]/g, '')
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value)) value = value.replaceAll('.', '')
  const match = /^(\d{0,7})(?:[.,](\d{0,2}))?$/.exec(value)
  if (!match) return null
  const cents = Number(match[1] || 0) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return cents > 0 && cents <= 100_000_000 ? cents : null
}
