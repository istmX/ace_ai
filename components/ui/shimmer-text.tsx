'use client'

import { motion } from 'motion/react'
import { cn } from '@/lib/utils'

type ShimmerTextProps = {
  children: string
  className?: string
}

export function ShimmerText({ children, className }: ShimmerTextProps) {
  return (
    <motion.span
      initial={{ backgroundPosition: '200% 0' }}
      animate={{ backgroundPosition: '-200% 0' }}
      transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}
      className={cn(
        'inline-block bg-[linear-gradient(110deg,#737373_35%,#171717_50%,#737373_65%)] bg-[length:200%_100%] bg-clip-text text-transparent',
        className,
      )}
    >
      {children}
    </motion.span>
  )
}
