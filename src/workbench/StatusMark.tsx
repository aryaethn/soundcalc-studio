// ✓ / ! / ✗ against the target. The icon carries the meaning visually, the
// color reinforces it, and hidden text says it to screen readers.

import { CircleAlert, CircleCheck, CircleX } from 'lucide-react'
import { TARGET_BITS, targetStatus } from './security'

const marks = {
  meets: { Icon: CircleCheck, className: 'text-status-meets', text: `meets the ${TARGET_BITS}-bit target` },
  near: { Icon: CircleAlert, className: 'text-status-near', text: `within 4 bits of the ${TARGET_BITS}-bit target` },
  misses: { Icon: CircleX, className: 'text-status-misses', text: `misses the ${TARGET_BITS}-bit target` },
}

export function StatusMark({ bits }: { bits: number }) {
  const { Icon, className, text } = marks[targetStatus(bits)]
  return (
    <>
      <Icon aria-hidden className={`size-3.5 shrink-0 ${className}`} />
      {/* sr-only: invisible on screen, read aloud by screen readers. */}
      <span className="sr-only">{text}</span>
    </>
  )
}
