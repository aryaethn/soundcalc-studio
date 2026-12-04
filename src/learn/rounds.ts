// "Why this number" (decision 30d): what each round in the per-round table
// is, how soundcalc computes its error, and where that comes from. Rounds
// are matched by protocol family and label; the labels are soundcalc's own
// (e.g. "commit round 3", "fold(i=1,s=2)"). Formulas follow soundcalc's
// code; the sources point to it and to its math companion.

import type { PaperId } from './papers.ts'
import type { SourceKey } from './sources.ts'

export type RoundExplanation = {
  title: string
  /** What the round is, in one or two sentences. */
  what: string
  /** How soundcalc computes its error. */
  how: string
  sources: SourceKey[]
  papers: PaperId[]
}

type Rule = { family: string[]; match: RegExp; explain: (m: RegExpMatchArray, family: string) => RoundExplanation }

/** Each family's math companion section on batching. */
const BATCHING_DOC: Record<string, SourceKey> = {
  STIR: 'doc.stir.batching',
  WHIR: 'doc.whir.batching',
}

const ANY = ['FRI_STARK', 'STIR', 'WHIR', 'JAGGED', 'SWIRL']
const DEEP_ALI = ['FRI_STARK', 'STIR', 'WHIR']
const FRI_LIKE = ['FRI_STARK', 'JAGGED']

