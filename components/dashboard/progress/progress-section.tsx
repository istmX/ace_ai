'use client'

import { IconArrowUpRight, IconChartBar, IconMessageCheck, IconTargetArrow } from '@tabler/icons-react'
import { ScoreTrendChart, TopicBarChart } from '@/components/dashboard/charts/score-charts'
import { InlineIcon } from '@/components/ui/inline-icon'
import { useDashboardInsights } from '@/hooks/use-dashboard'

export function ProgressSection() {
  const { data, isPending, error } = useDashboardInsights()

  if (isPending && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-3xl border border-neutral-200 bg-white/80" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-3xl border border-neutral-200 bg-white/80" />
      </div>
    )
  }

  const summary = data?.summary

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="font-mono text-xs text-red-600">
          {error instanceof Error ? error.message : 'Unable to load progress'}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-neutral-600">Latest score</span>
            <InlineIcon color="var(--status-success)" className="mx-0 size-7 rounded-lg">
              <IconChartBar aria-hidden="true" className="size-4" />
            </InlineIcon>
          </div>
          <p className="mt-3 font-display text-3xl font-semibold tabular-nums text-neutral-900">
            {summary?.latestScore !== null && summary?.latestScore !== undefined
              ? summary.latestScore
              : '—'}
            <span className="text-base font-normal text-neutral-500">/100</span>
          </p>
          <p className="mt-1 inline-flex items-center gap-1 font-mono text-xs font-medium text-neutral-600">
            {summary?.scoreDelta !== null && summary?.scoreDelta !== undefined ? (
              <span className={summary.scoreDelta >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                <IconArrowUpRight aria-hidden="true" className="mr-0.5 inline size-3.5" />
                {summary.scoreDelta >= 0 ? `+${summary.scoreDelta}` : summary.scoreDelta} pts vs last
              </span>
            ) : (
              'Complete 2+ sessions to compare'
            )}
          </p>
        </section>

        <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-neutral-600">Average score</span>
            <InlineIcon color="var(--brand-primary)" className="mx-0 size-7 rounded-lg">
              <IconTargetArrow aria-hidden="true" className="size-4" />
            </InlineIcon>
          </div>
          <p className="mt-3 font-display text-3xl font-semibold tabular-nums text-neutral-900">
            {summary?.averageScore !== null && summary?.averageScore !== undefined
              ? `${summary.averageScore}%`
              : '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-neutral-600">
            {summary?.completedInterviews ?? 0} completed interview(s)
          </p>
        </section>

        <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-neutral-600">Questions answered</span>
            <InlineIcon color="var(--brand-primary)" className="mx-0 size-7 rounded-lg">
              <IconMessageCheck aria-hidden="true" className="size-4" />
            </InlineIcon>
          </div>
          <p className="mt-3 font-display text-3xl font-semibold tabular-nums text-neutral-900">
            {summary?.totalQuestions ?? 0}
          </p>
          <p className="mt-1 font-mono text-xs text-neutral-600">
            {summary?.correctAnswers ?? 0} strong · {summary?.resumeCount ?? 0} resume(s)
          </p>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 lg:col-span-7">
          <h2 className="font-display text-lg font-semibold text-neutral-900">
            Score progression
          </h2>
          <p className="mt-1 mb-4 font-mono text-xs text-neutral-600">
            Session-by-session performance across completed interviews.
          </p>
          <ScoreTrendChart data={data?.scoreHistory ?? []} />
        </section>

        <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 lg:col-span-5">
          <h2 className="font-display text-lg font-semibold text-neutral-900">
            Interview type breakdown
          </h2>
          <p className="mt-1 mb-4 font-mono text-xs text-neutral-600">
            Average score grouped by interview format.
          </p>
          <TopicBarChart data={data?.typeBreakdown ?? []} />
        </section>
      </div>
    </div>
  )
}
