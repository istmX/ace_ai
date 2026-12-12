'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { MotionConfig } from 'motion/react'
import { IconLoader2, IconMicrophone, IconPlus } from '@tabler/icons-react'
import { DashboardEmptyState } from '@/components/dashboard/empty-state'
import { CreateInterviewModal } from '@/components/dashboard/practice/create-interview-modal'
import { DotGridBackdrop } from '@/components/dashboard/practice/dot-grid-backdrop'
import { ExtractedResumeView } from '@/components/dashboard/practice/extracted-resume-view'
import { Button } from '@/components/ui/button'
import { DEFAULT_DURATION_MINUTES, DEFAULT_QUESTION_COUNT } from '@/lib/constants'
import { usePracticeStore } from '@/store/practice-store'
import { useResumes } from '@/store/resume-store'

export function PracticeSection() {
  const router = useRouter()
  const [modalOpen, setModalOpen] = useState(false)
  const [cardHovered, setCardHovered] = useState(false)

  const setup = usePracticeStore((s) => s.setup)
  const setSetup = usePracticeStore((s) => s.setSetup)
  const clearSetup = usePracticeStore((s) => s.clearSetup)
  const startSession = usePracticeStore((s) => s.startSession)
  const resumes = useResumes()

  const matchedResume = setup?.resumeId
    ? resumes.find((r) => r.id === setup.resumeId)
    : resumes.find((r) => r.fileName === setup?.resumeName)
  const resolvedFileSize = setup?.fileSize || matchedResume?.fileSize || null

  function handleUploadAnother() {
    clearSetup()
    setModalOpen(true)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {setup ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/20 bg-brand/[0.04] px-5 py-3.5">
              <div className="font-mono text-xs text-neutral-800">
                <span className="font-semibold text-neutral-900">{setup.targetRole}</span> ·{' '}
                {setup.interviewType} · {setup.questionCount ?? DEFAULT_QUESTION_COUNT} Qs ·{' '}
                {setup.durationMinutes ?? DEFAULT_DURATION_MINUTES} min ·{' '}
                {setup.language === 'hinglish' ? 'Hinglish' : 'English'}
                {setup.jobDescription ? ' · JD attached' : ''}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-brand">
                  {setup.isProcessingInBackground ? (
                    <>
                      <IconLoader2 aria-hidden="true" className="size-3.5 animate-spin" />
                      Processing resume...
                    </>
                  ) : (
                    'Ready (100 credits)'
                  )}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleUploadAnother}
                >
                  <IconPlus aria-hidden="true" className="size-3.5" data-icon="inline-start" />
                  New interview
                </Button>
              </div>
            </div>
            <ExtractedResumeView
              file={new File([], setup.resumeName, { type: 'application/pdf' })}
              fileSize={resolvedFileSize}
              extracted={setup.extracted}
              onUploadAnother={handleUploadAnother}
              onStartInterview={() => {
                startSession()
                router.push('/dashboard/interview')
              }}
            />
          </div>
        ) : (
          <div
            onMouseEnter={() => setCardHovered(true)}
            onMouseLeave={() => setCardHovered(false)}
            className="relative overflow-hidden rounded-3xl"
          >
            <DotGridBackdrop active={cardHovered} />
            <div className="relative z-10 [&>section]:bg-white/90">
              <DashboardEmptyState
                icon={<IconMicrophone aria-hidden="true" />}
                title="Create your first interview"
                description="Upload or pick a saved resume, add a job description, and start a tailored practice interview."
                action={
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setModalOpen(true)}
                  >
                    <IconPlus aria-hidden="true" className="size-4" data-icon="inline-start" />
                    Create an interview
                  </Button>
                }
              />
            </div>
          </div>
        )}

        <CreateInterviewModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onCreated={(config) => setSetup(config)}
        />
      </div>
    </MotionConfig>
  )
}
