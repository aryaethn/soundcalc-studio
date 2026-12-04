# soundcalc Studio

**Live:** https://aryaethn.github.io/soundcalc-studio/

A browser workbench for the Ethereum Foundation's [soundcalc](https://github.com/ethereum/soundcalc): pick a zkVM (or import your own soundcalc TOML), edit its proof-system parameters, and see its security and proof size update.

It runs the real, unmodified soundcalc Python code in your browser through [Pyodide](https://pyodide.org), so every number is soundcalc's own. There is no server: the site is static files, and nothing you edit leaves your machine.

> **Status:** v1 in progress. Every protocol family soundcalc models (FRI-STARK, STIR, WHIR, Jagged, SWIRL) has a full parameter form.

## What it shows

- **Overview**: every zkVM soundcalc models, in a sortable leaderboard (soundcalc's summary columns) and a chart of security against expected proof size, each judged against the EF's targets (100 bits and ≤ 600 KiB by May 2026; 128 bits and ≤ 300 KiB by the end of 2026). It's computed at build time, so it appears before the in-browser engine has started. Open any zkVM in the workbench from there.
- **Verdict** for each zkVM: soundcalc's security bits, regime and weakest circuit, plus the final proof's expected and worst-case size.
- **Circuits** in pipeline order, with each one's credited bits and status against the 128-bit target.
- **Per-round table** for the selected circuit: every round's bits under UDR and JBR side by side, limiting rounds marked, slack against the target as numbers or a dot strip.
- **Saved scenarios** in your browser: save the workbench as a named scenario, keep editing (unsaved changes are marked), open, rename, duplicate and delete them, and back them up to a file.
- **Compare** two to four scenarios side by side (saved ones, the workbench draft, or unedited zkVMs): security, sizes, changed parameters and per-circuit bits as deltas against a reference column, plus "what changed the result": each edit applied alone, so you can see which one moved the total.
- **Sweeps**: vary one or two parameters of a circuit over a range and see security and proof size as lines or a heatmap with the target contour, with the Pareto frontier and the smallest proof that reaches 128 (or 100) bits. Any point can be sent back to the workbench. Only the swept circuit is recomputed at each point; soundcalc's own verdict code combines it with the others, and the parity test checks sweep points against full native runs.
- **Parameter forms for every family**, built from what soundcalc's loader actually reads (a contract test parses soundcalc's source and fails if a key is added or dropped): per-round tables for STIR/WHIR (rounds added or removed as a whole), lookups, zkVM-wide settings such as the field and SWIRL's `[swirl]` table, inherited values, and the keys a file contains but soundcalc ignores, shown read-only.
- **TOML import**: paste, choose or drop your own soundcalc TOML file. It's checked before soundcalc sees it, and every problem is listed with its line: syntax, unknown protocol families, missing required keys, wrong types (`18.0` where soundcalc needs a whole number), plus keys soundcalc ignores. If soundcalc itself rejects the file, each circuit is tried alone to point at the one that fails. An imported file then works like a preset: edit it, save scenarios on it, compare, sweep, share (the link carries the file, compressed, after the `#`) and back it up. It stays in your browser.
- **TOML export**: download or copy any scenario as soundcalc TOML. Only the edited values are rewritten, so comments, formatting and floats like `0.0` stay as they were, and the file is exactly the text soundcalc computed the numbers from.
- **Table and chart exports**: the per-round table (one circuit or all), the comparison, the leaderboard and a sweep's points as Markdown, LaTeX (booktabs) or CSV, built from the results rather than the screen (Markdown and LaTeX round like soundcalc's reports; CSV keeps full precision). The overview and sweep charts as SVG or PNG, light or dark, with their title, legend and the soundcalc commit, and the font embedded so the file looks the same anywhere.
- **soundcalc's own report**: download the markdown report soundcalc's `main.py` writes, for any scenario, made by soundcalc's own function (the parity test checks it against native output).
- **Learn mode**: a guided tour on the first visit (it borrows the workbench for an example zkVM and gives it back), glossary terms that open a definition, and a "why this number" panel for any round: what it is, how soundcalc computes it, links to the exact lines of soundcalc's code and math companion at the pinned commit, the paper, and what moves it (each parameter changed one step and recomputed by soundcalc). The Learn page has the glossary and the papers. Every explanation's facts and links come from soundcalc's own code, README and math companion; the build fails if a link no longer resolves, and the parity test fails if a round has no explanation.
- **Works offline, installable**: after one visit, a service worker keeps the whole Studio in the browser (the pages, the Python engine and soundcalc, about 15 MB), so everything works without a network. A new deploy is announced in the footer and taken only on "Reload", since it can pin a different soundcalc. Browsers offer to install it as an app.

## How the numbers stay correct

- The build pins one soundcalc commit ([`soundcalc.pin.json`](soundcalc.pin.json)) and ships that code unchanged.
- The app talks to soundcalc only through its TOML format and public loader; edits are written into the preset's (or imported file's) TOML text in place. The verdict and the overview reuse soundcalc's own report code, so they match its reports.
- CI compares every preset, a team-style TOML file and a set of edits against native CPython soundcalc, round by round, plus the overview's build-time snapshot. It also checks that edits are written in place (comments kept) and that the import checks agree with soundcalc on which files load ([`tests/parity`](tests/parity)), and runs browser tests that check what the page displays against the same native results ([`tests/e2e`](tests/e2e)). The site deploys only when both pass, and the deployed files are the ones that were tested.

## Develop

Needs Node 22.18+ and pnpm. The parity and browser tests also need Python 3.11+ with `tomli-w`.

```sh
pnpm install
pnpm dev            # downloads the pinned soundcalc, builds the overview snapshot, starts the dev server
pnpm build          # type-check and build the static site into dist/
pnpm test:parity    # every number vs native soundcalc
pnpm test:e2e       # the built app in a browser vs native soundcalc
pnpm lint && pnpm format:check
```

Built with React, TypeScript, Vite, Tailwind CSS, shadcn/ui (Base UI), Zustand, TanStack Query, TanStack Router and visx.
