import { LoginNeeded, Refused } from './api'

/** Why something was not saved, in words the user can act on. */
export function explain(e: unknown): string {
  if (e instanceof LoginNeeded) return 'A tua sessão terminou. Abre a app outra vez para entrar.'
  if (e instanceof Refused) {
    return {
      name_taken: 'Já existe outra com esse nome. Pode estar escondida.',
      last_one: 'Tem de ficar pelo menos uma visível.',
      in_use: 'Já foi usada, por isso não se pode apagar. Podes escondê-la.',
    }[e.code] ?? 'Não foi possível guardar. Confirma os dados e tenta outra vez.'
  }
  return 'Não ficou guardado. Verifica a ligação e tenta outra vez.'
}
