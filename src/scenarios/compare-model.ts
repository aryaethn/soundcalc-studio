// Types and helpers shared by the compare page and its parts.

import type { TomlTable } from 'smol-toml'
import type { WorstCaseCircuit, ZkvmResult } from '@/engine/protocol'
import type { ParamRef } from '@/state/overrides'
import type { Overrides } from '@/state/scenario'
import { fieldLabel, fieldsFor } from '@/workbench/params'
import type { ColumnRef } from './columns'

/** A column, resolved to a zkVM and its edits. */
export type Column = {
  key: string
  ref: ColumnRef
  title: string
  subtitle: string
  /** null: the column points at something that no longer exists. */
  scenario: { presetId: string; overrides: Overrides } | null
}

export type ColumnData = {
  column: Column
  config: TomlTable | undefined
  result: { data?: ZkvmResult; error?: Error }
  worstCase: WorstCaseCircuit[] | undefined
}

export const formatNumber = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

export function specOf(config: TomlTable | undefined, ref: ParamRef) {
  return config ? fieldsFor(config, ref.circuit)?.find((f) => f.key === ref.key)?.spec : undefined
}

export function paramLabel(config: TomlTable | undefined, ref: ParamRef): string {
  return fieldLabel(config, ref.circuit, ref.key)
}
