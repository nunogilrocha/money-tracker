import { useEffect, useId, useRef, type ReactNode } from 'react'
import type { Failure } from './hooks'
import { focusRing, mainButton } from './styles'

export function Notice({ failure, onRetry }: { failure: Failure; onRetry: () => void }) {
  const login = failure === 'login'
  return (
    <div role="alert" className="mt-6 rounded-lg border border-line p-4">
      <p className="font-semibold">
        {login ? 'A tua sessão terminou.' : 'Não foi possível carregar. Verifica a ligação à internet.'}
      </p>
      <button type="button" onClick={login ? () => location.reload() : onRetry} className={`mt-3 ${mainButton}`}>
        {login ? 'Entrar' : 'Tentar de novo'}
      </button>
    </div>
  )
}

/** A panel that slides over the bottom of the screen. */
export function Sheet({ title, green = false, onClose, children }: {
  title: string
  /** The colours of the expense form. */
  green?: boolean
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => { if (e.target === dialog.current) dialog.current.close() }}
      aria-labelledby={titleId}
      className={`mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border-t border-line backdrop:bg-black/60 sm:my-auto sm:rounded-2xl sm:border ${green ? 'bg-note text-white' : 'bg-paper text-ink'}`}
    >
      <div className="px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 id={titleId} className="min-w-0 truncate text-lg font-semibold">{title}</h2>
          <button type="button" onClick={() => dialog.current?.close()} className={`min-h-11 shrink-0 px-2 underline underline-offset-4 ${focusRing}`}>
            Fechar
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

/** Two or more choices side by side, with one selected. */
export function Segments<T extends string>({ label, value, options, green = false, onChange }: {
  label: string
  value: T
  options: { value: T; label: string }[]
  /** For use on the green form. */
  green?: boolean
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className={`flex rounded-lg p-1 ${green ? 'bg-white/10' : 'bg-line'}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-10 flex-1 rounded-md px-3.5 ${focusRing} ${o.value === value ? `font-semibold ${green ? 'bg-white text-note' : 'bg-paper'}` : green ? 'text-white/75' : 'text-soft'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chevron({ to }: { to: 'left' | 'right' | 'up' | 'down' }) {
  const turn = { right: '', left: 'rotate-180', up: '-rotate-90', down: 'rotate-90' }[to]
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`size-6 shrink-0 ${turn}`} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 5 7 7-7 7" />
    </svg>
  )
}

export function TabIcon({ path, bold = false }: { path: string; bold?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth={bold ? 2.25 : 1.75} strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  )
}
