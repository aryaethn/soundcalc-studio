import { usePresets } from '@/engine/queries'
import { useStudio } from '@/state/studio'

export function PresetPicker() {
  // Each selector picks one value, so this component re-renders only when
  // that value changes, not on every change to the store.
  const presetId = useStudio((s) => s.presetId)
  const selectPreset = useStudio((s) => s.selectPreset)
  const presets = usePresets()

  return (
    <label className="flex items-center gap-2 text-sm">
      zkVM
      <select
        className="rounded-md border border-input bg-background px-2 py-1"
        value={presetId}
        onChange={(event) => selectPreset(event.target.value)}
        disabled={!presets.data}
      >
        {presets.data ? (
          presets.data.map((p) => (
            // Presets soundcalc can't load stay visible but can't be picked,
            // so it's clear they exist and why they're unavailable.
            <option key={p.id} value={p.id} disabled={p.problem !== null} title={p.problem ?? undefined}>
              {[p.name, p.version].filter(Boolean).join(' ')}
              {p.problem && (p.problem.startsWith('KeyError') ? ' (incomplete config)' : ' (can’t be loaded)')}
            </option>
          ))
        ) : (
          <option>Loading…</option>
        )}
      </select>
    </label>
  )
}
