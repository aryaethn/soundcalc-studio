// What the parameter forms know about every key soundcalc's loader reads,
// per protocol family: label, help, type and range. Hand-written for good
// labels and controls; kept honest by the contract test
// (tests/parity/contract.py), which reads soundcalc's source and fails when
// a family's keys here differ from the keys soundcalc actually reads.
//
// Help texts follow soundcalc's own names and comments (soundcalc/pcs/*.py,
// soundcalc/circuits/*). No imports besides types: the parity test loads
// this file under Node.

export type FieldSpec = {
  label: string
  help?: string
  /**
   * When the key is absent, its value comes from the first of these that
   * is set: a key of the same section, or "@table.key" for a zkVM-wide
   * table (e.g. "@zkevm.field").
   */
  inherits?: string[]
  /** Only meaningful (and shown) when another key has this value. */
  showIf?: { key: string; equals: string }
} & (
  | { kind: 'int'; min: number; slider?: { min: number; max: number }; default?: number }
  | { kind: 'float'; min: number; max: number; default?: number }
  | { kind: 'blowup' } // a rate ρ, picked as 1/blowup
  | { kind: 'pow2'; minExp: number; maxExp: number }
  /** An exponent k; the quantity is 2^k (log_inv_rate, log_degree, ...). */
  | { kind: 'log2'; min: number; max: number }
  | { kind: 'bool'; default?: boolean }
  /** `optional`: the key may be absent, meaning soundcalc's default. */
  | { kind: 'select'; options: readonly { value: string; label: string }[]; optional?: string; default?: string }
  | { kind: 'intList'; min: number }
  | { kind: 'pow2List'; minExp: number; maxExp: number }
  /** A list of lists of whole numbers (WHIR's per-round, per-step grinding). */
  | { kind: 'intMatrix'; min: number }
  | { kind: 'readonly' }
)

/**
 * Lists that go together round by round. Their lengths depend on each
 * other, so the form edits them as one table and derives the count.
 */
export type RoundsSpec = {
  /** The key holding the number of rounds, kept equal to the lists' length. */
  count?: string
  /** One entry per round. */
  each: string[]
  /** One entry between consecutive rounds (rounds − 1 entries). */
  between: string[]
  /** One list per round, as long as that round's entry in `lengthFrom`. */
  perStep?: { key: string; lengthFrom: string }
  /** Whether rounds can be added and removed (no: the count comes from other keys). */
  resizable: boolean
}

export type FamilySpec = {
  fields: Record<string, FieldSpec>
  /**
   * Keys soundcalc reads without a fallback (section["key"]): a TOML
   * without them fails to load. Checked against soundcalc's source by the
   * contract test; used to validate imported TOML.
   */
  required: string[]
  rounds?: RoundsSpec
  /** zkVM-wide tables this family reads, e.g. [swirl]. */
  tables?: string[]
}

// ---- Building blocks ----

const grinding = (label: string, help: string, extra: Partial<{ default: number }> = {}): FieldSpec => ({
  kind: 'int',
  label,
  help,
  min: 0,
  slider: { min: 0, max: 40 },
  ...extra,
})
const count = (label: string, help: string, extra: Partial<{ default: number }> = {}): FieldSpec => ({
  kind: 'int',
  label,
  help,
  min: 1,
  ...extra,
})

/** soundcalc's fields (FIELD_MAP in soundcalc/common/fields.py). */
export const FIELDS = [
  { value: 'Goldilocks^2', label: 'Goldilocks²' },
  { value: 'Goldilocks^3', label: 'Goldilocks³' },
  { value: 'BabyBear^4', label: 'BabyBear⁴' },
  { value: 'BabyBear^5', label: 'BabyBear⁵' },
  { value: 'KoalaBear^4', label: 'KoalaBear⁴' },
  { value: 'KoalaBear^5', label: 'KoalaBear⁵' },
  { value: 'M31^4', label: 'M31⁴' },
  { value: 'M31^6', label: 'M31⁶' },
  { value: 'BN254', label: 'BN254' },
] as const

