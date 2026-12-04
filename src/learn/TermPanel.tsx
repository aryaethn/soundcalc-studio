// A glossary popup's contents. Loaded on demand (see Term.tsx).

import { Link } from '@tanstack/react-router'
import { PopoverContent, PopoverDescription, PopoverTitle } from '@/components/ui/popover-content'
import { GLOSSARY, type Term, type TermId } from './glossary'
import { SourceLinks } from './SourceLinks'

export function TermPanel({ id }: { id: TermId }) {
  const term: Term = GLOSSARY[id]
  return (
    <PopoverContent className="w-80 text-left font-normal normal-case">
      <PopoverTitle>{term.term}</PopoverTitle>
      <PopoverDescription>{term.short}</PopoverDescription>
      <SourceLinks sources={term.sources?.slice(0, 2)} />
      <Link to="/learn" hash={`term-${id}`} className="text-xs underline underline-offset-2">
        More in the glossary
      </Link>
    </PopoverContent>
  )
}
