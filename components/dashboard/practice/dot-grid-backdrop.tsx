'use client'

import { motion } from 'motion/react'

type DotGridBackdropProps = {
  active: boolean
}

/**
 * Subtle `--artwork-grid-dot` matrix that gently jitters when its parent surface is hovered.
 */
export function DotGridBackdrop({ active }: DotGridBackdropProps) {
  return (
    <motion.div
      aria-hidden="true"
      initial={false}
      animate={
        active
          ? {
              opacity: 0.85,
              x: [0, 1.5, -1.5, 1, -1, 0],
              y: [0, -1.5, 1, -1, 1.5, 0],
            }
          : {
              opacity: 0.45,
              x: 0,
              y: 0,
            }
      }
      transition={
        active
          ? {
              opacity: { duration: 0.2, ease: 'easeOut' },
              x: { duration: 0.9, repeat: Infinity, ease: 'linear' },
              y: { duration: 1.05, repeat: Infinity, ease: 'linear' },
            }
          : { duration: 0.2, ease: 'easeOut' }
      }
      className="pointer-events-none absolute -inset-2 [background-image:radial-gradient(var(--artwork-grid-dot)_1px,transparent_1px)] [background-size:18px_18px] motion-reduce:hidden"
    />
  )
}
