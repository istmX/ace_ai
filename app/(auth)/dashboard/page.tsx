import { auth } from '@clerk/nextjs/server'
import Link from 'next/link'
import {
  IconChartBar,
  IconMessageQuestion,
  IconMicrophone,
  IconTimeline,
} from '@tabler/icons-react'
import { DashboardEmptyState } from '@/components/dashboard/empty-state'
import { StartPracticeButton } from '@/components/dashboard/start-practice-button'
import { InlineIcon } from '@/components/ui/inline-icon'

export const instant = false

const destinations = [
  {
    id: 'practice',
    title: 'Practice interview',
    description: 'Prepare for your next interview with focused practice.',
    icon: <IconMicrophone aria-hidden="true" />,
    color: 'var(--brand-primary)',
  },
  {
    id: 'interviews',
    title: 'My interviews',
    description: 'Review your previous practice sessions.',
    icon: <IconTimeline aria-hidden="true" />,
    color: 'var(--status-info)',
  },
  {
    id: 'progress',
    title: 'Progress',
    description: 'See feedback and track your improvement.',
    icon: <IconChartBar aria-hidden="true" />,
    color: 'var(--status-success)',
  },
  {
    id: 'transcriptions',
    title: 'Transcriptions',
    description: 'Review full interview transcripts and per-turn feedback.',
    icon: <IconMessageQuestion aria-hidden="true" />,
    color: 'var(--status-warning)',
  },
]

export default async function DashboardPage() {
  await auth.protect({ unauthenticatedUrl: '/login' })

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 p-6 sm:p-10">
      <section aria-labelledby="latest-insights-heading">
        <h1 id="latest-insights-heading" className="flex items-center gap-3 font-display text-2xl font-semibold tracking-tight text-neutral-900">
          <InlineIcon color="var(--brand-primary)" className="mx-0 size-8 rounded-lg">
            <IconChartBar aria-hidden="true" />
          </InlineIcon>
          Latest insights
        </h1>
        <div className="mt-5">
          <DashboardEmptyState
            icon={<IconChartBar aria-hidden="true" />}
            title="No insights yet"
            description="Complete a practice interview to get your first feedback and personalized next steps."
            action={<StartPracticeButton />}
          />
        </div>
      </section>

      <section>
        <h2 className="font-display text-xl font-semibold text-neutral-900">Your workspace</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {destinations.map((destination) => {
            const isPriority = destination.id === 'practice'

            return (
              <Link
                key={destination.id}
                href={`/dashboard/${destination.id}`}
                className={`flex min-h-36 flex-col justify-between rounded-2xl border p-5 transition-colors focus-visible:outline-2 focus-visible:outline-focus ${
                  isPriority
                    ? 'min-h-48 border-brand/20 bg-brand/5 md:col-span-2'
                    : 'border-neutral-200 bg-white hover:bg-neutral-50'
                }`}
              >
                <InlineIcon
                  color={destination.color}
                  className={`mx-0 ${isPriority ? 'size-8' : 'size-7'} rounded-lg`}
                >
                  {destination.icon}
                </InlineIcon>
                <span className="mt-6">
                  <span className="block font-display text-lg font-semibold text-neutral-900">
                    {destination.title}
                  </span>
                  <span className="mt-2 block font-mono text-sm leading-6 text-neutral-700">
                    {destination.description}
                  </span>
                </span>
              </Link>
            )
          })}
        </div>
      </section>
    </div>
  )
}