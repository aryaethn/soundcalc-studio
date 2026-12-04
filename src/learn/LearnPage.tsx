// /learn (decision 30h): the tour, the glossary and the papers. Every
// glossary entry has an anchor (#term-<id>) for the popups to link to.

import { useEffect } from 'react'
import { useLocation } from '@tanstack/react-router'
import { ExternalLink, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GLOSSARY, type Term, type TermId } from './glossary'
import { soundcalcCommit } from './links'
import { PAPERS } from './papers'
import { PaperLink, SourceLinks } from './SourceLinks'
import { startTour } from './tour/state'
import generated from '@/generated/source-lines.json'

export function LearnPage() {
  const hash = useLocation({ select: (l) => l.hash })

  // A link to a term (from a glossary popup) scrolls to it once the page is here.
  useEffect(() => {
    if (hash) document.getElementById(hash)?.scrollIntoView({ block: 'start' })
  }, [hash])

  const { repo } = generated.source
  const atCommit = (file: string) => `https://github.com/${repo}/blob/${soundcalcCommit}/${file}`

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-10 px-6 py-8">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Learn</h1>
          <p className="text-sm text-muted-foreground">
            How soundcalc measures a zkVM’s security, in plain words, with links to the exact code and papers behind
            every number.
          </p>
          <Button className="self-start" onClick={startTour}>
            <Play aria-hidden />
            Take the tour (2 minutes)
          </Button>
        </header>

        <section aria-labelledby="reading-title" className="flex flex-col gap-2 text-sm">
          <h2 id="reading-title" className="text-lg font-semibold">
            Reading the numbers
          </h2>
          <ol className="list-decimal space-y-1.5 pl-5 [&_a]:underline [&_a]:underline-offset-2 [&_a]:hover:text-muted-foreground">
            <li>
              A zkVM proves in stages; each stage is a <a href="#term-circuit">circuit</a>. The zkVM is as secure as its
              weakest circuit, and the last circuit is the final proof, whose size the targets judge.
            </li>
            <li>
              A circuit is as secure as its weakest round (<a href="#term-rbr">round-by-round soundness</a>). Each
              round’s error becomes <a href="#term-bits">bits</a>: k bits means a chance of at most 2⁻ᵏ for a cheating
              prover.
            </li>
            <li>
              Every round is computed in two <a href="#term-regime">regimes</a>, <a href="#term-udr">UDR</a> and{' '}
              <a href="#term-jbr">JBR</a>; soundcalc credits the zkVM with the one that gives it the best result.
            </li>
            <li>
              <a href="#term-queries">Queries</a>, <a href="#term-rate">blowup</a> and{' '}
              <a href="#term-grinding">grinding</a> buy bits; queries cost proof size, blowup and grinding cost proving
              time. In the workbench, select any round to see what moves it.
            </li>
          </ol>
        </section>

        <section aria-labelledby="glossary-title" className="flex flex-col gap-3">
          <h2 id="glossary-title" className="text-lg font-semibold">
            Glossary
          </h2>
          <dl className="flex flex-col gap-4">
            {(Object.entries(GLOSSARY) as [TermId, Term][]).map(([id, term]) => (
              <div key={id} id={`term-${id}`} className="scroll-mt-4 rounded-md target:bg-muted/50">
                <dt className="text-sm font-semibold">{term.term}</dt>
                <dd className="mt-1 flex flex-col gap-1.5 text-sm">
                  <p>{term.long}</p>
                  <SourceLinks sources={term.sources} papers={term.papers} />
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="papers-title" className="flex flex-col gap-3">
          <h2 id="papers-title" className="text-lg font-semibold">
            Papers
          </h2>
          <ul className="flex flex-col gap-3 text-sm">
            {Object.entries(PAPERS).map(([id, paper]) => (
              <li key={id} className="flex flex-col gap-0.5">
                <PaperLink paper={paper} />
                {'authors' in paper && <span className="text-xs text-muted-foreground">{paper.authors}</span>}
                <span>{paper.usedFor}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="sources-title" className="flex flex-col gap-2 text-sm">
          <h2 id="sources-title" className="text-lg font-semibold">
            Where these explanations come from
          </h2>
          <p className="text-muted-foreground">
            From soundcalc itself, at the commit this site runs ({soundcalcCommit.slice(0, 7)}): its code, its README,
            and its math companion, which derives every bound. Links point to the exact lines; the site’s build checks
            they still exist.
          </p>
          <ul className="flex flex-col gap-0.5 text-xs">
            {[
              ['math_companion/main.pdf', 'soundcalc’s math companion (PDF)'],
              ['README.md', 'soundcalc’s README'],
            ].map(([file, label]) => (
              <li key={file}>
                <a
                  href={atCommit(file)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline-offset-2 hover:underline"
                >
                  {label}
                  <ExternalLink aria-hidden className="size-3" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
