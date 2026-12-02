// Light/dark theme: dark by default, the user's choice remembered in
// localStorage. The theme is a `dark` class on <html> (index.css switches
// every color variable on it) plus the `color-scheme` property, which makes
// the browser draw its own controls (dropdowns, scrollbars) to match.
//
// index.html applies the saved theme before the first paint with a small
// inline script using the same key; keep the two in sync.

import { useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'

const STORAGE_KEY = 'soundcalc-studio:theme'

function readSaved(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    // Storage can be blocked (some privacy modes): fall back to the default.
    return 'dark'
  }
}

let current: Theme = readSaved()
const listeners = new Set<() => void>()

export function setTheme(theme: Theme) {
  current = theme
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Not saved, but still applied for this visit.
  }
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.documentElement.style.colorScheme = theme
  for (const listener of listeners) listener()
}

/** The current theme, re-rendering when it changes. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => current,
  )
}