const RULES: Rule[] = [
  // ---- Shared ----
  {
    family: ['FRI_STARK', 'STIR', 'WHIR', 'JAGGED'],
    match: /^batching$/,
    explain: (_, family) => ({
      title: 'Batching',
      what: 'All committed functions are combined into one with random coefficients, so a single low-degree test covers them. This round is the chance that the combination looks close to the code while some function is not.',
      how: 'The error comes from the regime’s proximity-gap bound for the code, and depends on how the coefficients are drawn: powers of one challenge (it then grows with the batch size), independent coefficients, or multilinear weights. Batching grinding divides it by 2ᵍ.',
      sources: ['code.batching', BATCHING_DOC[family] ?? 'doc.fri.batching', 'code.udr', 'code.jbr'],
      papers: ['BCIKS20', 'BCHKS25'],
    }),
  },
  {
    family: DEEP_ALI,
    match: /^ALI$/,
    explain: () => ({
      title: 'ALI (algebraic linking)',
      what: 'The AIR’s constraints are combined into one with random coefficients before the low-degree test.',
      how: 'Error = L⁺ · (number of constraints) / |F|, where L⁺ is the list size the regime allows (1 in UDR). More constraints lower it; a bigger extension field raises it.',
      sources: ['code.deepali'],
      papers: ['Ha22'],
    }),
  },
  {
    family: DEEP_ALI,
    match: /^DEEP$/,
    explain: () => ({
      title: 'DEEP (out-of-domain sampling)',
      what: 'The verifier picks a random point outside the domain; the prover’s claimed values there are checked through quotients.',
      how: 'Error = L⁺ · (d·(k + m − 1) + k − 1) / (|F| − k − n), with d the maximum constraint degree, k the trace length, m the opening points and n the domain size, divided by 2ᵍ for DEEP grinding.',
      sources: ['code.deepali'],
      papers: ['Ha22'],
    }),
  },

  // ---- FRI (and the dense FRI inside Jagged) ----
  {
    family: FRI_LIKE,
    match: /^commit round (\d+)$/,
    explain: (m) => ({
      title: `FRI commit round ${m[1]}`,
      what: `Folding round ${m[1]} of FRI’s commit phase: the function is folded by this round’s folding factor with a random challenge.`,
      how: `The error is the regime’s proximity-gap bound for the folded code, with the round’s folding factor as the number of functions combined. Commit-phase grinding divides every round’s error by 2ᵍ.`,
      sources: ['code.fri.commit', 'doc.fri.commit'],
      papers: ['FRI', 'BCHKS25'],
    }),
  },
  {
    family: FRI_LIKE,
    match: /^query phase$/,
    explain: () => ({
      title: 'FRI query phase',
      what: 'The verifier checks the committed functions at random positions. It is usually the round that limits a FRI circuit.',
      how: 'Each query catches a far function with probability at least θ, the regime’s proximity parameter (UDR: (1−ρ)/2), so the error is (1−θ)^queries, divided by 2ᵍ for query grinding. More queries, more grinding or a bigger blowup raise it.',
      sources: ['code.fri.query', 'doc.fri.query', 'readme.regimes'],
      papers: ['FRI', 'BCHKS25'],
    }),
  },

  // ---- STIR ----
  {
    family: ['STIR'],
    match: /^fold\(i=0\)$/,
    explain: () => ({
      title: 'STIR initial folding',
      what: 'The first function is folded by 2^k₀ with a random challenge.',
      how: 'The error is the regime’s proximity-gap bound for 2^k₀ functions over the folded code (folding uses powers of one challenge), divided by 2ᵍ for the folding grinding.',
      sources: ['code.stir.fold', 'doc.stir.fold'],
      papers: ['STIR', 'BCHKS25'],
    }),
  },
  {
    family: ['STIR'],
    match: /^OOD\(i=(\d+)\)$/,
    explain: (m) => ({
      title: `STIR OOD samples, iteration ${m[1]}`,
      what: `In iteration ${m[1]}, the prover answers evaluations at random out-of-domain points, committing to one of the codewords that may be close.`,
      how: 'Error = (ℓ² / 2) · (2^m / (|F| − n))^s, with ℓ the list size, 2^m the degree, n the domain size and s the OOD samples, divided by 2ᵍ for OOD grinding.',
      sources: ['code.stir.ood', 'doc.stir.ood'],
      papers: ['STIR'],
    }),
  },
  {
    family: ['STIR'],
    match: /^shift\(i=(\d+)\)$/,
    explain: (m) => ({
      title: `STIR shift, iteration ${m[1]}`,
      what: `The queries to the previous function, the degree correction and the folding of iteration ${m[1]}’s function, counted as one round.`,
      how: 'Three terms: (1−δ)^t for the t queries into the previous function, a proximity-gap term for combining their answers with the OOD answers, and the folding error of this iteration. Divided by 2ᵍ for the previous iteration’s query grinding.',
      sources: ['code.stir.shift', 'doc.stir.shift'],
      papers: ['STIR', 'BCHKS25'],
    }),
  },
  {
    family: ['STIR'],
    match: /^fin$/,
    explain: () => ({
      title: 'STIR final round',
      what: 'The last function is checked directly with the last iteration’s queries.',
      how: 'Error = (1−δ)^t for the last iteration’s t queries, divided by 2ᵍ for its query grinding.',
      sources: ['code.stir.final', 'doc.stir.final'],
      papers: ['STIR'],
    }),
  },

  // ---- WHIR ----
  {
    family: ['WHIR'],
    match: /^fold\(i=(\d+),s=(\d+)\)$/,
    explain: (m) => ({
      title: `WHIR folding, iteration ${m[1]}, step ${m[2]}`,
      what: `Step ${m[2]} of iteration ${m[1]}’s sumcheck: one variable is folded with a random challenge.`,
      how: `Error = d · ℓ / |F| + the regime’s proximity-gap error for two functions, with d the constraint degree and ℓ the list size, divided by 2ᵍ for this step’s folding grinding.`,
      sources: ['code.whir.fold', 'doc.whir.fold'],
      papers: ['WHIR', 'BCHKS25'],
    }),
  },
  {
    family: ['WHIR'],
    match: /^OOD\(i=(\d+)\)$/,
    explain: (m) => ({
      title: `WHIR OOD samples, iteration ${m[1]}`,
      what: `The prover answers w evaluations at random out-of-domain points in iteration ${m[1]}, committing to one nearby codeword.`,
      how: 'Error = ℓ² · (2^m / (2|F|))^w, with ℓ the list size, 2^m the degree and w the OOD samples, divided by 2ᵍ for OOD grinding.',
      sources: ['code.whir.ood', 'doc.whir.ood'],
      papers: ['WHIR'],
    }),
  },
  {
    family: ['WHIR'],
    match: /^Shift\(i=(\d+)\)$/,
    explain: (m) => ({
      title: `WHIR shift, iteration ${m[1]}`,
      what: `The previous iteration’s queries, as they enter iteration ${m[1]}.`,
      how: 'Error = (1−δ)^t + ℓ · (t+1) / |F|, with t the previous iteration’s queries and ℓ the list size, divided by 2ᵍ for that iteration’s query grinding.',
      sources: ['code.whir.shift', 'doc.whir.shift'],
      papers: ['WHIR', 'BCHKS25'],
    }),
  },
  {
    family: ['WHIR'],
    match: /^fin$/,
    explain: () => ({
      title: 'WHIR final round',
      what: 'The last iteration’s queries check the final function.',
      how: 'Error = (1−δ)^t for the last iteration’s t queries, divided by 2ᵍ for its query grinding.',
      sources: ['code.whir.query', 'doc.whir.final'],
      papers: ['WHIR'],
    }),
  },

  // ---- Jagged ----
  {
    family: ['JAGGED'],
    match: /^reduce to dense PCS$/,
    explain: () => ({
      title: 'Reduction to the dense PCS',
      what: 'Claims about the jagged (padded) trace are reduced to one dense polynomial through a random combination and two sumchecks.',
      how: 'Error = (⌈log₂ width⌉ + 2·L + 2·(2·L + 2)) / |F|, with L the log of the dense length times the batch. It doesn’t depend on the regime.',
      sources: ['code.jagged.reduction', 'doc.jagged'],
      papers: ['Jagged'],
    }),
  },
  {
    family: ['JAGGED'],
    match: /^zerocheck$/,
    explain: () => ({
      title: 'Zerocheck',
      what: 'A multilinear sumcheck that all AIR constraints vanish on the trace.',
      how: 'Error = (constraints + (d + 2) · log₂ height) / |F|, with d the maximum constraint degree.',
      sources: ['code.jagged.zerocheck', 'doc.jagged'],
      papers: ['Jagged'],
    }),
  },

  // ---- SWIRL (OpenVM 2) ----
  ...(
    [
      [
        'whir',
        'WHIR (weakest round)',
        'The weakest of SWIRL’s WHIR rounds: folding, shift and OOD.',
        'code.swirl.whir',
      ],
      ['whir_mu_batching', 'WHIR μ batching', 'Batching the stacked columns into one before WHIR.', 'code.swirl.whir'],
      [
        'whir_fold_rbr',
        'WHIR folding rounds',
        'The weakest folding round: its sumcheck and proximity-gap errors together.',
        'code.swirl.whir',
      ],
      [
        'whir_proximity_gaps',
        'WHIR proximity gaps',
        'The proximity-gap error of the weakest folding round, under the chosen regime.',
        'code.swirl.proxgaps',
      ],
      [
        'whir_sumcheck',
        'WHIR sumcheck',
        'The sumcheck error of the weakest folding round (degree 3, the list size and folding grinding).',
        'code.swirl.sumcheck',
      ],
      [
        'whir_shift_rbr',
        'WHIR shift rounds',
        'The weakest shift round: queries and γ batching together.',
        'code.swirl.whir',
      ],
      [
        'whir_query',
        'WHIR queries',
        'The weakest round’s queries, with the query grinding SWIRL fixes at 20 bits.',
        'code.swirl.query',
      ],
      [
        'whir_gamma_batching',
        'WHIR γ batching',
        'Combining a round’s query answers and OOD sample with a random γ.',
        'code.swirl.gamma',
      ],
      ['whir_ood_rbr', 'WHIR OOD rounds', 'The weakest out-of-domain sample round.', 'code.swirl.ood'],
      [
        'logup',
        'LogUp (bus interactions)',
        'The LogUp argument behind the AIRs’ bus interactions, set by the zkVM-wide [swirl] table.',
        'code.swirl',
      ],
      [
        'gkr_sumcheck',
        'GKR sumcheck',
        'The sumchecks of the LogUp GKR circuit (degree 3 per round).',
        'code.swirl.gkrSumcheck',
      ],
      ['gkr_batching', 'GKR batching', 'The μ and λ challenges of each GKR layer.', 'code.swirl.gkrBatching'],
      [
        'zerocheck_sumcheck',
        'Zerocheck sumcheck',
        'Checking all AIR constraints vanish: a univariate skip round, then multilinear rounds.',
        'code.swirl.zerocheck',
      ],
      [
        'constraint_batching',
        'Constraint batching',
        'Batching all AIRs’ constraints and boundary checks into one sumcheck.',
        'code.swirl.constraints',
      ],
      [
        'stacked_reduction',
        'Stacked reduction',
        'Reducing the trace evaluations to evaluations of the stacked polynomial WHIR commits to.',
        'code.swirl.stacked',
      ],
    ] as const
  ).map(([label, title, what, code]): Rule => ({
    family: ['SWIRL'],
    match: new RegExp(`^${label}$`),
    explain: () => ({
      title,
      what,
      how: 'soundcalc computes it in bits directly (field bits minus the error terms), following OpenVM’s own soundness calculator.',
      sources: [code, label.startsWith('whir') ? 'doc.swirl.whir' : 'doc.swirl'],
      papers: label.startsWith('whir') ? ['SWIRL', 'WHIR'] : ['SWIRL'],
    }),
  })),

  // ---- The total ----
  {
    family: ANY,
    match: /^total$/,
    explain: () => ({
      title: 'Total',
      what: 'The circuit’s security: the minimum over all its rounds and lookups (round-by-round soundness).',
      how: 'To raise it, raise the limiting round, the one marked ◀.',
      sources: ['readme.rbr'],
      papers: ['RBR'],
    }),
  },
]

/** A lookup's row in the table is named after the lookup. */
function lookupExplanation(name: string): RoundExplanation {
  return {
    title: `Lookup “${name}”`,
    what: `A LogUp argument that the rows of one table appear in another (the lookup named “${name}” in the TOML).`,
    how: 'Error = M · (L + T) · R / |F| for M lookups of L rows into a T-row table, with R the columns S (or log₂ S with a multilinear fingerprint); multivariate lookups add a GKR term and the reduction error. Lookup grinding divides it by 2ᵍ.',
    sources: ['code.logup', 'doc.lookup'],
    papers: ['LogUp', 'LogUpGKR'],
  }
}

export function explainRound(family: string, label: string, lookupNames: string[]): RoundExplanation | null {
  if (lookupNames.includes(label)) return lookupExplanation(label)
  for (const rule of RULES) {
    if (!rule.family.includes(family)) continue
    const m = label.match(rule.match)
    if (m) return rule.explain(m, family)
  }
  return null
}
