// The theme control: System, Light or Dark (decision 33c). Three icons in a
// radio group: one choice of three, announced as such ("Theme, Dark, 3 of
// 3, selected"); arrow keys move between them, as in any radio group.

import { Monitor, Moon, Sun } from 'lucide-react'
import { setThemePreference, type ThemePreference, useThemePreference } from './theme'

const OPTIONS: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
]

export function ThemeSwitch() {
  const preference = useThemePreference()
  return (
    <div role="radiogroup" aria-label="Theme" className="flex items-center rounded-md p-0.5 ring-1 ring-border">
      {OPTIONS.map(({ value, label, Icon }) => {
        const checked = preference === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={label}
            title={label}
            // Only the chosen one is a Tab stop; arrows move within the group.
            tabIndex={checked ? 0 : -1}
            onClick={() => setThemePreference(value)}
            onKeyDown={(event) => {
              const step =
                event.key === 'ArrowRight' || event.key === 'ArrowDown'
                  ? 1
                  : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                    ? -1
                    : 0
              if (!step) return
              event.preventDefault()
              const index = (OPTIONS.findIndex((o) => o.value === preference) + step + OPTIONS.length) % OPTIONS.length
              setThemePreference(OPTIONS[index].value)
              const group = event.currentTarget.parentElement
              group?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[index]?.focus()
            }}
            className={`grid size-6 place-items-center rounded-[5px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
              checked ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon aria-hidden className="size-3.5" />
          </button>
        )
      })}
    </div>
  )
}
