import type { ReactNode } from 'react'
import { InlineIcon } from '@/components/ui/inline-icon'

type DashboardEmptyStateProps = {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}

export function DashboardEmptyState({
  icon,
  title,
  description,
  action,
}: DashboardEmptyStateProps) {
  return (
    <section className="flex flex-col items-center rounded-3xl border border-neutral-200 bg-white px-6 py-10 text-center sm:px-10 sm:py-12">
      <span aria-hidden="true">
        <InlineIcon color="var(--brand-primary)" className="mx-0 size-10 rounded-xl">
          {icon}
        </InlineIcon>
      </span>
      <h2 className="mt-5 font-display text-xl font-semibold text-neutral-900">{title}</h2>
      <p className="mt-2 max-w-xl font-mono text-sm leading-6 text-neutral-700">
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </section>
  )
}
