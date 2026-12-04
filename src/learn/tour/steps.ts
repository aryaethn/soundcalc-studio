// The guided tour's steps (decision 30e): each points at an element marked
// data-tour="…" on a page, with a short text. `prepare` runs before the
// step shows (load the example zkVM, open an explanation).

import { useExplained } from '@/learn/explained'
import { useStudio } from '@/state/studio'
import { waitFor } from './wait'

export type TourStep = {
  route: '/' | '/workbench'
  /** The data-tour value of the element the step points at. */
  anchor: string
  title: string
  body: string
  prepare?: () => void | Promise<void>
}

/** The tour's example: DummyWHIR, an example zkVM that ships with soundcalc. */
const EXAMPLE = 'dummy_whir'

export const STEPS: TourStep[] = [
  {
    route: '/',
    anchor: 'overview',
    title: 'Welcome to soundcalc Studio',
    body: 'soundcalc is the Ethereum Foundation’s calculator for how secure zkVM proofs are. This chart shows every zkVM it models: bits of security against the size of the final proof, judged against the EF’s targets. The tour opens an example in the workbench; your own work is put aside and comes back when the tour ends.',
  },
  {
    route: '/workbench',
    anchor: 'zkvm-picker',
    title: 'Pick a zkVM',
    body: 'One of soundcalc’s presets, or your own soundcalc TOML (Import TOML…). The tour opened DummyWHIR, an example built on the WHIR commitment scheme.',
    prepare: () => {
      const { presetId, loadScenario } = useStudio.getState()
      if (presetId !== EXAMPLE) loadScenario({ presetId: EXAMPLE, overrides: {}, selectedCircuit: null })
    },
  },
  {
    route: '/workbench',
    anchor: 'verdict',
    title: 'The verdict',
    body: 'soundcalc’s answer: the bits of security of the weakest circuit, in the regime that gives the best result (UDR or JBR: two ways of analysing the same proof), and the final proof’s size. Underlined words open a definition.',
  },
  {
    route: '/workbench',
    anchor: 'circuits',
    title: 'Circuits',
    body: 'A zkVM proves in stages, and each stage is a circuit with its own security. The weakest one sets the zkVM’s. Select a circuit to see its rounds and parameters.',
  },
  {
    route: '/workbench',
    anchor: 'round-table',
    title: 'Round by round',
    body: 'Every round of the protocol where the verifier draws randomness has its own bits, and the circuit is as strong as its weakest round (marked ◀). Select any round to see why it has these bits.',
  },
  {
    route: '/workbench',
    anchor: 'why-panel',
    title: 'Why this number',
    body: 'What the round is, how soundcalc computes it, links to the exact code and paper, and what moves it: each parameter changed one step and recomputed by soundcalc.',
    prepare: async () => {
      // Open the explanation of the selected circuit's limiting round
      // (once the results are on the page).
      const row = await waitFor<HTMLButtonElement>('[data-tour="round-table"] tr[data-limiting] button')
      const circuit = useStudio.getState().selectedCircuit
      if (row && circuit) useExplained.getState().explain(circuit, row.textContent)
    },
  },
  {
    route: '/workbench',
    anchor: 'parameters',
    title: 'Your turn, after the tour',
    body: 'Change any value here and press Enter: every number updates. The real soundcalc runs in your browser; nothing is sent to a server. (During the tour the page is paused, so nothing can be changed by accident.)',
  },
  {
    route: '/workbench',
    anchor: 'toolbar',
    title: 'Keep and share',
    body: 'Save a scenario, compare it with others, sweep a parameter, export TOML, tables or soundcalc’s own report, or share a link that opens exactly what you see.',
  },
  {
    route: '/workbench',
    anchor: 'learn-link',
    title: 'Learn more',
    body: 'The Learn page has the glossary, the papers behind each bound, and this tour. When you finish, your workbench is back as it was.',
  },
]
