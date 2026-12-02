import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // soundcalc is deterministic: the same inputs always give the same
      // numbers, so a cached result never goes out of date.
      staleTime: Infinity,
      // A failure (say, an incomplete preset) fails the same way every time.
      retry: false,
    },
  },
})