/** Per-circuit overrides of the zkVM header. */
const HEADER_OVERRIDES: Record<string, FieldSpec> = {
  field: {
    kind: 'select',
    label: 'Field',
    help: 'This circuit’s field, if it differs from the zkVM’s.',
    options: FIELDS,
    inherits: ['@zkevm.field'],
  },
  hash_size_bits: count('Hash size (bits)', 'Merkle hash output size for this circuit.', {}),
}
HEADER_OVERRIDES.hash_size_bits.inherits = ['@zkevm.hash_size_bits']

const REGIME_OPTIONS = [
  { value: 'unique', label: 'Unique decoding only' },
  { value: 'list', label: 'List decoding only' },
] as const

/** Keys every DEEP-ALI circuit reads (FRI_STARK, STIR, WHIR). */
const DEEP_ALI: Record<string, FieldSpec> = {
  ...HEADER_OVERRIDES,
  num_constraints: count('Constraints', 'Number of AIR constraints.'),
  air_max_degree: count('Max constraint degree', 'Highest AIR constraint degree.'),
  opening_points: count('Opening points', 'Most entries of one column referenced in a single constraint (max_combo).'),
  num_evals: {
    kind: 'int',
    label: 'Out-of-domain evaluations',
    help: 'Extension-field elements sent in the proof.',
    min: 0,
    default: 0,
  },
  gap_to_radius: {
    kind: 'float',
    label: 'Gap to radius',
    help: 'Pins the bound gap instead of letting soundcalc choose it.',
    min: 0,
    max: 1,
  },
  explicit_regime: {
    kind: 'select',
    label: 'Regime',
    help: 'Report only one proximity regime.',
    options: REGIME_OPTIONS,
    optional: 'Both (soundcalc’s default)',
  },
  batch_size: count('Batch size', 'Number of functions in the batched commitment (can exceed the column count).'),
  power_batching: {
    kind: 'bool',
    label: 'Power batching',
    help: 'On: coefficients are powers γⁱ of one challenge. Off: affine batching with independent challenges.',
  },
}

const FRI_COMMON: Record<string, FieldSpec> = {
  rho: { kind: 'blowup', label: 'Blowup (rate ρ)', help: 'The code rate ρ = 1 / blowup.' },
  num_queries: {
    kind: 'int',
    label: 'FRI queries',
    help: 'Number of FRI queries.',
    min: 1,
    slider: { min: 1, max: 300 },
  },
  fri_folding_factors: {
    kind: 'pow2List',
    label: 'Folding factors',
    help: 'One factor per FRI round.',
    minExp: 1,
    maxExp: 6,
  },
  fri_early_stop_degree: {
    kind: 'pow2',
    label: 'Early-stop degree',
    help: 'FRI stops folding at this degree; it sets the number of folding rounds.',
    minExp: 0,
    maxExp: 12,
  },
  multilinear_batching: {
    kind: 'bool',
    label: 'Multilinear batching',
    help: 'Batch with multilinear (instead of univariate) combination.',
    default: false,
  },
  grinding_query_phase: grinding('Grinding: query phase', 'Proof-of-work bits during the FRI query phase.', {
    default: 0,
  }),
  grinding_batching_phase: grinding('Grinding: batching', 'Proof-of-work bits for the batching step.', { default: 0 }),
}

/** STIR and WHIR: rounds of folding, queries and out-of-domain samples. */
const ROUNDS_COMMON: Record<string, FieldSpec> = {
  log_inv_rate: { kind: 'log2', label: 'Blowup (log₂)', help: 'The rate is 2^−k: 4 means blowup 16.', min: 1, max: 12 },
  log_degree: { kind: 'log2', label: 'Degree (log₂)', help: 'Polynomial degree bound 2^k.', min: 4, max: 32 },
  num_iterations: count('Rounds', 'Number of folding rounds; follows the rounds table.'),
  folding_factors: { kind: 'intList', label: 'Folding factor', help: 'Folding per round.', min: 2 },
  num_queries: { kind: 'intList', label: 'Queries', help: 'Queries per round.', min: 1 },
  grinding_bits_queries: {
    kind: 'intList',
    label: 'Query grinding',
    help: 'Proof-of-work bits per round’s queries.',
    min: 0,
  },
  num_ood_samples: { kind: 'intList', label: 'OOD samples', help: 'Out-of-domain samples between rounds.', min: 0 },
  grinding_bits_ood: {
    kind: 'intList',
    label: 'OOD grinding',
    help: 'Proof-of-work bits for the OOD samples.',
    min: 0,
  },
  grinding_batching_phase: grinding('Grinding: batching', 'Proof-of-work bits for the batching step.'),
}

