const pad = (n: number) => String(n).padStart(2, '0')

/** Today on this phone, as YYYY-MM-DD. */
export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const monthOf = (date: string) => date.slice(0, 7)

export function addMonths(month: string, count: number): string {
  const [year, number] = month.split('-').map(Number)
  const d = new Date(year, number - 1 + count, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const parse = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "Janeiro 2027" */
export function monthName(month: string): string {
  const name = parse(`${month}-01`).toLocaleDateString('pt-PT', { month: 'long' })
  return `${capitalise(name)} ${month.slice(0, 4)}`
}

/** "Janeiro 2027" for a month, "2027" for a year */
export const periodName = (period: string) => (period.length === 4 ? period : monthName(period))

/** "Hoje", "Ontem" or "Terça-feira, 5 de janeiro" */
export function dayName(date: string, now = today()): string {
  if (date === now) return 'Hoje'
  const yesterday = parse(now)
  yesterday.setDate(yesterday.getDate() - 1)
  if (parse(date).getTime() === yesterday.getTime()) return 'Ontem'
  return capitalise(
    parse(date).toLocaleDateString('pt-PT', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(date.slice(0, 4) !== now.slice(0, 4) && { year: 'numeric' }),
    }),
  )
}
