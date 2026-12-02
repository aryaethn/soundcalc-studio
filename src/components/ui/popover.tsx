// Studio change (code splitting): split in two. This file has only the
// light parts (Root, Trigger) that toolbars render immediately; the heavy
// popup parts (positioning, focus handling) are in popover-content.tsx so
// they can load on demand. A bundle is split per file, not per function.
import { Popover as PopoverPrimitive } from '@base-ui/react/popover'

function Popover({ ...props }: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

export { Popover, PopoverTrigger }
