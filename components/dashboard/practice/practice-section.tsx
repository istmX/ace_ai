'use client'

import { useState } from 'react'
import { MotionConfig } from 'motion/react'
import { IconMicrophone, IconPlus } from '@tabler/icons-react'
import { DashboardEmptyState } from '@/components/dashboard/empty-state'
import {
  CreateInterviewModal,
  type InterviewSetupConfig,
} from '@/components/dashboard/practice/create-interview-modal'
import { DotGridBackdrop } from '@/components/dashboard/practice/dot-grid-backdrop'
import { ExtractedResumeView } from '@/components/dashboard/practice/extracted-resume-view'
import { Button } from '@/components/ui/button'

export function PracticeSection() {
  const [modalOpen, setModalOpen] = useState(false)
  const [setup, setSetup] = useState<InterviewSetupConfig | null>(null)
  const [cardHovered, setCardHovered] = useState(false)

  function handleUploadAnother() {
    setSetup(null)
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
                {setup.interviewType}
                {setup.jobDescription ? ' · JD attached' : ''}
              </div>
              <span className="font-mono text-xs font-medium text-brand">
                Ready (100 credits)
              </span>
            </div>
            <ExtractedResumeView
              file={
                setup.resumeFile ??
                new File([], setup.resumeName, { type: 'application/pdf' })
              }
              extracted={setup.extracted}
              onUploadAnother={handleUploadAnother}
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
