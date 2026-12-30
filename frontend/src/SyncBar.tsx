import type { Entry } from './outbox'
import { focusRing } from './styles'

/** Shown above the menu only when something is not going through. */
export function SyncBar({ entries, problem, onHistory, onRetry }: {
  entries: Entry[]
  problem?: 'login' | 'error'
  /** The history, where these can be corrected, is already open. */
  onHistory: boolean
  onRetry: () => void
}) {
  const refused = entries.filter((e) => e.refused).length
  const waiting = entries.filter((e) => e.movement && !e.refused).length
  if (!problem && !refused) return null

  const records = (n: number) => (n === 1 ? '1 registo' : `${n} registos`)
  const kept = waiting ? ` ${records(waiting)} por enviar.` : ''
  const action = `min-h-11 shrink-0 px-2 font-semibold underline underline-offset-4 ${focusRing}`

  return (
    <div role="status" className="border-t border-line bg-paper">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-5 py-1 text-sm">
        {problem === 'login' ? (
          <>
            <span>A tua sessão terminou.{kept}</span>
            <button type="button" className={action} onClick={() => location.reload()}>Entrar</button>
          </>
        ) : problem === 'error' ? (
          <>
            <span>Sem ligação.{kept || ' Estás a ver os últimos dados.'}</span>
            <button type="button" className={action} onClick={onRetry}>{waiting ? 'Enviar agora' : 'Tentar'}</button>
          </>
        ) : (
          <>
            <span className="flex min-h-11 items-center">{records(refused)} por corrigir.</span>
            {!onHistory && <a href="#/historico" className={`inline-flex items-center ${action}`}>Ver</a>}
          </>
        )}
      </div>
    </div>
  )
}
