// Light/dark theme (decision 33c): follows the system setting unless the
// user picks one; that choice is remembered in localStorage. The theme is a
// `dark` class on <html> (index.css switches every color variable on it)
// plus the `color-scheme` property, which makes the browser draw its own
// controls (dropdowns, scrollbars) to match.
//
// index.html applies the same logic before the first paint with a small
// inline script using the same key; keep the two in sync.

import { useSyncExternalStore } from 'react'

/** The theme on screen. */
export type Theme = 'dark' | 'light'
/** What the user chose: a theme, or whatever the system says. */
export type ThemePreference = Theme | 'system'

const STORAGE_KEY = 'soundcalc-studio:theme'
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  } catch {
    // Storage can be blocked (some privacy modes): follow the system.
    return 'system'
  }
}

const resolve = (preference: ThemePreference): Theme =>
  preference === 'system' ? (systemDark.matches ? 'dark' : 'light') : preference

let preference: ThemePreference = readPreference()
let current: Theme = resolve(preference)
const listeners = new Set<() => void>()

function apply() {
  current = resolve(preference)
  document.documentElement.classList.toggle('dark', current === 'dark')
  document.documentElement.style.colorScheme = current
  for (const listener of listeners) listener()
}

// The system setting can change while the page is open (macOS switches at
// sunset, say): follow it, unless the user picked a theme.
systemDark.addEventListener('change', () => {
  if (preference === 'system') apply()
})

export function setThemePreference(next: ThemePreference) {
  preference = next
  try {
    if (next === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Not saved, but still applied for this visit.
  }
  apply()
}

/** Pick a theme explicitly (a restored backup, say). */
export const setTheme = (theme: Theme) => setThemePreference(theme)

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The theme on screen, re-rendering when it changes. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => current)
}

/** The user's choice (including "system"), re-rendering when it changes. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, () => preference)
}