const STIR_WHIR_ROUNDS = {
  count: 'num_iterations',
  each: ['folding_factors', 'num_queries', 'grinding_bits_queries'],
  between: ['num_ood_samples', 'grinding_bits_ood'],
  resizable: true,
}

const STIR_WHIR_REQUIRED = [
  'air_max_degree',
  'batch_size',
  'folding_factors',
  'grinding_batching_phase',
  'grinding_bits_folding',
  'grinding_bits_ood',
  'grinding_bits_queries',
  'log_degree',
  'log_inv_rate',
  'num_constraints',
  'num_iterations',
  'num_ood_samples',
  'num_queries',
  'opening_points',
  'power_batching',
]

const inheritsChain = (label: string, help: string, chain: string[], min = 1): FieldSpec => ({
  kind: 'int',
  label,
  help,
  min,
  inherits: chain,
})

// ---- The families ----

export const FAMILIES: Record<string, FamilySpec> = {
  // soundcalc/zkvms/zkvm.py: _build_fri_circuit_from_section
  FRI_STARK: {
    required: [
      'air_max_degree',
      'batch_size',
      'num_constraints',
      'num_queries',
      'opening_points',
      'power_batching',
      'rho',
      'trace_length',
    ],
    fields: {
      ...DEEP_ALI,
      ...FRI_COMMON,
      trace_length: {
        kind: 'pow2',
        label: 'Trace length',
        help: 'Domain size before low-degree extension.',
        minExp: 10,
        maxExp: 28,
      },
      grinding_commit_phase: grinding('Grinding: commit phase', 'Proof-of-work bits at every folding round.', {
        default: 0,
      }),
      grinding_deep: grinding('Grinding: DEEP', 'Proof-of-work bits during DEEP.', { default: 0 }),
      initial_tree_widths: {
        kind: 'intList',
        label: 'Initial tree widths',
        help: 'Base-field columns in each Merkle tree committed before FRI.',
        min: 0,
      },
    },
  },

  // _build_stir_circuit_from_section
  STIR: {
    required: STIR_WHIR_REQUIRED,
    fields: {
      ...DEEP_ALI,
      ...ROUNDS_COMMON,
      grinding_bits_folding: grinding('Grinding: folding', 'Proof-of-work bits for every folding step.'),
      initial_tree_widths: {
        kind: 'intList',
        label: 'Initial tree widths',
        help: 'Base-field columns in each Merkle tree committed first.',
        min: 0,
      },
    },
    rounds: STIR_WHIR_ROUNDS,
  },

  // _build_whir_circuit_from_section
  WHIR: {
    required: [...STIR_WHIR_REQUIRED, 'constraint_degree'],
    fields: {
      ...DEEP_ALI,
      ...ROUNDS_COMMON,
      constraint_degree: count('Constraint degree', 'Degree of the constraint folded into WHIR’s sumcheck.'),
      grinding_bits_folding: {
        kind: 'intMatrix',
        label: 'Folding grinding',
        help: 'Proof-of-work bits for each sumcheck step of each round.',
        min: 0,
      },
    },
    rounds: { ...STIR_WHIR_ROUNDS, perStep: { key: 'grinding_bits_folding', lengthFrom: 'folding_factors' } },
  },

  // _build_jagged_circuit_from_section: a FRI commitment to the dense trace.
  JAGGED: {
    required: [
      'air_max_degree',
      'dense_batch',
      'dense_length',
      'num_constraints',
      'num_queries',
      'power_batching',
      'rho',
      'trace_columns',
      'trace_length',
    ],
    fields: {
      ...HEADER_OVERRIDES,
      ...FRI_COMMON,
      explicit_regime: {
        kind: 'select',
        label: 'Regime',
        help: 'Jagged supports unique decoding only.',
        options: [REGIME_OPTIONS[0]],
        optional: 'Unique decoding (soundcalc’s default)',
      },
      gap_to_radius: DEEP_ALI.gap_to_radius,
      power_batching: DEEP_ALI.power_batching,
      trace_length: { kind: 'pow2', label: 'Trace length', help: 'Rows of the jagged trace.', minExp: 10, maxExp: 30 },
      trace_columns: count('Trace columns', 'Columns of the jagged trace.'),
      dense_length: {
        kind: 'pow2',
        label: 'Dense length',
        help: 'Length of the dense polynomial committed with FRI.',
        minExp: 10,
        maxExp: 30,
      },
      dense_batch: count('Dense batch size', 'Functions batched in the dense FRI commitment.'),
      num_constraints: DEEP_ALI.num_constraints,
      air_max_degree: DEEP_ALI.air_max_degree,
    },
  },

  // _build_swirl_circuit_from_section (soundcalc/circuits/swirl)
  SWIRL: {
    required: [
      'constraint_degree',
      'explicit_regime',
      'l_skip',
      'log_blowup',
      'max_constraints_per_air',
      'max_interactions_per_air',
      'max_log_trace_height',
      'n_stack',
      'num_airs',
      'num_trace_columns',
      'w_stack',
      'whir_folding_pow_bits',
      'whir_mu_pow_bits',
      'whir_num_queries',
    ],
    fields: {
      ...HEADER_OVERRIDES,
      explicit_regime: {
        kind: 'select',
        label: 'Regime',
        help: 'The proximity regime SWIRL proves in.',
        options: REGIME_OPTIONS,
      },
      explicit_m: {
        kind: 'int',
        label: 'List-decoding m',
        help: 'The multiplicity parameter for list decoding.',
        min: 1,
        showIf: { key: 'explicit_regime', equals: 'list' },
      },
      l_skip: {
        kind: 'int',
        label: 'Skipped rounds (l_skip)',
        help: 'Univariate skip: rounds folded into the first step.',
        min: 0,
      },
      n_stack: { kind: 'int', label: 'Stacking height (n_stack)', help: 'Log₂ of the stacked trace height.', min: 0 },
      w_stack: count('Stacking width (w_stack)', 'Columns after stacking.'),
      log_blowup: { kind: 'log2', label: 'Blowup (log₂)', help: 'WHIR’s rate is 2^−k.', min: 1, max: 8 },
      whir_folding_pow_bits: grinding('Grinding: WHIR folding', 'Proof-of-work bits for each folding step.'),
      whir_mu_pow_bits: grinding('Grinding: WHIR batching (μ)', 'Proof-of-work bits for the batching challenge.'),
      whir_num_queries: { kind: 'intList', label: 'WHIR queries', help: 'Queries per WHIR round.', min: 1 },
      constraint_degree: count('Constraint degree', 'Highest constraint degree.'),
      logup_pow_bits: {
        ...grinding('Grinding: LogUp', 'Proof-of-work bits for LogUp, if this circuit differs from the zkVM’s.'),
        inherits: ['@swirl.logup_pow_bits'],
      },
      max_constraints_per_air: count('Constraints per AIR (max)', 'Most constraints in any AIR.'),
      num_airs: count('AIRs', 'Number of AIRs.'),
      max_log_trace_height: { kind: 'int', label: 'Trace height (log₂, max)', help: 'Tallest trace.', min: 0 },
      num_trace_columns: count('Trace columns', 'Total trace columns.'),
      max_interactions_per_air: {
        kind: 'int',
        label: 'Interactions per AIR (max)',
        help: 'Most bus interactions in any AIR.',
        min: 0,
      },
      soundness_max_constraints_per_air: inheritsChain(
        'Soundness: constraints per AIR',
        'The value soundness is computed for.',
        ['max_constraints_per_air'],
      ),
      soundness_num_airs: inheritsChain('Soundness: AIRs', 'The value soundness is computed for.', ['num_airs']),
      soundness_max_log_trace_height: inheritsChain(
        'Soundness: trace height (log₂)',
        'The value soundness is computed for.',
        ['max_log_trace_height'],
        0,
      ),
      soundness_num_trace_columns: inheritsChain('Soundness: trace columns', 'The value soundness is computed for.', [
        'num_trace_columns',
      ]),
      soundness_max_interactions_per_air: inheritsChain(
        'Soundness: interactions per AIR',
        'The value soundness is computed for.',
        ['max_interactions_per_air'],
        0,
      ),
      proof_size_num_airs: inheritsChain('Proof size: AIRs', 'The value the proof size is computed for.', [
        'soundness_num_airs',
        'num_airs',
      ]),
      proof_size_max_log_trace_height: inheritsChain(
        'Proof size: trace height (log₂)',
        'The value the proof size is computed for.',
        ['soundness_max_log_trace_height', 'max_log_trace_height'],
        0,
      ),
      proof_size_num_trace_columns: inheritsChain(
        'Proof size: trace columns',
        'The value the proof size is computed for.',
        ['soundness_num_trace_columns', 'num_trace_columns'],
      ),
      proof_size_max_interactions_per_air: inheritsChain(
        'Proof size: interactions per AIR',
        'The value the proof size is computed for.',
        ['soundness_max_interactions_per_air', 'max_interactions_per_air'],
        0,
      ),
      proof_size_num_public_values: {
        kind: 'int',
        label: 'Proof size: public values',
        help: 'Public values in the proof.',
        min: 0,
        default: 0,
      },
      // soundcalc/circuits/swirl/circuit.py: PROOF_SHAPE_INPUTS (no default: shown when the preset sets them).
      proof_size_num_gkr_rounds: { kind: 'int', label: 'Proof size: GKR rounds', min: 0 },
      proof_size_num_column_openings: { kind: 'int', label: 'Proof size: column openings', min: 0 },
      proof_size_num_opening_parts: { kind: 'int', label: 'Proof size: opening parts', min: 0 },
      proof_size_num_cached_commitments: { kind: 'int', label: 'Proof size: cached commitments', min: 0 },
      proof_size_num_commitments: { kind: 'int', label: 'Proof size: commitments', min: 0 },
    },
    rounds: { each: ['whir_num_queries'], between: [], resizable: false },
    tables: ['swirl'],
  },
}

