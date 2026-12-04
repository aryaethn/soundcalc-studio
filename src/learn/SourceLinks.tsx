// Where an explanation comes from: soundcalc's code, its math companion,
// its README (at the pinned commit), and the papers. Shared by the glossary
// popups, the "why this number" panel and the Learn page.

import { ExternalLink } from 'lucide-react'
import { sourceLink } from './links'
import { PAPERS, type Paper, type PaperId } from './papers'
import type { SourceKey } from './sources'

const linkClass = 'inline-flex items-center gap-1 underline-offset-2 hover:underline'

export function SourceLinks({ sources = [], papers = [] }: { sources?: SourceKey[]; papers?: PaperId[] }) {
  if (sources.length === 0 && papers.length === 0) return null
  return (
    <ul className="flex flex-col gap-0.5 text-xs">
      {sources.map((key) => {
        const { href, label } = sourceLink(key)
        return (
          <li key={key}>
            <a href={href} target="_blank" rel="noreferrer" className={`${linkClass} font-mono`}>
              {label}
              <ExternalLink aria-hidden className="size-3" />
              <span className="sr-only"> (opens soundcalc on GitHub)</span>
            </a>
          </li>
        )
      })}
      {papers.map((id) => (
        <li key={id}>
          <PaperLink paper={PAPERS[id]} />
        </li>
      ))}
    </ul>
  )
}

export function PaperLink({ paper }: { paper: Paper }) {
  return (
    <a href={paper.url} target="_blank" rel="noreferrer" className={linkClass}>
      <span className="font-medium">{paper.cite}</span>
      {paper.title && <span className="text-muted-foreground">: {paper.title}</span>}
      <ExternalLink aria-hidden className="size-3 shrink-0" />
      <span className="sr-only"> (opens the paper)</span>
    </a>
  )
}
