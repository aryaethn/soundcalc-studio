// A two-or-more-way switch ("Compact | Detailed") on top of shadcn's
// ToggleGroup. Generic over the value type, so each caller gets its own
// union type back (e.g. 'compact' | 'detailed') instead of plain strings.

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

type Props<T extends string> = {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}

export function SegmentedSwitch<T extends string>({ label, value, options, onChange }: Props<T>) {
  return (
    <ToggleGroup
      aria-label={label}
      size="sm"
      variant="outline"
      spacing={0}
      value={[value]}
      // Base UI reports an empty array when the pressed item is clicked
      // again; one option must always be active, so ignore that.
      onValueChange={(next) => next[0] && onChange(next[0] as T)}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value}>
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
