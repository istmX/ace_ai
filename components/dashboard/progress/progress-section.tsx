'use client'

import { IconArrowUpRight, IconChartBar, IconTargetArrow } from '@tabler/icons-react'
import { InlineIcon } from '@/components/ui/inline-icon'

const TOPIC_SCORES = [
  { topic: 'AI / RAG Architecture', previous: 68, current: 86 },
  { topic: 'Frontend & WebGL Systems', previous: 74, current: 88 },
  { topic: 'Backend & Database Design', previous: 65, current: 79 },
  { topic: 'Communication & Conciseness', previous: 71, current: 83 },
]

export function ProgressSection() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-neutral-600">Latest score</span>
            <InlineIcon color="var(--status-success)" className="mx-0 size-7 rounded-lg">
              <IconChartBar aria-hidden="true" className="size-4" />
            </InlineIcon>
          </div>
          <p className="mt-3 font-display text-3xl font-semibold tabular-nums text-neutral-900">
            84<span className="text-base font-normal text-neutral-500">/100</span>
          </p>
          <p className="mt-1 inline-flex items-center gap-1 font-mono text-xs font-medium text-emerald-700">
            <IconArrowUpRight aria-hidden="true" className="size-3.5" />
            +14 pts from last interview
          </p>
        </section>

        <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-neutral-600">JD alignment</span>
            <InlineIcon color="var(--brand-primary)" className="mx-0 size-7 rounded-lg">
              <IconTargetArrow aria-hidden="true" className="size-4" />
            </InlineIcon>
          </div>
          <p className="mt-3 font-display text-3xl font-semibold tabular-nums text-neutral-900">
            88%
          </p>
          <p className="mt-1 font-mono text-xs text-neutral-600">
            +6% better coverage vs prior session
          </p>
        </section>

        <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <span className="font-mono text-xs text-neutral-600">Sessions completed</span>
          <p className="mt-3 font-display text-3xl font-semibold tabular-nums text-neutral-900">
            2
          </p>
          <p className="mt-1 font-mono text-xs text-neutral-600">
            14 questions answered · 11 strong
          </p>
        </section>
      </div>

      <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-8">
        <h2 className="font-display text-lg font-semibold text-neutral-900">
          Topic improvement breakdown
        </h2>
        <p className="mt-1 font-mono text-xs text-neutral-600">
          Compares your latest interview against your previous session across core areas.
        </p>

        <div className="mt-6 space-y-5">
          {TOPIC_SCORES.map((row) => {
            const delta = row.current - row.previous
            return (
              <div key={row.topic} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-sm font-medium text-neutral-900">
                    {row.topic}
                  </span>
                  <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    <span className="text-neutral-500">Prev {row.previous}%</span>
                    <span className="font-semibold text-neutral-900">Now {row.current}%</span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                      +{delta}%
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                  <div
                    className="h-full rounded-full bg-brand"
                    style={{ width: `${row.current}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
