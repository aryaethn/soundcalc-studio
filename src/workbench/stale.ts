import type { DisplayedResult } from '@/engine/queries'

/**
 * Dim results that don't match the current inputs. While updating, the dim
 * waits 150 ms before showing: most recomputes finish sooner, and a flash on
 * every edit would be noise. A rejected edit dims right away.
 */
export function staleClass(state: DisplayedResult['state']) {
  if (state === 'updating') return 'opacity-50 transition-opacity delay-150'
  if (state === 'rejected') return 'opacity-50'
  return 'transition-opacity'
}
