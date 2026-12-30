/**
 * Movements waiting to be sent. Everything new is stored on the phone first and sent right after,
 * so it survives a lost connection or a closed app. The ID is made on the phone and the server
 * replaces by ID, so sending twice never duplicates.
 */
import { useSyncExternalStore } from 'react'
import { deleteMovement, LoginNeeded, Refused, saveMovement, type Movement, type MovementInput } from './api'

export interface Entry {
  id: string
  /** What to save, or null to delete it. */
  movement: Movement | null
  /** Changes with every edit, so a reply about an older version does not discard a newer one. */
  version: string
  /** It may already be on the server, even if no answer came back. */
  attempted: boolean
  /** The server said no: it needs to be corrected. */
  refused: boolean
}

interface State {
  entries: Entry[]
  /** Why the last attempt to send stopped. */
  problem?: 'login' | 'error'
}

const KEY = 'outbox'
const listeners = new Set<() => void>()
const syncedListeners = new Set<() => void>()

function read(): Entry[] {
  const saved = localStorage.getItem(KEY)
  return saved ? JSON.parse(saved) : []
}

let state: State = { entries: [] }

function publish(next: State) {
  state = next
  listeners.forEach((l) => l())
}

/** Always starts from what is stored, because another tab may have changed it. */
function change(edit: (entries: Entry[]) => Entry[]) {
  const entries = edit(read())
  localStorage.setItem(KEY, JSON.stringify(entries))
  publish({ ...state, entries })
}

const patch = (e: Entry, values: Partial<Entry>) =>
  change((all) => all.map((x) => (x.id === e.id && x.version === e.version ? { ...x, ...values } : x)))

const drop = (e: Entry) =>
  change((all) => all.filter((x) => x.id !== e.id || x.version !== e.version))

const toInput = (m: Movement): MovementInput => ({
  type: m.type as MovementInput['type'],
  date: m.date,
  amount_cents: m.amount_cents,
  description: m.description,
  category_id: m.category_id,
  account_id: m.account_id,
  to_account_id: m.to_account_id,
})

async function sendAll() {
  let sent = false
  let problem: State['problem']
  for (const entry of read()) {
    if (entry.refused) continue
    patch(entry, { attempted: true })
    try {
      if (entry.movement) await saveMovement(entry.id, toInput(entry.movement))
      else await deleteMovement(entry.id)
      drop(entry)
      sent = true
    } catch (e) {
      if (e instanceof Refused) {
        if (entry.movement) patch(entry, { refused: true })
        else drop(entry)
        continue
      }
      problem = e instanceof LoginNeeded ? 'login' : 'error'
      break
    }
  }
  publish({ entries: read(), problem })
  if (sent) syncedListeners.forEach((l) => l())
}

let running: Promise<void> | undefined
let again = false

/** Send what is waiting, one at a time and in order. */
export function flush(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      await sendAll()
    } while (again)
  })().finally(() => { running = undefined })
  return running
}

const put = (id: string, movement: Movement | null, attempted: boolean) =>
  change((all) => [
    ...all.filter((e) => e.id !== id),
    { id, movement, version: crypto.randomUUID(), attempted, refused: false },
  ])

/** Store on the phone and send in the background. Throws only if the phone cannot store it. */
export function queueSave(movement: Movement) {
  const old = read().find((e) => e.id === movement.id)
  put(movement.id, movement, old?.attempted ?? false)
  void flush()
}

export function queueDelete(id: string) {
  const old = read().find((e) => e.id === id)
  if (old && !old.attempted) change((all) => all.filter((e) => e.id !== id))
  else {
    put(id, null, true)
    void flush()
  }
}

export function onSynced(listener: () => void) {
  syncedListeners.add(listener)
  return () => { syncedListeners.delete(listener) }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const useOutbox = () => useSyncExternalStore(subscribe, () => state)

/** Read what was left from last time. Call once, when the app starts. */
export function startOutbox() {
  publish({ entries: read() })
  addEventListener('storage', (e) => { if (e.key === KEY) publish({ ...state, entries: read() }) })
}
