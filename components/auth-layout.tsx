import type { ReactNode } from 'react'
import Link from 'next/link'
import Logo from '@/components/logo'

type AuthLayoutProps = {
  heading: ReactNode
  description: ReactNode
  children: ReactNode
}

export function AuthLayout({ heading, description, children }: AuthLayoutProps) {
  return (
    <main className="grid min-h-screen w-full bg-page font-mono text-copy lg:grid-cols-2">
      <section className="relative isolate flex flex-col overflow-hidden bg-neutral-950 px-6 py-4 sm:px-10 sm:py-5 lg:min-h-screen lg:px-14 lg:py-12">
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 bg-cover"
          style={{ backgroundImage: "url('/beautiful-landscape.webp')", backgroundPosition: '35% center' }}
        />
        <div aria-hidden="true" className="absolute inset-0 z-[1] bg-neutral-950/35" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] opacity-[0.16] mix-blend-overlay"
          style={{
            backgroundImage: 'radial-gradient(var(--artwork-dither-ink) 0.55px, transparent 0.75px)',
            backgroundSize: '3px 3px',
          }}
        />
        <Link href="/" aria-label="Ace home" className="relative z-10 w-fit rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--brand-logo)]">
          <Logo style={{ color: 'white' }} />
        </Link>
        <div className="relative z-10 hidden max-w-xl py-12 text-white lg:my-auto lg:block lg:py-20">
          <h1 className="max-w-lg font-display text-4xl font-medium leading-[1.08] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
            {heading}
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-white/80 sm:text-lg">
            {description}
          </p>
        </div>
        <p className="relative z-10 hidden text-sm text-white/75 lg:block">
          Practice with purpose. Show up with confidence.
        </p>
      </section>

      <section className="flex items-center justify-center border-t border-neutral-400 px-5 py-8 sm:px-10 sm:py-10 lg:min-h-screen lg:border-l lg:border-t-0 lg:px-14 lg:py-14">
        {children}
      </section>
    </main>
  )
}
