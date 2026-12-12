'use client'

import Link from 'next/link'
import { IconArrowUpRight, IconChartBar } from '@tabler/icons-react'
import { ScoreTrendChart } from '@/components/dashboard/charts/score-charts'
import { DashboardEmptyState } from '@/components/dashboard/empty-state'
import { StartPracticeButton } from '@/components/dashboard/start-practice-button'
import { Button } from '@/components/ui/button'
import { useDashboardInsights } from '@/hooks/use-dashboard'

export function OverviewInsights() {
  const { data, isPending } = useDashboardInsights()

  if (isPending) {
    return (
      <div className="h-56 animate-pulse rounded-3xl border border-neutral-200 bg-white/80" />
    )
  }

  const latest = data?.latestInsights
  const summary = data?.summary

  if (!latest || !summary || summary.totalInterviews === 0) {
    return (
      <DashboardEmptyState
        icon={<IconChartBar aria-hidden="true" />}
        title="No insights yet"
        description="Complete a practice interview to get your first feedback and personalized next steps."
        action={<StartPracticeButton />}
      />
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-neutral-200 bg-white p-6 lg:col-span-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-neutral-500">Latest interview</span>
            <span className="rounded-full bg-brand/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-brand">
              {latest.status}
            </span>
          </div>
          <h2 className="mt-2 font-display text-xl font-semibold text-neutral-900">
            {latest.targetRole}
          </h2>
          <p className="mt-1 font-mono text-xs text-neutral-600">
            {latest.type.replace(/_/g, ' ')} · {summary.totalInterviews} total session(s)
          </p>

          <div className="mt-4 flex items-baseline gap-3">
            <span className="font-display text-3xl font-semibold tabular-nums text-neutral-900">
              {latest.overallScore !== null ? `${latest.overallScore}/100` : 'In progress'}
            </span>
            {summary.scoreDelta !== null && (
              <span
                className={`inline-flex items-center gap-0.5 font-mono text-xs font-medium ${
                  summary.scoreDelta >= 0 ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                <IconArrowUpRight aria-hidden="true" className="size-3.5" />
                {summary.scoreDelta >= 0 ? `+${summary.scoreDelta}` : summary.scoreDelta} pts
              </span>
            )}
          </div>

          {latest.strengths.length > 0 && (
            <p className="mt-3 font-mono text-xs leading-5 text-neutral-700">
              <span className="font-semibold text-neutral-900">Top strength:</span>{' '}
              {latest.strengths[0]}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <StartPracticeButton label="New practice" />
          <Link href="/dashboard/progress">
            <Button type="button" variant="secondary" size="sm">
              Full progress
            </Button>
          </Link>
        </div>
      </section>

      <section className="rounded-3xl border border-neutral-200 bg-white p-6 lg:col-span-7">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-neutral-900">
            Performance trend
          </h3>
          {summary.averageScore !== null && (
            <span className="font-mono text-xs tabular-nums text-neutral-600">
              Avg {summary.averageScore}/100
            </span>
          )}
        </div>
        <ScoreTrendChart data={data?.scoreHistory ?? []} />
      </section>
    </div>
  )
}
