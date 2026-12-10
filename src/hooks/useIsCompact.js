import { useEffect, useState } from 'react'

// Phones and portrait tablets (< 1024px): too narrow for the docked
// "New Trade" side panel next to the trade cards, so Trade Analysis shows the
// form as a full-screen sheet instead.
const COMPACT_QUERY = '(max-width: 1023px)'

export function useIsCompact() {
  const [compact, setCompact] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(COMPACT_QUERY).matches
  )

  useEffect(() => {
    const mql = window.matchMedia(COMPACT_QUERY)
    const onChange = (e) => setCompact(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  return compact
}