/**
 * zkVM-wide tables: the header every family reads, and [swirl]. soundcalc
 * reads every key of both without a fallback (the header's field and hash
 * size are the defaults circuits fall back to, and Python evaluates a
 * default even when it isn't used). `extra`: keys soundcalc reads that the
 * form doesn't edit.
 */
export const TABLES: Record<string, { title: string; fields: Record<string, FieldSpec>; extra?: string[] }> = {
  zkevm: {
    title: 'Whole zkVM',
    extra: ['name', 'version'],
    fields: {
      field: {
        kind: 'select',
        label: 'Field',
        help: 'The field every circuit uses unless it sets its own.',
        options: FIELDS,
      },
      hash_size_bits: count('Hash size (bits)', 'Merkle hash output size, unless a circuit sets its own.'),
    },
  },
  swirl: {
    title: 'All SWIRL circuits ([swirl])',
    fields: {
      logup_max_interaction_count: count('LogUp: max interaction count', 'Largest number of bus interactions.'),
      logup_log_max_message_length: count('LogUp: message length (log₂, max)', 'Longest bus message.'),
      logup_pow_bits: grinding('Grinding: LogUp', 'Proof-of-work bits for LogUp, unless a circuit sets its own.'),
    },
  },
}

/** Required keys of a lookup, besides its name (checked by the contract test). */
export const LOOKUP_REQUIRED = ['rows_L', 'rows_T']

