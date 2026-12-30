import { useEffect, useId, useRef, type ReactNode } from 'react'
import type { Failure } from './hooks'
import { focusRing, mainButton, picked, textLink } from './styles'

/** The top of every screen: its name, and the main choice if there is one. */
export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
    </div>
  )
}

/** One line that waves around a circle until it meets itself, as engraved on banknotes. */
function wave(radius: number, depth: number, waves: number, turns: number) {
  const steps = waves * 12
  const at = (i: number) => {
    const part = (i / steps) * 2 * Math.PI
    const r = radius + depth * Math.cos(part * waves)
    return [r * Math.cos(part * turns), r * Math.sin(part * turns)]
  }
  const text = (...numbers: number[]) => numbers.map((n) => n.toFixed(1)).join(' ')
  // Bends at each point and passes halfway between them, so it stays round when large.
  const bends = Array.from({ length: steps }, (_, i) => {
    const [x, y] = at(i)
    const [nextX, nextY] = at(i + 1)
    return text(x, y, (x + nextX) / 2, (y + nextY) / 2)
  })
  const [x, y] = at(0)
  const [lastX, lastY] = at(-1)
  return `M${text((x + lastX) / 2, (y + lastY) / 2)}Q${bends.join(' ')}`
}
const ROSETTE = wave(70, 25, 62, 7) + wave(36, 13, 38, 7)

export function Rosette({ className }: { className: string }) {
  return (
    <svg viewBox="-96 -96 192 192" aria-hidden className={`pointer-events-none absolute ${className}`} fill="none" stroke="currentColor" strokeWidth="0.7">
      <path d={ROSETTE} />
    </svg>
  )
}

/** The main number of a screen, printed on a banknote. */
export function Banknote({ children, footer, className = '' }: {
  children: ReactNode
  /** Below a printed line: what goes with the number. */
  footer?: ReactNode
  className?: string
}) {
  return (
    <div className={`relative isolate rounded-xl bg-bill ${className}`}>
      <div className="absolute inset-1.5 -z-10 overflow-hidden rounded-md border border-engraving/60 text-engraving/55">
        {/* Fades towards the number. Beside a total, which can be long, only half of it shows. */}
        <Rosette className={`top-[33px] ${footer ? 'right-2' : 'right-12.5'} size-48 translate-x-1/2 -translate-y-1/2 [mask-image:linear-gradient(to_right,transparent,black_45%)]`} />
      </div>
      {children}
      {footer && <div className="px-1.5 pb-1.5"><div className="rounded-b-md border border-engraving/60 bg-bill">{footer}</div></div>}
    </div>
  )
}

export function Notice({ failure, onRetry }: { failure: Failure; onRetry: () => void }) {
  const login = failure === 'login'
  return (
    <div role="alert" className="mt-6 rounded-lg bg-band p-4">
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
export function Sheet({ title, onClose, children }: {
  title: string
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
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border-t border-line bg-paper text-ink backdrop:bg-black/60 sm:my-auto sm:rounded-2xl"
    >
      <div className="px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 id={titleId} className="min-w-0 truncate text-xl font-bold">{title}</h2>
          <button type="button" onClick={() => dialog.current?.close()} className={textLink}>
            Fechar
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

/** Two or more choices side by side, with one selected. */
export function Segments<T extends string>({ label, value, options, onChange }: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg bg-band">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 flex-1 rounded-lg px-2.5 min-[380px]:px-4 ${focusRing} ${o.value === value ? picked : 'text-soft'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chevron({ to, small = false }: { to: 'left' | 'right' | 'up' | 'down'; small?: boolean }) {
  const turn = { right: '', left: 'rotate-180', up: '-rotate-90', down: 'rotate-90' }[to]
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`${small ? 'size-4' : 'size-6'} shrink-0 ${turn}`} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 5 7 7-7 7" />
    </svg>
  )
}

export function Plus() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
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
