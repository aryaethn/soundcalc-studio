# soundcalc Studio

**Live:** https://aryaethn.github.io/soundcalc-studio/

A browser workbench for the Ethereum Foundation's [soundcalc](https://github.com/ethereum/soundcalc): pick a zkVM, edit its proof-system parameters, and see its security and proof size update.

It runs the real, unmodified soundcalc Python code in your browser through [Pyodide](https://pyodide.org), so every number is soundcalc's own. There is no server: the site is static files, and nothing you edit leaves your machine.

> **Status:** early MVP. FRI-STARK circuits have a full parameter form; other protocol families show their raw parameters.

## What it shows

- **Verdict** for each zkVM: soundcalc's security bits, regime and weakest circuit, plus the final proof's expected and worst-case size.
- **Circuits** in pipeline order, with each one's credited bits and status against the 128-bit target.
- **Per-round table** for the selected circuit: every round's bits under UDR and JBR side by side, limiting rounds marked, slack against the target as numbers or a dot strip.
- **Parameter form**: edit any FRI-STARK parameter; results recompute through soundcalc's own TOML loader. Combinations soundcalc rejects show its error.

## How the numbers stay correct

- The build pins one soundcalc commit ([`soundcalc.pin.json`](soundcalc.pin.json)) and ships that code unchanged.
- The app talks to soundcalc only through its TOML format and public loader; edits are applied to the preset's TOML.
- CI compares every preset and a set of edits against native CPython soundcalc, round by round ([`tests/parity`](tests/parity)), and runs browser tests that check what the page displays against the same native results ([`tests/e2e`](tests/e2e)). The site deploys only when both pass, and the deployed files are the ones that were tested.

## Develop

Needs Node 22.18+ and pnpm. The parity and browser tests also need Python 3.11+ with `tomli-w`.

```sh
pnpm install
pnpm dev            # downloads the pinned soundcalc, then starts the dev server
pnpm build          # type-check and build the static site into dist/
pnpm test:parity    # every number vs native soundcalc
pnpm test:e2e       # the built app in a browser vs native soundcalc
pnpm lint && pnpm format:check
```

Built with React, TypeScript, Vite, Tailwind CSS, shadcn/ui (Base UI), Zustand, TanStack Query and TanStack Router.