/** Keys of each [[circuits.lookups]] entry (_parse_lookups_from_toml). */
export const LOOKUP_FIELDS: Record<string, FieldSpec> = {
  logup_type: {
    kind: 'select',
    label: 'LogUp type',
    options: [
      { value: 'univariate', label: 'Univariate' },
      { value: 'multivariate', label: 'Multivariate' },
    ],
    default: 'univariate',
  },
  rows_L: { kind: 'int', label: 'Rows looked up (L)', min: 0 },
  rows_T: { kind: 'int', label: 'Table rows (T)', min: 0 },
  num_columns_S: { kind: 'int', label: 'Columns (S)', min: 1, default: 1 },
  num_lookups_M: { kind: 'int', label: 'Lookups (M)', min: 1, default: 1 },
  grinding_bits_lookup: grinding('Grinding', 'Proof-of-work bits for this lookup.', { default: 0 }),
  multilinear_fingerprint: { kind: 'bool', label: 'Multilinear fingerprint' },
  reduction_error: {
    kind: 'float',
    label: 'Reduction error',
    help: 'Extra soundness error of the reduction.',
    min: 0,
    max: 1,
    default: 0,
  },
}

/** Keys that identify a section rather than parameterize it. */
export const STRUCTURAL = new Set(['name', 'protocol_family', 'lookups'])
