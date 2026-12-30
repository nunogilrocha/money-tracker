/** Light, dark or the same as the phone. Kept on each phone, not shared. */
import { useState } from 'react'

export type Theme = 'auto' | 'light' | 'dark'

const KEY = 'theme'
const system = matchMedia('(prefers-color-scheme: dark)')

function read(): Theme {
  const saved = localStorage.getItem(KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'auto'
}

function apply() {
  const theme = read()
  document.documentElement.dataset.theme = theme === 'auto' ? (system.matches ? 'dark' : 'light') : theme
}

/** Call once. A script in index.html does the same before the first paint. */
export function startTheme() {
  apply()
  system.addEventListener('change', apply)
}

export function useTheme() {
  const [theme, setTheme] = useState(read)
  const choose = (next: Theme) => {
    localStorage.setItem(KEY, next)
    apply()
    setTheme(next)
  }
  return [theme, choose] as const
}
