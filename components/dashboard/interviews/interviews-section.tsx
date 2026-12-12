'use client'

import { useState } from 'react'
import Link from 'next/link'
import { IconClock, IconMicrophone, IconTimeline } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'

type MockInterview = {
  id: string
  role: string
  type: string
  jdMatch: number
  score: number | null
  status: 'Completed' | 'In Progress'
  date: string
  questionsCount: number
}

const DEMO_INTERVIEWS: MockInterview[] = [
  {
    id: 'int-1',
    role: 'Full-Stack AI Engineer',
    type: 'Resume + JD Hybrid',
    jdMatch: 88,
    score: 84,
    status: 'Completed',
    date: 'Dec 12, 2026',
    questionsCount: 8,
  },
  {
    id: 'int-2',
    role: 'Frontend Systems Engineer',
    type: 'System Design',
    jdMatch: 82,
    score: 70,
    status: 'Completed',
    date: 'Dec 10, 2026',
    questionsCount: 6,
  },
  {
    id: 'int-3',
    role: 'AI Product Engineer',
    type: 'Resume-based',
    jdMatch: 91,
    score: null,
    status: 'In Progress',
    date: 'Dec 09, 2026',
    questionsCount: 3,
  },
]

export function InterviewsSection() {
  const [filter, setFilter] = useState<'All' | 'Completed' | 'In Progress'>('All')

  const filtered = DEMO_INTERVIEWS.filter((item) =>
    filter === 'All' ? true : item.status === filter,
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-xl border border-neutral-200 bg-white p-1">
          {(['All', 'Completed', 'In Progress'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                filter === tab
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <Link href="/dashboard/practice">
          <Button type="button" variant="primary" size="sm">
            <IconMicrophone aria-hidden="true" className="size-4" data-icon="inline-start" />
            New interview
          </Button>
        </Link>
      </div>

      <div className="space-y-3">
        {filtered.map((item) => (
          <article
            key={item.id}
            className="flex flex-col justify-between gap-4 rounded-3xl border border-neutral-200 bg-white p-5 sm:flex-row sm:items-center sm:p-6"
          >
            <div className="flex items-start gap-3.5">
              <InlineIcon color="var(--status-info)" className="mx-0 size-10 shrink-0 rounded-xl">
                <IconTimeline aria-hidden="true" className="size-5" />
              </InlineIcon>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-neutral-900">
                  {item.role}
                </h2>
                <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-neutral-600">
                  <span>{item.type}</span>
                  <span>·</span>
                  <span>{item.questionsCount} questions</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <IconClock aria-hidden="true" className="size-3.5" />
                    {item.date}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-center">
                <p className="font-mono text-[10px] text-neutral-500">JD match</p>
                <p className="font-display text-sm font-semibold tabular-nums text-neutral-900">
                  {item.jdMatch}%
                </p>
              </div>

              <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-center">
                <p className="font-mono text-[10px] text-neutral-500">Score</p>
                <p className="font-display text-sm font-semibold tabular-nums text-neutral-900">
                  {item.score !== null ? `${item.score}/100` : '—'}
                </p>
              </div>

              <span
                className={`rounded-full px-3 py-1 font-mono text-xs font-medium ${
                  item.status === 'Completed'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {item.status}
              </span>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
