'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { IconClock, IconMicrophone, IconTimeline } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'
import { useUserInterviews } from '@/hooks/use-dashboard'

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]

export function InterviewsSection() {
  const { data: interviews = [], isPending, error } = useUserInterviews()
  const [filter, setFilter] = useState<'All' | 'COMPLETED' | 'IN_PROGRESS'>('All')
  const pillId = useId()

  const filtered = interviews.filter((item) =>
    filter === 'All' ? true : item.status === filter,
  )

  if (isPending && interviews.length === 0) {
    return (
      <div className="space-y-3">
        {[1, 2].map((n) => (
          <div key={n} className="h-24 animate-pulse rounded-3xl border border-neutral-200 bg-white/80" />
        ))}
      </div>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-xl border border-neutral-200 bg-white p-1">
            {(
              [
                { key: 'All', label: 'All' },
                { key: 'COMPLETED', label: 'Completed' },
                { key: 'IN_PROGRESS', label: 'In Progress' },
              ] as const
            ).map((tab) => {
              const isActive = filter === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`relative cursor-pointer rounded-lg px-3.5 py-1.5 font-mono text-xs font-medium transition-colors ${
                    isActive
                      ? 'text-white'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId={`interviews-filter-pill-${pillId}`}
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      className="absolute inset-0 rounded-lg border border-[color:color-mix(in_oklab,var(--brand-primary)_78%,black)] bg-[linear-gradient(to_bottom,color-mix(in_oklab,var(--brand-primary)_86%,white),var(--brand-primary))] shadow-[inset_0_0_0_1px_var(--effect-white-24),inset_0_2px_0_var(--effect-white-10)]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              )
            })}
          </div>

          <Link href="/dashboard/practice">
            <Button type="button" variant="primary" size="sm">
              <IconMicrophone aria-hidden="true" className="size-4" data-icon="inline-start" />
              New interview
            </Button>
          </Link>
        </div>

        {error && (
          <p role="alert" className="font-mono text-xs text-red-600">
            {error instanceof Error ? error.message : 'Unable to load interviews'}
          </p>
        )}

        <AnimatePresence mode="popLayout" initial={false}>
          {filtered.length === 0 ? (
            <motion.section
              key="empty-interviews"
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="rounded-3xl border border-neutral-200 bg-white p-8 text-center"
            >
              <p className="font-display text-lg font-semibold text-neutral-900">
                No interviews yet
              </p>
              <p className="mt-1.5 font-mono text-xs text-neutral-600">
                Start a practice interview to see your scores and session history here.
              </p>
            </motion.section>
          ) : (
            <motion.div layout className="space-y-3">
              <AnimatePresence mode="popLayout" initial={false}>
                {filtered.map((item) => (
                  <motion.article
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="flex flex-col gap-4 rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                      <div className="flex items-start gap-3.5">
                        <InlineIcon color="var(--status-info)" className="mx-0 size-10 shrink-0 rounded-xl">
                          <IconTimeline aria-hidden="true" className="size-5" />
                        </InlineIcon>
                        <div className="min-w-0">
                          <h2 className="font-display text-lg font-semibold text-neutral-900">
                            {item.targetRole || 'Practice Interview'}
                          </h2>
                          <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-neutral-600">
                            <span>{item.type.replace(/_/g, ' ')}</span>
                            <span>·</span>
                            <span>{item.totalQuestions} questions</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <IconClock aria-hidden="true" className="size-3.5" />
                              {new Date(item.createdAt).toLocaleDateString()}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-center">
                          <p className="font-mono text-[10px] text-neutral-500">Correct</p>
                          <p className="font-display text-sm font-semibold tabular-nums text-neutral-900">
                            {item.correctAnswersCount}/{item.totalQuestions}
                          </p>
                        </div>

                        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-center">
                          <p className="font-mono text-[10px] text-neutral-500">Score</p>
                          <p className="font-display text-sm font-semibold tabular-nums text-neutral-900">
                            {item.overallScore !== null ? `${item.overallScore}/100` : '—'}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-3 py-1 font-mono text-xs font-medium ${
                            item.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {item.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>

                    {item.strongestAnswer && (
                      <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3 font-mono text-xs">
                        <p className="font-semibold text-emerald-800">
                          Strongest answer
                        </p>
                        <p className="mt-1 text-neutral-800">
                          “{item.strongestAnswer.excerpt}”
                        </p>
                        <p className="mt-1 text-[11px] text-emerald-700">
                          {item.strongestAnswer.feedback}
                        </p>
                      </div>
                    )}
                  </motion.article>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
