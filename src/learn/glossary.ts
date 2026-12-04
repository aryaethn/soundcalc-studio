// The glossary (decisions 30c, 30h): every term learn mode explains. Each has
// a one-line definition (the popup) and a longer one (the Learn page), and
// points to where soundcalc defines or computes it. Written from soundcalc's
// README, code and math companion; formulas are soundcalc's.

import type { PaperId } from './papers'
import type { SourceKey } from './sources'

export type Term = {
  term: string
  short: string
  long: string
  sources?: SourceKey[]
  papers?: PaperId[]
}

export const GLOSSARY = {
  bits: {
    term: 'Bits of security',
    short: 'k bits means a cheating prover succeeds with probability at most 2⁻ᵏ.',
    long: 'soundcalc turns each error probability ε into bits as the largest k with ε ≤ 2⁻ᵏ, rounded down. 128 bits means a cheating prover’s chance is at most 2⁻¹²⁸. The EF’s targets are 100 bits by May 2026 and 128 bits by the end of 2026.',
    sources: ['code.bits'],
  },
  rbr: {
    term: 'Round-by-round soundness',
    short: 'Every round of the protocol gets its own bits; the total is the weakest round.',
    long: 'soundcalc measures the interactive protocol under round-by-round soundness: each round where the verifier sends randomness has an error, and the circuit’s security is the minimum over its rounds (and lookups). soundcalc’s README explains why this minimum roughly matches the security of the non-interactive proof made with Fiat–Shamir, for classical adversaries.',
    sources: ['readme.rbr'],
    papers: ['RBR'],
  },
  regime: {
    term: 'Regime',
    short: 'How far from the code a cheating function is assumed to be: UDR or JBR.',
    long: 'The analysis picks a proximity parameter θ. It is not an input to the prover or verifier, only to the analysis, so both regimes describe the same zkVM. UDR allows θ up to (1−ρ)/2; JBR goes up to the Johnson bound, 1−√ρ, giving more bits per query but a longer list of nearby codewords. soundcalc credits a zkVM with the regime that gives it the best result; “mixed” means its circuits are credited with different ones.',
    sources: ['readme.regimes', 'doc.regimes', 'code.verdict'],
    papers: ['BCHKS25'],
  },
  udr: {
    term: 'UDR (unique decoding regime)',
    short: 'θ ≤ (1−ρ)/2: at most one codeword is close, so every bound is simple.',
    long: 'In the unique decoding regime the proximity parameter is θ = (1−ρ)/2, where ρ is the rate. At that distance a function is close to at most one codeword (list size 1). soundcalc uses BCHKS25 Corollary 1.4 for its batching bound.',
    sources: ['code.udr', 'readme.regimes'],
    papers: ['BCHKS25'],
  },
  jbr: {
    term: 'JBR (Johnson bound regime)',
    short: '(1−ρ)/2 < θ < 1−√ρ: more bits per query, at the cost of a list of candidates.',
    long: 'In the Johnson bound regime θ = 1−√ρ−η, for a gap η. Each query is worth more, but up to a list of codewords can be close, and errors that depend on the list size grow. soundcalc follows BCHKS25 Theorem 4.2, including the multiplicity m = max(⌈√ρ/(2η)⌉, 3).',
    sources: ['code.jbr', 'readme.regimes'],
    papers: ['BCHKS25'],
  },
  rate: {
    term: 'Rate (ρ) and blowup',
    short: 'ρ = 1/blowup: the trace is encoded on a domain blowup times larger.',
    long: 'Hash-based proofs encode each trace polynomial with a Reed–Solomon code of rate ρ, on a domain 1/ρ (the blowup) times the trace length. A lower rate (bigger blowup) makes every query catch more: in UDR each query fails a cheater with probability (1−ρ)/2. It costs a bigger domain to commit to, so proving time goes up.',
    sources: ['code.fri.query', 'readme.regimes'],
  },
  queries: {
    term: 'Queries',
    short: 'Random positions the verifier checks; each one shrinks the error.',
    long: 'In the query phase the verifier opens the committed functions at random positions. A function far from the code is caught by each query with probability at least θ, so t queries leave an error of (1−θ)ᵗ (before grinding). More queries mean more security and a bigger proof: each one adds Merkle paths.',
    sources: ['code.fri.query', 'doc.fri.query'],
  },
  grinding: {
    term: 'Grinding',
    short: 'Proof-of-work by the prover: g bits of grinding divide an error by 2ᵍ.',
    long: 'Before a round’s challenge is drawn, the prover must find a nonce whose hash has g leading zero bits. A cheating prover has to redo that work for every retry, so the round’s error is divided by 2ᵍ: g more bits of security, paid for in proving time, not proof size.',
    sources: ['code.grinding'],
  },
  batching: {
    term: 'Batching',
    short: 'Combining many functions into one with random coefficients before one low-degree test.',
    long: 'The prover combines all committed functions into one random combination, so a single test covers them all. The error is the chance that the combination looks close to the code while some function isn’t. It depends on how coefficients are drawn: powers of one challenge (grows with the batch size, BCIKS20 Theorem 6.2), independent coefficients (BCIKS20 Theorem 1.6), or multilinear weights (BCHKS25 Section 4.1).',
    sources: ['code.batching', 'doc.fri.batching'],
    papers: ['BCIKS20', 'BCHKS25'],
  },
  folding: {
    term: 'Folding',
    short: 'Halving (or more) a function’s degree with a random challenge, round after round.',
    long: 'FRI, STIR and WHIR repeatedly fold the function being tested: with a random challenge, k values are combined into one, shrinking the degree by k (the folding factor). Each folding round has an error: the chance that folding a far function lands close to the smaller code.',
    sources: ['code.fri.commit', 'doc.fri.commit'],
    papers: ['FRI', 'STIR', 'WHIR'],
  },
  ood: {
    term: 'OOD samples',
    short: 'Evaluations at random points outside the domain, which pin down one codeword.',
    long: 'In STIR and WHIR the prover answers evaluations at random out-of-domain points. In the Johnson bound regime several codewords can be close to a function; these answers commit the prover to one of them. More OOD samples make that error smaller.',
    sources: ['code.whir.ood', 'doc.whir.ood'],
    papers: ['STIR', 'WHIR'],
  },
  deepali: {
    term: 'DEEP-ALI',
    short: 'The STARK step that turns AIR constraints into one low-degree test.',
    long: 'ALI combines the AIR’s constraints into one with random coefficients; DEEP checks the prover’s claimed values at a random out-of-domain point through quotients. soundcalc bounds both with Theorem 8 of Ha22: they depend on the field size, the trace length, the constraint count and degree, and the list size the regime allows.',
    sources: ['code.deepali'],
    papers: ['Ha22'],
  },
  fri: {
    term: 'FRI',
    short: 'A low-degree test: commit, fold round by round, then query.',
    long: 'FRI tests that a committed function is close to a low-degree polynomial: a commit phase of folding rounds (each with its own error), then a query phase. In soundcalc a FRI circuit’s rounds are batching, the commit rounds and the query phase, plus ALI, DEEP and any lookups.',
    sources: ['doc.fri'],
    papers: ['FRI'],
  },
  stir: {
    term: 'STIR',
    short: 'A low-degree test that lowers the rate as it folds, for fewer queries.',
    long: 'STIR folds like FRI but moves to a lower-rate code at each iteration, so later iterations need fewer queries. Its rounds in soundcalc: initial folding, then per iteration an OOD and a shift round, and a final round (STIR Lemma 5.4).',
    sources: ['code.stir.levels', 'doc.stir.fold'],
    papers: ['STIR'],
  },
  whir: {
    term: 'WHIR',
    short: 'A multilinear commitment tested with sumcheck folding; very fast to verify.',
    long: 'WHIR folds through a sumcheck, one variable per round, with OOD samples and shift queries between iterations. soundcalc follows its Theorem 5.2: folding rounds fold(i,s), then per iteration OOD and Shift rounds, and a final round.',
    sources: ['code.whir.levels', 'doc.whir.fold'],
    papers: ['WHIR'],
  },
  lookup: {
    term: 'Lookup (LogUp)',
    short: 'Proving every row of one table appears in another; it has its own error.',
    long: 'A LogUp lookup shows that the L rows of a small table appear in a table of T rows. soundcalc’s error is M·(L+T)·R/|F| for M lookups, with R = S columns (or log₂ S with a multilinear fingerprint); multivariate lookups add a GKR term and any reduction error. Grinding divides it by 2ᵍ.',
    sources: ['code.logup', 'doc.lookup'],
    papers: ['LogUp', 'LogUpGKR'],
  },
  field: {
    term: 'Field',
    short: 'The numbers the proof works over; larger extension fields shrink most errors.',
    long: 'Many errors in soundcalc are fractions over the field size |F| (the extension field the challenges come from). Goldilocks³ has about 192 bits, BabyBear⁴ about 124: the same protocol gets more bits from a bigger field.',
  },
  circuit: {
    term: 'Circuit',
    short: 'One proof in a zkVM’s pipeline; the zkVM is as secure as its weakest.',
    long: 'A zkVM usually proves in stages (execution, recursion, compression…). soundcalc models each stage as a circuit with its own rounds. The zkVM’s security is that of the weakest circuit, and the last circuit is the final proof, whose size is the one the targets judge.',
    sources: ['code.verdict'],
  },
  proofSize: {
    term: 'Expected and worst-case size',
    short: 'Proof size with Merkle paths shared as usual, or as little as possible.',
    long: 'soundcalc counts the Merkle paths and values a proof contains. Expected: paths of random queries overlap near the root and are sent once. Worst case: the largest possible multi-proof, queries sharing as few nodes as possible. Real proofs are usually close to the expected size; it is only an estimate (1 KiB = 1024 bytes).',
    sources: ['readme.sizes'],
  },
} satisfies Record<string, Term>

export type TermId = keyof typeof GLOSSARY
