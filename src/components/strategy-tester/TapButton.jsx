import { forwardRef } from 'react'
import { motion } from 'framer-motion'
import { LITE } from '../../lib/perfMode'

// Grid-cell button. Desktop: the same `motion.button` as before (spring tap /
// hover). Phone / tablet (LITE): a plain <button> with a CSS :active press
// (`.st-tap`, see index.css mobile block) — a month grid has 400-600 of these,
// and each framer-motion button costs a VisualElement + gesture listeners on
// mount, which made opening the table and switching months stutter on phones.
const MOTION_PROPS = ['initial', 'animate', 'exit', 'whileHover', 'whileTap', 'whileFocus', 'transition', 'layout', 'layoutId', 'variants', 'custom']

const TapButton = forwardRef(function TapButton(props, ref) {
  if (!LITE) return <motion.button ref={ref} {...props} />
  const rest = { ...props }
  for (const k of MOTION_PROPS) delete rest[k]
  return <button ref={ref} {...rest} className={`st-tap ${rest.className || ''}`} />
})

export default TapButton
