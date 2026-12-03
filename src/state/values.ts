// Comparing parameter values. In its own small file on purpose: the first
// screen needs it (to know whether opening a zkVM would lose unsaved
// changes), and importing it from the form module would pull every form's
// metadata into the first load. A bundle is split per file, not per function.

import type { TomlValue } from 'smol-toml'

/** Equality for TOML values, including arrays (used to drop no-op overrides). */
export function sameValue(a: TomlValue | undefined, b: TomlValue | undefined): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameValue(v, b[i]))
  return a === b
}
