// ✓ / ! / ✗ against a target. The icon carries the meaning visually, the
// color reinforces it, and hidden text says it to screen readers.

import { CircleAlert, CircleCheck, CircleX } from 'lucide-react'
import { NEAR_BITS, TARGET_BITS, type TargetStatus, targetStatus } from './security'

const icons = {
  meets: { Icon: CircleCheck, className: 'text-status-meets' },
  near: { Icon: CircleAlert, className: 'text-status-near' },
  misses: { Icon: CircleX, className: 'text-status-misses' },
}

/** A mark for any status; `text` is what it means, for screen readers. */
export function Mark({ status, text }: { status: TargetStatus; text: string }) {
  const { Icon, className } = icons[status]
  return (
    <>
      <Icon aria-hidden className={`size-3.5 shrink-0 ${className}`} />
      {/* sr-only: invisible on screen, read aloud by screen readers. */}
      <span className="sr-only">{text}</span>
    </>
  )
}

const workbenchText = {
  meets: `meets the ${TARGET_BITS}-bit target`,
  near: `within ${NEAR_BITS} bits of the ${TARGET_BITS}-bit target`,
  misses: `misses the ${TARGET_BITS}-bit target`,
}

/** The workbench's mark: security bits against the 128-bit target. */
export function StatusMark({ bits }: { bits: number }) {
  const status = targetStatus(bits)
  return <Mark status={status} text={workbenchText[status]} />
}
