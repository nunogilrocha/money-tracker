import { TABS } from './tabs'
import { TabIcon } from './ui'

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white'

/** The first screen: the symbol, and every screen within reach of the thumb. */
export function Menu({ appName }: { appName: string }) {
  const [main, ...others] = TABS
  return (
    <main className="flex min-h-dvh flex-col bg-note text-white">
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-6">
        <img src="/public/icon-512.png" alt="" className="size-40 rounded-3xl" />
        <h1 className="text-center text-4xl font-bold tracking-tight">{appName}</h1>
      </div>
      <nav className="mx-auto w-full max-w-xl px-5 pb-[calc(env(safe-area-inset-bottom)+4.5rem)]">
        <a href={`#/${main.page}`} className={`flex min-h-16 items-center justify-center gap-3 rounded-xl bg-coin text-xl font-bold text-note active:brightness-90 ${focus}`}>
          <TabIcon path={main.icon} bold />
          {main.label}
        </a>
        <ul className="mt-3 grid grid-cols-2 gap-3">
          {others.map((t) => (
            <li key={t.page}>
              <a href={`#/${t.page}`} className={`flex min-h-16 items-center gap-2.5 rounded-xl bg-white/10 px-3 min-[380px]:px-4 font-semibold active:bg-white/20 ${focus}`}>
                <TabIcon path={t.icon} />
                {t.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  )
}
