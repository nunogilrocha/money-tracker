import type { Failure } from './hooks'

export function Notice({ failure, onRetry }: { failure: Failure; onRetry: () => void }) {
  const login = failure === 'login'
  return (
    <div role="alert" className="mt-6 rounded-lg border border-line p-4">
      <p className="font-semibold">
        {login ? 'A tua sessão terminou.' : 'Não foi possível carregar. Verifica a ligação à internet.'}
      </p>
      <button
        type="button"
        onClick={login ? () => location.reload() : onRetry}
        className="mt-3 min-h-11 rounded-lg bg-coin px-5 font-semibold text-note focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {login ? 'Entrar' : 'Tentar de novo'}
      </button>
    </div>
  )
}
