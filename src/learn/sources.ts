// Places in soundcalc that learn mode points to (decision 30b): the code
// that computes a number, the math companion section that derives it, the
// README passage that explains it. Each is named by a file and a piece of
// text on the line; scripts/prepare-engine.ts finds the line at the pinned
// commit and writes src/generated/source-lines.json, so links never drift.
// If soundcalc renames something, the build fails and names the reference.
//
// No imports: the build script loads this file under Node.

export type SourceRef = {
  /** Path in the soundcalc repository. */
  file: string
  /** Text on the line to link to (its first occurrence). */
  find: string
  /** How the link reads. */
  label: string
}

const code = (file: string, find: string): SourceRef => ({
  file: `soundcalc/${file}`,
  find,
  label: `${file.split('/').at(-1)} · ${find.replace(/^(def|class) /, '').replace(/ =$/, '')}`,
})
const companion = (file: string, find: string, title: string): SourceRef => ({
  file: `math_companion/${file}`,
  find,
  label: `Math companion: ${title}`,
})

export const SOURCES = {
  // ---- Code ----
  'code.bits': code('common/utils.py', 'def get_bits_of_security_from_error'),
  'code.grinding': code('common/utils.py', 'def apply_grinding'),
  'code.verdict': code('report_md.py', 'def _best_security_across_circuits'),
  'code.udr': code('proxgaps/unique_decoding.py', 'class UniqueDecodingRegime'),
  'code.jbr': code('proxgaps/johnson_bound.py', 'class JohnsonBoundRegime'),
  'code.batching': code('pcs/pcs.py', 'def _get_batching_error'),
  'code.fri.commit': code('pcs/fri.py', 'def _get_commit_phase_error'),
  'code.fri.query': code('pcs/fri.py', 'def _get_query_phase_error'),
  'code.fri.size': code('pcs/fri.py', 'def get_FRI_proof_size_bits'),
  'code.deepali': code('circuits/deep_ali.py', 'def _get_DEEP_ALI_errors'),
  'code.stir.levels': code('pcs/stir.py', 'def get_pcs_security_levels'),
  'code.stir.fold': code('pcs/stir.py', 'def _epsilon_fold'),
  'code.stir.ood': code('pcs/stir.py', 'def _epsilon_out'),
  'code.stir.shift': code('pcs/stir.py', 'def _epsilon_shift'),
  'code.stir.final': code('pcs/stir.py', 'def _epsilon_final'),
  'code.whir.levels': code('pcs/whir.py', 'def get_pcs_security_levels'),
  'code.whir.fold': code('pcs/whir.py', 'def _epsilon_fold'),
  'code.whir.ood': code('pcs/whir.py', 'def _epsilon_out'),
  'code.whir.shift': code('pcs/whir.py', 'def _epsilon_shift'),
  'code.whir.query': code('pcs/whir.py', 'def _epsilon_query'),
  'code.jagged.reduction': code('circuits/jagged.py', 'def _get_reduction_error'),
  'code.jagged.zerocheck': code('circuits/jagged.py', 'zerocheck_error ='),
  'code.logup': code('lookups/logup.py', 'def _calculate_soundness_error'),
  'code.swirl': code('circuits/swirl/calculator.py', 'def calculate_swirl_soundness'),
  'code.swirl.whir': code('circuits/swirl/calculator.py', 'def _calculate_whir_soundness'),
  'code.swirl.proxgaps': code('circuits/swirl/calculator.py', 'def _whir_proximity_gap_security'),
  'code.swirl.query': code('circuits/swirl/calculator.py', 'def _whir_query_security_biased'),
  'code.swirl.sumcheck': code('circuits/swirl/calculator.py', 'def _whir_sumcheck_security'),
  'code.swirl.ood': code('circuits/swirl/calculator.py', 'def _whir_ood_security'),
  'code.swirl.gamma': code('circuits/swirl/calculator.py', 'def _whir_gamma_batching_security'),
  'code.swirl.gkrBatching': code('circuits/swirl/calculator.py', 'def calculate_gkr_batching_soundness'),
  'code.swirl.gkrSumcheck': code('circuits/swirl/calculator.py', 'def calculate_gkr_sumcheck_soundness'),
  'code.swirl.constraints': code('circuits/swirl/calculator.py', 'def calculate_constraint_batching_soundness'),
  'code.swirl.stacked': code('circuits/swirl/calculator.py', 'def calculate_stacked_reduction_soundness'),
  'code.swirl.zerocheck': code('circuits/swirl/calculator.py', 'def calculate_zerocheck_sumcheck_soundness'),

  // ---- Math companion (soundcalc's own derivations) ----
  'doc.regimes': companion('prelim.tex', '\\subsection{Regime-specific bounds}', 'regime-specific bounds'),
  'doc.fri': companion('fri.tex', '\\subsection{Security level for a FRI-based VM}', 'security of a FRI-based VM'),
  'doc.fri.batching': companion('fri.tex', '\\subsection{Batching Error', 'FRI batching error'),
  'doc.fri.commit': companion('fri.tex', '\\subsection{Commit phase errors}', 'FRI commit-phase errors'),
  'doc.fri.query': companion('fri.tex', '\\subsection{Query error}', 'FRI query error'),
  'doc.stir.batching': companion('stir.tex', '\\subsection{Batching Error}', 'STIR batching error'),
  'doc.stir.fold': companion('stir.tex', '\\subsection{Initial Folding Error}', 'STIR initial folding error'),
  'doc.stir.ood': companion('stir.tex', '\\subsection{OOD Error}', 'STIR OOD error'),
  'doc.stir.shift': companion('stir.tex', '\\subsection{Shift Error}', 'STIR shift error'),
  'doc.stir.final': companion('stir.tex', '\\subsection{Final Round Error}', 'STIR final round error'),
  'doc.whir.regimes': companion(
    'whir.tex',
    '\\subsection{Bits of Security in UDR and JBR}',
    'WHIR bits in UDR and JBR',
  ),
  'doc.whir.batching': companion('whir.tex', '\\subsection{Batching Error', 'WHIR batching error'),
  'doc.whir.fold': companion('whir.tex', '\\subsection{Folding Error}', 'WHIR folding error'),
  'doc.whir.ood': companion('whir.tex', '\\subsection{OOD error', 'WHIR OOD error'),
  'doc.whir.shift': companion('whir.tex', '\\subsection{Shift Error}', 'WHIR shift error'),
  'doc.whir.final': companion('whir.tex', '\\subsection{Final Round Error}', 'WHIR final round error'),
  'doc.jagged': companion(
    'hypercube.tex',
    '\\subsection{Security level for a Jagged PCS-based VM}',
    'security of a Jagged-PCS VM',
  ),
  'doc.lookup': companion('lookup.tex', '\\section{Lookup soundness calculation}', 'lookup soundness'),
  'doc.swirl': companion('swirl.tex', '\\subsection{SWIRL component bounds}', 'SWIRL component bounds'),
  'doc.swirl.whir': companion('swirl.tex', '\\subsection{SWIRL WHIR bounds}', 'SWIRL WHIR bounds'),

  // ---- README ----
  'readme.regimes': {
    file: 'README.md',
    find: '### Background on Security Regimes',
    label: 'README: security regimes',
  },
  'readme.sizes': {
    file: 'README.md',
    find: '### Background on Proof Size Estimates',
    label: 'README: proof size estimates',
  },
  'readme.rbr': {
    file: 'README.md',
    find: '### Non-Interactive vs. Interactive Security',
    label: 'README: round-by-round soundness',
  },
  'readme.papers': { file: 'README.md', find: 'Based on papers', label: 'README: the papers soundcalc is based on' },
} satisfies Record<string, SourceRef>

export type SourceKey = keyof typeof SOURCES
