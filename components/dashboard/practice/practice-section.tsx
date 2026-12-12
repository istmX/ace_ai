'use client'

import { useState } from 'react'
import { MotionConfig } from 'motion/react'
import { IconMicrophone, IconPlus } from '@tabler/icons-react'
import { DashboardEmptyState } from '@/components/dashboard/empty-state'
import { CreateInterviewModal } from '@/components/dashboard/practice/create-interview-modal'
import { DotGridBackdrop } from '@/components/dashboard/practice/dot-grid-backdrop'
import {
  ExtractedResumeView,
  type ExtractedResumeData,
} from '@/components/dashboard/practice/extracted-resume-view'
import { Button } from '@/components/ui/button'
import { useResumeStore } from '@/store/resume-store'

export function PracticeSection() {
  const [modalOpen, setModalOpen] = useState(false)
  const [uploadedResume, setUploadedResume] = useState<File | null>(null)
  const [extractedData, setExtractedData] = useState<ExtractedResumeData | null>(null)
  const [cardHovered, setCardHovered] = useState(false)
  const clearResumes = useResumeStore((s) => s.clearResumes)

  function handleUploadAnother() {
    setUploadedResume(null)
    setExtractedData(null)
    clearResumes()
    setModalOpen(true)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {uploadedResume ? (
          <ExtractedResumeView
            file={uploadedResume}
            extracted={extractedData}
            onUploadAnother={handleUploadAnother}
          />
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
                description="Upload your resume PDF to generate tailored interview questions and begin a practice session."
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
          onCreated={(file, extracted) => {
            setUploadedResume(file)
            setExtractedData(extracted)
          }}
        />
      </div>
    </MotionConfig>
  )
}
