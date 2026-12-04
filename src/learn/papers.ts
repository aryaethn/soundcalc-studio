// The papers soundcalc's bounds come from (decision 30b). Every link here is
// the one soundcalc itself gives (its README, its code comments or its math
// companion's bibliography); titles and authors only where soundcalc's
// bibliography has them. "usedFor" says what soundcalc takes from each,
// from its code and README.

export type Paper = {
  /** The short name soundcalc uses. */
  cite: string
  title?: string
  authors?: string
  url: string
  usedFor: string
}

export const PAPERS = {
  BCHKS25: {
    cite: 'BCHKS25',
    url: 'https://eprint.iacr.org/2025/2055',
    usedFor:
      'The proximity-gap bounds behind every hash-based round: unique decoding (Corollary 1.4, via Theorem 1.3) and the Johnson bound (Theorem 4.2), plus batching with multilinear weights (Section 4.1).',
  },
  BCIKS20: {
    cite: 'BCIKS20',
    url: 'https://eprint.iacr.org/archive/2020/654/20210703:203025',
    usedFor:
      'Batching errors: random powers of one challenge (Theorem 6.2, “parameterized curves”) and independent coefficients (Theorem 1.6, “affine spaces”).',
  },
  Ha22: {
    cite: 'Ha22',
    title: 'A summary on the FRI low degree test',
    authors: 'Ulrich Haböck',
    url: 'https://eprint.iacr.org/archive/2022/1216/20241217:162441',
    usedFor:
      'The ALI and DEEP errors of DEEP-ALI circuits (Theorem 8), the condition for multi-point quotients (Section 4.1.3), and ρ⁺ (page 16).',
  },
  ethSTARK: {
    cite: 'ethSTARK',
    url: 'https://eprint.iacr.org/archive/2021/582/20250608:155119',
    usedFor: 'Listed by soundcalc among the papers it is based on.',
  },
  eSTARK: {
    cite: 'eSTARK',
    url: 'https://eprint.iacr.org/archive/2023/474/20230331:165019',
    usedFor: 'Listed by soundcalc among the papers it is based on.',
  },
  FRI: {
    cite: 'FRI',
    url: 'https://eccc.weizmann.ac.il/report/2017/134/revision/2/download',
    usedFor: 'The FRI polynomial commitment: commit-phase folding and the query phase.',
  },
  STIR: {
    cite: 'STIR (ACFY24)',
    title: 'STIR: Reed–Solomon Proximity Testing with Fewer Queries',
    authors: 'Gal Arnon, Alessandro Chiesa, Giacomo Fenzi, Eylon Yogev',
    url: 'https://eprint.iacr.org/archive/2024/390/20250127:100906',
    usedFor: 'STIR’s round-by-round soundness (Construction 5.2, Lemma 5.4): folding, OOD, shift and final errors.',
  },
  WHIR: {
    cite: 'WHIR',
    url: 'https://eprint.iacr.org/archive/2024/1586/20241121:081615',
    usedFor: 'WHIR’s round-by-round soundness (Theorem 5.2): folding, OOD, shift and final errors.',
  },
  Gruen24: {
    cite: 'Gruen 2024',
    title: 'Some Improvements for the PIOP for ZeroCheck',
    authors: 'Angus Gruen',
    url: 'https://eprint.iacr.org/2024/108',
    usedFor: 'An optimization soundcalc counts in WHIR’s proof size (Section 3.1).',
  },
  Jagged: {
    cite: 'Jagged PCS',
    url: 'https://eprint.iacr.org/2025/917',
    usedFor: 'The jagged polynomial commitment (SP1): reducing a padded trace to one dense polynomial.',
  },
  SWIRL: {
    cite: 'SWIRL',
    url: 'https://openvm.dev/swirl.pdf',
    usedFor: 'The SWIRL proof system (OpenVM 2): LogUp-GKR, zerocheck, stacked reduction and WHIR components.',
  },
  LogUp: {
    cite: 'LogUp',
    title: 'Multivariate lookups based on logarithmic derivatives',
    authors: 'Ulrich Haböck',
    url: 'https://eprint.iacr.org/2022/1530',
    usedFor: 'Lookup arguments: the error of looking up the rows of one table in another.',
  },
  LogUpGKR: {
    cite: 'LogUp-GKR',
    title: 'Improving logarithmic derivative lookups using GKR',
    authors: 'Shahar Papini, Ulrich Haböck',
    url: 'https://eprint.iacr.org/2023/1284',
    usedFor: 'Multivariate lookups proved with GKR, which add a GKR soundness term.',
  },
  RBR: {
    cite: 'Round-by-round soundness',
    url: 'https://eprint.iacr.org/2019/1261.pdf',
    usedFor: 'The notion soundcalc measures: a bit level for each round, the total being their minimum.',
  },
} satisfies Record<string, Paper>

export type PaperId = keyof typeof PAPERS
