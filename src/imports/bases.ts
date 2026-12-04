// Every base a scenario can start from: soundcalc's presets and the user's
// imported files, with the names to show for them.

import { useMemo } from 'react'
import { usePresets } from '@/engine/queries'
import { snapshot } from '@/overview/snapshot'
import { findImport, isImportId, useImports } from './store'

export type BaseInfo = {
  id: string
  name: string
  version: string | null
  /** Why soundcalc can't load it, or null. */
  problem: string | null
  imported: boolean
  /** Imports: the file name, or "pasted". */
  source?: string
}

/** Presets first (soundcalc's order), then imports, oldest first. Undefined until the presets are known. */
export function useBases(): BaseInfo[] | undefined {
  const presets = usePresets().data
  const imports = useImports((s) => s.imports)
  return useMemo(
    () =>
      presets && [
        ...presets.map((p) => ({ ...p, imported: false })),
        ...Object.values(imports)
          .sort((a, b) => a.importedAt.localeCompare(b.importedAt))
          .map((i) => ({
            id: i.id,
            name: i.name,
            version: i.version,
            problem: null,
            imported: true,
            source: i.source,
          })),
      ],
    [presets, imports],
  )
}

/** One base by id (imports seen only in this visit included). */
export function useBase(id: string): BaseInfo | undefined {
  const bases = useBases()
  const found = bases?.find((b) => b.id === id)
  if (found || !isImportId(id)) return found
  const session = findImport(id)
  return session && { ...session, problem: null, imported: true }
}

/** "ZisK 0.15.0", or "ZisK 0.15.0 (imported)". */
export function baseLabel(base: BaseInfo | undefined, fallback: string): string {
  if (!base) return fallback
  return [base.name, base.version].filter(Boolean).join(' ') + (base.imported ? ' (imported)' : '')
}

/** A short name: "ZisK", or "ZisK (imported)". */
export function baseName(base: BaseInfo | undefined, fallback: string): string {
  // Until the engine has listed the presets, the build-time snapshot knows
  // their names (so the page doesn't show "zisk" for a moment).
  if (!base) return snapshot.zkvms.find((z) => z.id === fallback)?.name ?? fallback
  return base.imported ? `${base.name} (imported)` : base.name
}
