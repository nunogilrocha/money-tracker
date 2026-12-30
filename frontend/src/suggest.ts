import type { Suggestion } from './api'

/** Lower case, without accents. */
export const fold = (text: string) =>
  text.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

/** Past descriptions to offer as buttons. Suggestions arrive most used first. */
export function matches(text: string, all: Suggestion[], limit = 8): Suggestion[] {
  const typed = fold(text)
  const found = all.filter((s) => {
    const known = fold(s.description)
    return known !== typed && known.includes(typed)
  })
  const starts = (s: Suggestion) => fold(s.description).startsWith(typed)
  return [...found.filter(starts), ...found.filter((s) => !starts(s))].slice(0, limit)
}

/** The past expense that decides category and account: "Continente Colombo" follows "Continente". */
export function bestMatch(text: string, all: Suggestion[]): Suggestion | undefined {
  const typed = fold(text)
  if (typed.length < 3) return undefined
  const exact = all.find((s) => fold(s.description) === typed)
  if (exact) return exact
  return all
    .filter((s) => typed.startsWith(`${fold(s.description)} `))
    .sort((a, b) => b.description.length - a.description.length)[0]
}
