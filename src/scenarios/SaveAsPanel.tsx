// The "Save as" popover's contents: a name, then save. Loaded on demand.

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { PopoverContent, PopoverTitle } from '@/components/ui/popover-content'

export function SaveAsPanel({ suggestedName, onSave }: { suggestedName: string; onSave: (name: string) => void }) {
  const [name, setName] = useState(suggestedName)
  const trimmed = name.trim()
  return (
    <PopoverContent align="start" className="w-80">
      <PopoverTitle>Save as a new scenario</PopoverTitle>
      {/* A real <form>: Enter in the field submits it, for free. */}
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (trimmed) onSave(trimmed)
        }}
      >
        <label className="text-xs text-muted-foreground">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            // Selected on open, so typing replaces the suggestion.
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            maxLength={120}
            className="mt-1 w-full rounded-md border border-input bg-card transition-colors duration-150 hover:border-foreground/30 px-2 py-1 text-sm text-foreground"
          />
        </label>
        <Button type="submit" size="sm" disabled={!trimmed} className="self-end">
          Save
        </Button>
      </form>
    </PopoverContent>
  )
}
