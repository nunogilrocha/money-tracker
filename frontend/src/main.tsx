import '@fontsource-variable/bricolage-grotesque'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { clearOldCaches } from './cache'
import './index.css'
import { startOutbox } from './outbox'
import { startTheme } from './theme'

startTheme()
clearOldCaches()
startOutbox()
// Ask the phone not to clear what is waiting to be sent.
void navigator.storage?.persist?.()
if (import.meta.env.PROD) void navigator.serviceWorker?.register('/sw.js').catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
