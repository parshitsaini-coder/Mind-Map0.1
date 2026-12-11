import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// Renders children on the Trade Analysis root (the element that carries the
// theme variables) instead of where they sit in the tree. A transformed
// parent (an animated card or panel) turns `position: fixed` into
// "fixed inside that parent", which is what squeezed full-screen layers into
// a small box — mounting on the root keeps them truly full-screen while the
// theme colours still apply.
export default function ThemePortal({ children }) {
  const markerRef = useRef(null)
  const [host, setHost] = useState(null)
  useLayoutEffect(() => {
    setHost(markerRef.current?.closest('[data-ta-theme]') || document.body)
  }, [])
  return (
    <>
      <span ref={markerRef} hidden />
      {host ? createPortal(children, host) : null}
    </>
  )
}
