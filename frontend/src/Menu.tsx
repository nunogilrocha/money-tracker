import { focusRing, mainButton } from './styles'
import { TABS } from './tabs'
import { Rosette, TabIcon } from './ui'

/** The first screen: the symbol, and every screen within reach of the thumb. */
export function Menu({ appName }: { appName: string }) {
  const [main, ...others] = TABS
  return (
    <main className="flex min-h-dvh flex-col bg-note">
      <div className="flex flex-1 flex-col items-center justify-center gap-2 overflow-hidden px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-6 text-white">
        <div className="relative isolate grid h-[min(21rem,36dvh)] place-items-center">
          <Rosette className="-z-10 h-full text-engraving/45" />
          {/* Only the coin: the picture has a square background. */}
          <img src="/public/icon-512.png" alt="" className="h-[52%] w-auto [clip-path:circle(41.5%)]" />
        </div>
        <h1 className="text-center text-4xl font-bold tracking-tight">{appName}</h1>
      </div>
      <div className="coin-edge shrink-0" />
      {/* The room at the bottom is for the message about the connection. */}
      <nav className="bg-paper pt-5 pb-[calc(env(safe-area-inset-bottom)+3.75rem)]">
        <div className="mx-auto max-w-xl px-5">
          <a href={`#/${main.page}`} className={`flex h-16 items-center justify-center gap-3 text-xl ${mainButton}`}>
            <TabIcon path={main.icon} bold />
            {main.label}
          </a>
          <ul className="mt-3 grid grid-cols-2 gap-3">
            {others.map((t) => (
              <li key={t.page}>
                <a href={`#/${t.page}`} className={`flex h-[clamp(4rem,9dvh,5.25rem)] flex-col items-center justify-center gap-1 rounded-lg bg-band font-semibold active:bg-line ${focusRing}`}>
                  <TabIcon path={t.icon} />
                  {t.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </main>
  )
}
