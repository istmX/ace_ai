'use client'

import { useEffect, useId, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { IconBriefcase, IconSchool, IconTool, IconX } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'
import { PdfUploader } from '@/components/dashboard/practice/pdf-uploader'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'
import { useUploadResume } from '@/hooks/use-resumes'

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]

type CreateInterviewModalProps = {
  open: boolean
  onClose: () => void
  onCreated: (file: File, extracted: ExtractedResumeData | null) => void
}

export function CreateInterviewModal({
  open,
  onClose,
  onCreated,
}: CreateInterviewModalProps) {
  const titleId = useId()
  const descriptionId = useId()
  const [step, setStep] = useState<'upload' | 'review'>('upload')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [extracted, setExtracted] = useState<ExtractedResumeData | null>(null)
  const uploadMutation = useUploadResume()

  useEffect(() => {
    if (!open) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  function handleClose() {
    setStep('upload')
    setSelectedFile(null)
    setIsUploading(false)
    setExtracted(null)
    uploadMutation.reset()
    onClose()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedFile || isUploading || uploadMutation.isPending) return

    if (step === 'upload') {
      try {
        const result = await uploadMutation.mutateAsync(selectedFile)
        setExtracted(result.resume.structuredJson ?? null)
        setStep('review')
      } catch {
        // Error displayed below uploader
      }
      return
    }

    onCreated(selectedFile, extracted)
    setStep('upload')
    setSelectedFile(null)
    setExtracted(null)
    onClose()
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={handleClose}
            className="fixed inset-0 bg-neutral-950/40 backdrop-blur-[2px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-neutral-200 bg-white p-5 shadow-xl sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="font-display text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl"
                >
                  {step === 'upload' ? 'Create an interview' : 'Extracted resume details'}
                </h2>
                <p
                  id={descriptionId}
                  className="mt-1.5 font-mono text-xs leading-5 text-neutral-700 sm:text-sm sm:leading-6"
                >
                  {step === 'upload'
                    ? 'Upload a PDF resume so Ace can tailor questions to your experience.'
                    : `Review extracted sections from ${selectedFile?.name ?? 'your resume'} before continuing.`}
                </p>
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close modal"
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-focus"
              >
                <IconX aria-hidden="true" className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-6">
              {step === 'upload' ? (
                <>
                  <PdfUploader
                    file={selectedFile}
                    onFileChange={setSelectedFile}
                    onUploadStateChange={setIsUploading}
                  />
                  {uploadMutation.error && (
                    <p role="alert" className="font-mono text-xs text-red-600">
                      {uploadMutation.error instanceof Error
                        ? uploadMutation.error.message
                        : 'Unable to process resume PDF'}
                    </p>
                  )}
                </>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4">
                    <div className="flex items-center gap-2">
                      <InlineIcon color="var(--brand-primary)" className="mx-0 size-6 rounded-lg">
                        <IconTool aria-hidden="true" className="size-3.5" />
                      </InlineIcon>
                      <span className="font-display text-sm font-semibold text-neutral-900">
                        Skills
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-xs leading-5 text-neutral-600">
                      {extracted?.skills.length
                        ? extracted.skills.slice(0, 6).join(', ')
                        : 'No skills extracted'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4">
                    <div className="flex items-center gap-2">
                      <InlineIcon color="var(--status-info)" className="mx-0 size-6 rounded-lg">
                        <IconBriefcase aria-hidden="true" className="size-3.5" />
                      </InlineIcon>
                      <span className="font-display text-sm font-semibold text-neutral-900">
                        Experience
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-xs leading-5 text-neutral-600">
                      {extracted?.experience.length
                        ? `${extracted.experience.length} role(s) found`
                        : 'No roles extracted'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4">
                    <div className="flex items-center gap-2">
                      <InlineIcon color="var(--status-success)" className="mx-0 size-6 rounded-lg">
                        <IconSchool aria-hidden="true" className="size-3.5" />
                      </InlineIcon>
                      <span className="font-display text-sm font-semibold text-neutral-900">
                        Education
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-xs leading-5 text-neutral-600">
                      {extracted?.education.length
                        ? `${extracted.education.length} entry(s) found`
                        : 'No education extracted'}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3">
                {step === 'review' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setStep('upload')}
                  >
                    Back
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleClose}
                  >
                    Cancel
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!selectedFile || isUploading || uploadMutation.isPending}
                  loading={isUploading || uploadMutation.isPending}
                >
                  {uploadMutation.isPending
                    ? uploadMutation.uploadPercent < 100
                      ? `Uploading (${uploadMutation.uploadPercent}%)...`
                      : 'Analyzing...'
                    : 'Next'}
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
