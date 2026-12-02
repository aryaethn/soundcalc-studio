import { Link } from '@tanstack/react-router'

export function NotFound() {
  return (
    <div className="p-8">
      <h1 className="text-lg font-semibold">Page not found</h1>
      <Link to="/" className="mt-2 inline-block text-sm underline underline-offset-4">
        Back to the workbench
      </Link>
    </div>
  )
}
