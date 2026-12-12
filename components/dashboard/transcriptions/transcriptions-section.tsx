'use client'

import { useState } from 'react'
import { IconMessageDots } from '@tabler/icons-react'
import { InlineIcon } from '@/components/ui/inline-icon'
import { useDashboardInsights } from '@/hooks/use-dashboard'

export function TranscriptionsSection() {
  const { data, isPending, error } = useDashboardInsights()
  const transcripts = data?.transcripts ?? []
  const [selectedId, setSelectedId] = useState<string | null>(null)

  if (isPending && !data) {
    return <div className="h-64 animate-pulse rounded-3xl border border-neutral-200 bg-white/80" />
  }

  if (error) {
    return (
      <p role="alert" className="font-mono text-xs text-red-600">
        {error instanceof Error ? error.message : 'Unable to load transcripts'}
      </p>
    )
  }

  if (transcripts.length === 0) {
    return (
      <section className="rounded-3xl border border-neutral-200 bg-white p-8 text-center">
        <p className="font-display text-lg font-semibold text-neutral-900">
          No transcriptions yet
        </p>
        <p className="mt-1.5 font-mono text-xs text-neutral-600">
          Complete a practice interview to review full turn-by-turn transcripts and AI feedback.
        </p>
      </section>
    )
  }

  const active =
    transcripts.find((s) => s.id === selectedId) ?? transcripts[0]!

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <aside className="space-y-2.5 lg:col-span-4">
        {transcripts.map((session) => {
          const isSelected = session.id === active.id
          return (
            <button
              key={session.id}
              type="button"
              onClick={() => setSelectedId(session.id)}
              className={`flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition-colors ${
                isSelected
                  ? 'border-brand bg-brand/[0.04]'
                  : 'border-neutral-200 bg-white hover:bg-neutral-50'
              }`}
            >
              <InlineIcon
                color={isSelected ? 'var(--brand-primary)' : 'var(--palette-neutral-600)'}
                className="mx-0 size-8 shrink-0 rounded-lg"
              >
                <IconMessageDots aria-hidden="true" className="size-4" />
              </InlineIcon>
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-neutral-900">
                  {session.title}
                </p>
                <p className="mt-1 font-mono text-xs text-neutral-500">
                  {new Date(session.date).toLocaleDateString()} · {session.turns.length} turns
                </p>
              </div>
            </button>
          )
        })}
      </aside>

      <section className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 lg:col-span-8">
        <header className="border-b border-neutral-200 pb-4">
          <h2 className="font-display text-lg font-semibold text-neutral-900">
            {active.title}
          </h2>
          <p className="mt-1 font-mono text-xs text-neutral-500">
            {new Date(active.date).toLocaleString()}
          </p>
        </header>

        <div className="space-y-3">
          {active.turns.map((turn) => (
            <article
              key={turn.id}
              className={`rounded-2xl border p-4 ${
                turn.speaker === 'You'
                  ? 'border-neutral-200 bg-neutral-50/70'
                  : 'border-brand/20 bg-brand/[0.04]'
              }`}
            >
              <p className="font-mono text-[11px] font-semibold text-neutral-500">
                {turn.speaker}
              </p>
              <p className="mt-1 font-mono text-xs leading-6 text-neutral-900">
                {turn.text}
              </p>
              {turn.feedback && (
                <p className="mt-2 border-t border-neutral-200/80 pt-2 font-mono text-[11px] text-emerald-700">
                  Feedback: {turn.feedback}
                </p>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
