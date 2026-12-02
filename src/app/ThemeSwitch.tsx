import { Moon } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { setTheme, useTheme } from './theme'

export function ThemeSwitch() {
  const theme = useTheme()
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Moon aria-hidden className="size-4" />
      {/* role="switch" with an on/off state: screen readers announce
          "Dark theme, switch, on". */}
      <Switch
        aria-label="Dark theme"
        checked={theme === 'dark'}
        onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
      />
    </div>
  )
}
