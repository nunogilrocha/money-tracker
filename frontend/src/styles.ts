export const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bar'

/** What the screen is for. The only gold on the page. */
export const mainButton = `min-h-12 rounded-lg bg-coin px-5 font-bold text-note active:brightness-90 disabled:opacity-60 ${focusRing}`
/** Other things to do here. */
export const plainButton = `min-h-12 rounded-lg border border-bar px-3 font-semibold text-bar active:bg-band disabled:opacity-40 ${focusRing}`
/** Seldom needed, or not to be tapped by mistake. */
const quiet = `min-h-12 rounded-lg px-4 font-semibold active:bg-line disabled:opacity-40 ${focusRing}`
export const quietButton = `text-soft ${quiet}`
export const deleteButton = `text-alert ${quiet}`
export const textLink = `inline-flex min-h-11 shrink-0 items-center underline underline-offset-4 ${focusRing}`

/** Text, list and date fields. */
export const textInput = `field h-12 w-full min-w-0 rounded-lg border border-edge bg-field px-3 placeholder:text-soft ${focusRing}`

export const picked = 'bg-picked font-semibold text-on-picked'
export const chip = `min-h-11 max-w-56 shrink-0 truncate rounded-full px-4 text-sm ${focusRing}`
export const chipOff = 'bg-band active:bg-line'

/** The heading of a list: a tinted line across the page, as in a ledger. */
export const band = '-mx-5 flex min-h-10 items-center justify-between gap-3 bg-band px-5 font-semibold sm:rounded-lg'
