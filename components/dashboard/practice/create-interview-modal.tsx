'use client'

import { useEffect, useId, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import {
  IconBriefcase,
  IconCheck,
  IconCode,
  IconFileText,
  IconLoader2,
  IconSchool,
  IconTool,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PdfUploader } from '@/components/dashboard/practice/pdf-uploader'
import { SkillBadge } from '@/components/dashboard/practice/skill-badge'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'
import { USER_RESUMES_QUERY_KEY, useUserResumes } from '@/hooks/use-resumes'
import { streamResumePdf } from '@/lib/api/resume'
import { usePracticeStore, type PersistedInterviewSetup } from '@/store/practice-store'
import { useResumeStore, useResumes } from '@/store/resume-store'

import {
  DEFAULT_DURATION_MINUTES,
  DEFAULT_QUESTION_COUNT,
  DURATION_OPTIONS,
  INTERVIEW_LANGUAGES,
  INTERVIEW_MODES,
  INTERVIEW_TYPES,
  QUESTION_COUNTS,
  type InterviewLanguage,
  type InterviewMode,
} from '@/lib/constants'

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]

type CreateInterviewModalProps = {
  open: boolean
  onClose: () => void
  onCreated: (config: PersistedInterviewSetup) => void
}

export function CreateInterviewModal({
  open,
  onClose,
  onCreated,
}: CreateInterviewModalProps) {
  const titleId = useId()
  const descriptionId = useId()
  const queryClient = useQueryClient()
  const { isPending: resumesLoading } = useUserResumes()
  const savedResumes = useResumes()
  const addResume = useResumeStore((s) => s.addResume)
  const patchSetup = usePracticeStore((s) => s.patchSetup)

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [resumeMode, setResumeMode] = useState<'upload' | 'saved'>('upload')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [selectedSavedId, setSelectedSavedId] = useState<string>('')
  const [isUploadingUi, setIsUploadingUi] = useState(false)

  const [bgProcessing, setBgProcessing] = useState(false)
  const [bgResumeId, setBgResumeId] = useState<string | null>(null)
  const [bgExtracted, setBgExtracted] = useState<ExtractedResumeData | null>(null)
  const [bgError, setBgError] = useState<string | null>(null)

  const [interviewType, setInterviewType] = useState<string>(INTERVIEW_TYPES[1])
  const [targetRole, setTargetRole] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [interviewMode, setInterviewMode] = useState<InterviewMode>('duration')
  const [questionCount, setQuestionCount] = useState<number>(DEFAULT_QUESTION_COUNT)
  const [durationMinutes, setDurationMinutes] = useState<number>(DEFAULT_DURATION_MINUTES)
  const [language, setLanguage] = useState<InterviewLanguage>('english')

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

  const selectedSavedResume =
    savedResumes.find((r) => r.id === selectedSavedId) ?? savedResumes[0] ?? null

  const activeResumeName =
    resumeMode === 'upload'
      ? (selectedFile?.name ?? '')
      : (selectedSavedResume?.fileName ?? '')

  const activeResumeId =
    resumeMode === 'upload' ? bgResumeId : (selectedSavedResume?.id ?? null)

  const activeExtracted: ExtractedResumeData | null =
    resumeMode === 'upload'
      ? bgExtracted
      : (selectedSavedResume?.structuredJson ?? null)

  const canProceedStep1 =
    resumeMode === 'upload'
      ? Boolean(selectedFile) && !isUploadingUi
      : Boolean(selectedSavedResume)

  function startBackgroundResumeStream(file: File) {
    setBgProcessing(true)
    setBgError(null)
    setBgResumeId(null)
    setBgExtracted(null)

    void streamResumePdf(file, (event) => {
      if (event.type === 'complete') {
        addResume(event.resume)
        setBgResumeId(event.resume.id)
        setBgExtracted(event.resume.structuredJson ?? null)
        setBgProcessing(false)
        patchSetup({
          resumeId: event.resume.id,
          fileSize: event.resume.fileSize ?? null,
          extracted: event.resume.structuredJson ?? null,
          isProcessingInBackground: false,
        })
        void queryClient.invalidateQueries({ queryKey: USER_RESUMES_QUERY_KEY })
      } else if (event.type === 'error') {
        setBgError(event.error)
        setBgProcessing(false)
        patchSetup({ isProcessingInBackground: false })
      }
    }).catch((err) => {
      setBgError(err instanceof Error ? err.message : 'Background resume processing failed')
      setBgProcessing(false)
      patchSetup({ isProcessingInBackground: false })
    })
  }

  function handleClose() {
    setStep(1)
    setSelectedFile(null)
    setIsUploadingUi(false)
    onClose()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (step === 1) {
      if (!canProceedStep1) return
      if (resumeMode === 'upload' && selectedFile) {
        startBackgroundResumeStream(selectedFile)
      }
      setStep(2)
      return
    }

    if (step === 2) {
      setStep(3)
      return
    }

    onCreated({
      sessionId: crypto.randomUUID(),
      interviewId: null,
      resumeId: activeResumeId,
      resumeName: activeResumeName || 'Resume.pdf',
      fileSize:
        resumeMode === 'upload'
          ? (selectedFile?.size ?? null)
          : (selectedSavedResume?.fileSize ?? null),
      interviewType,
      targetRole: targetRole.trim() || 'Software Engineer',
      jobDescription: jobDescription.trim(),
      interviewMode,
      questionCount,
      durationMinutes,
      language,
      extracted: activeExtracted,
      isProcessingInBackground: resumeMode === 'upload' && bgProcessing,
    })
    handleClose()
  }

  const jdKeywords = jobDescription
    .split(/[\s,.;:/()]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3)
  const jdLower = new Set(jdKeywords.map((w) => w.toLowerCase()))
  const matchedSkills = (activeExtracted?.skills ?? []).filter((s) =>
    jdLower.has(s.toLowerCase()),
  )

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
            className={`relative z-10 max-h-[90vh] w-full overflow-y-auto overscroll-contain rounded-3xl border border-neutral-200 bg-white p-6 shadow-xl transition-[max-width] duration-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:p-8 ${
              step === 3 ? 'max-w-4xl' : 'max-w-2xl'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="mb-2 flex items-center gap-1.5">
                  {[1, 2, 3].map((dot) => (
                    <span
                      key={dot}
                      className={`h-1.5 rounded-full transition-all ${
                        dot === step
                          ? 'w-6 bg-brand'
                          : dot < step
                            ? 'w-3 bg-brand/45'
                            : 'w-3 bg-neutral-200'
                      }`}
                    />
                  ))}
                </div>
                <h2
                  id={titleId}
                  className="font-display text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl"
                >
                  {step === 1
                    ? 'Create an interview'
                    : step === 2
                      ? 'Job description & focus'
                      : 'Review interview brief'}
                </h2>
                <p
                  id={descriptionId}
                  className="mt-1.5 font-mono text-xs leading-5 text-neutral-700 sm:text-sm sm:leading-6"
                >
                  {step === 1
                    ? 'Upload a new PDF resume or pick a previously saved resume.'
                    : step === 2
                      ? 'Add the target role and job description while your resume processes.'
                      : `Previewing ${activeResumeName} with your role and job description.`}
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
              {step === 1 && (
                <div className="space-y-4">
                  <div className="inline-flex rounded-xl border border-neutral-200 bg-neutral-100 p-1">
                    <button
                      type="button"
                      onClick={() => setResumeMode('upload')}
                      className={`relative cursor-pointer rounded-lg px-3.5 py-1.5 font-mono text-xs font-medium transition-colors ${
                        resumeMode === 'upload'
                          ? 'text-neutral-900'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {resumeMode === 'upload' && (
                        <motion.span
                          layoutId="practice-resume-mode-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-0 rounded-lg bg-white shadow-xs"
                        />
                      )}
                      <span className="relative z-10">Upload new PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setResumeMode('saved')}
                      className={`relative cursor-pointer rounded-lg px-3.5 py-1.5 font-mono text-xs font-medium transition-colors ${
                        resumeMode === 'saved'
                          ? 'text-neutral-900'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {resumeMode === 'saved' && (
                        <motion.span
                          layoutId="practice-resume-mode-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-0 rounded-lg bg-white shadow-xs"
                        />
                      )}
                      <span className="relative z-10">Use saved resume ({savedResumes.length})</span>
                    </button>
                  </div>

                  {resumeMode === 'upload' ? (
                    <PdfUploader
                      file={selectedFile}
                      onFileChange={setSelectedFile}
                      onUploadStateChange={setIsUploadingUi}
                    />
                  ) : resumesLoading && savedResumes.length === 0 ? (
                    <div className="h-24 animate-pulse rounded-2xl border border-neutral-200 bg-neutral-50" />
                  ) : savedResumes.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50/70 p-6 text-center font-mono text-xs text-neutral-600">
                      No saved resumes found in Neon yet. Upload a new PDF to get started.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {savedResumes.map((item) => {
                        const isSelected = item.id === selectedSavedResume?.id
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedSavedId(item.id)}
                            className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors ${
                              isSelected
                                ? 'border-brand bg-brand/[0.04]'
                                : 'border-neutral-200 bg-neutral-50/70 hover:bg-neutral-50'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <InlineIcon
                                color={isSelected ? 'var(--brand-primary)' : 'var(--palette-neutral-600)'}
                                className="mx-0 size-9 shrink-0 rounded-xl"
                              >
                                <IconFileText aria-hidden="true" className="size-4" />
                              </InlineIcon>
                              <div className="min-w-0">
                                <p className="truncate font-display text-sm font-semibold text-neutral-900">
                                  {item.fileName}
                                </p>
                                <p className="mt-0.5 font-mono text-xs text-neutral-600">
                                  {item.structuredJson?.skills?.slice(0, 4).join(' · ') || 'Saved resume'}
                                </p>
                              </div>
                            </div>
                            {isSelected && (
                              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                                <IconCheck aria-hidden="true" className="size-3.5" />
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <span className="mb-2 block font-mono text-xs font-medium text-neutral-700">
                      Interview style
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {INTERVIEW_TYPES.map((type) => {
                        const active = interviewType === type
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setInterviewType(type)}
                            className={`cursor-pointer rounded-xl border px-3 py-1.5 font-mono text-xs transition-colors ${
                              active
                                ? 'border-brand bg-brand/10 font-medium text-brand'
                                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                            }`}
                          >
                            {type}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <Input
                    label="Target role"
                    tone="light"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Full-Stack Engineer"
                  />

                  <Textarea
                    label="Job description"
                    rows={5}
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Paste the job description, key responsibilities, and required stack..."
                    helperText="Ace cross-questions you against both your resume and this job description."
                  />

                  <div className="space-y-4">
                    <div>
                      <span className="mb-2 block font-mono text-xs font-medium text-neutral-700">
                        Interview pacing
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {INTERVIEW_MODES.map((mode) => {
                          const active = interviewMode === mode.id
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => setInterviewMode(mode.id)}
                              className={`cursor-pointer rounded-xl border px-3 py-1.5 font-mono text-xs transition-colors ${
                                active
                                  ? 'border-brand bg-brand/10 font-medium text-brand'
                                  : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                              }`}
                            >
                              {mode.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {interviewMode === 'duration' ? (
                        <div>
                          <span className="mb-2 block font-mono text-xs font-medium text-neutral-700">
                            Duration
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {DURATION_OPTIONS.map((mins) => {
                              const active = durationMinutes === mins
                              return (
                                <button
                                  key={mins}
                                  type="button"
                                  onClick={() => setDurationMinutes(mins)}
                                  className={`cursor-pointer rounded-xl border px-3 py-1.5 font-mono text-xs transition-colors ${
                                    active
                                      ? 'border-brand bg-brand/10 font-medium text-brand'
                                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                                  }`}
                                >
                                  {mins} min
                                </button>
                              )
                            })}
                          </div>
                          <p className="mt-1.5 font-mono text-[11px] text-neutral-500">
                            Ace covers as many questions as fit within {durationMinutes} min.
                          </p>
                        </div>
                      ) : (
                        <div>
                          <span className="mb-2 block font-mono text-xs font-medium text-neutral-700">
                            Questions
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {QUESTION_COUNTS.map((count) => {
                              const active = questionCount === count
                              return (
                                <button
                                  key={count}
                                  type="button"
                                  onClick={() => setQuestionCount(count)}
                                  className={`cursor-pointer rounded-xl border px-3 py-1.5 font-mono text-xs transition-colors ${
                                    active
                                      ? 'border-brand bg-brand/10 font-medium text-brand'
                                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                                  }`}
                                >
                                  {count} Qs
                                </button>
                              )
                            })}
                          </div>
                          <p className="mt-1.5 font-mono text-[11px] text-neutral-500">
                            Ace asks exactly {questionCount} focused questions.
                          </p>
                        </div>
                      )}

                      <div>
                        <span className="mb-2 block font-mono text-xs font-medium text-neutral-700">
                          Language
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {INTERVIEW_LANGUAGES.map((lang) => {
                            const active = language === lang.id
                            return (
                              <button
                                key={lang.id}
                                type="button"
                                onClick={() => setLanguage(lang.id)}
                                className={`cursor-pointer rounded-xl border px-3 py-1.5 font-mono text-xs transition-colors ${
                                  active
                                    ? 'border-brand bg-brand/10 font-medium text-brand'
                                    : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                                }`}
                              >
                                {lang.label}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/20 bg-brand/[0.04] p-4">
                    <div>
                      <p className="font-display text-sm font-semibold text-neutral-900">
                        {targetRole || 'Software Engineer'} · {interviewType}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-neutral-600">
                        Resume: {activeResumeName} ·{' '}
                        {interviewMode === 'duration'
                          ? `${durationMinutes} min session`
                          : `${questionCount} questions`}{' '}
                        · {language === 'hinglish' ? 'Hinglish' : 'English'}
                        {jobDescription ? ` · JD attached` : ' · No JD attached'}
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 font-mono text-xs font-medium text-brand shadow-xs">
                      100 credits / session
                    </span>
                  </div>

                  {bgProcessing && !activeExtracted && (
                    <div className="flex items-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 font-mono text-xs text-neutral-700">
                      <IconLoader2 aria-hidden="true" className="size-4 animate-spin text-brand" />
                      Finishing resume extraction & embeddings — sections will populate automatically.
                    </div>
                  )}

                  {bgError && (
                    <p role="alert" className="font-mono text-xs text-red-600">
                      {bgError}
                    </p>
                  )}

                  {activeExtracted && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {activeExtracted.skills.length > 0 && (
                        <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4">
                          <div className="flex items-center gap-2">
                            <InlineIcon color="var(--brand-primary)" className="mx-0 size-6 rounded-lg">
                              <IconTool aria-hidden="true" className="size-3.5" />
                            </InlineIcon>
                            <span className="font-display text-sm font-semibold text-neutral-900">
                              Skills & JD Match
                            </span>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {activeExtracted.skills.map((skill) => (
                              <SkillBadge
                                key={skill}
                                skill={skill}
                                matched={matchedSkills.includes(skill)}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {activeExtracted.projects.length > 0 && (
                        <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4">
                          <div className="flex items-center gap-2">
                            <InlineIcon color="var(--accent-violet)" className="mx-0 size-6 rounded-lg">
                              <IconCode aria-hidden="true" className="size-3.5" />
                            </InlineIcon>
                            <span className="font-display text-sm font-semibold text-neutral-900">
                              Projects ({activeExtracted.projects.length})
                            </span>
                          </div>
                          <ul className="mt-2.5 space-y-1.5">
                            {activeExtracted.projects.map((project) => (
                              <li key={project.name} className="font-mono text-xs text-neutral-700">
                                <span className="font-semibold text-neutral-900">{project.name}:</span>{' '}
                                {project.description}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {activeExtracted.experience.length > 0 && (
                        <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4">
                          <div className="flex items-center gap-2">
                            <InlineIcon color="var(--status-info)" className="mx-0 size-6 rounded-lg">
                              <IconBriefcase aria-hidden="true" className="size-3.5" />
                            </InlineIcon>
                            <span className="font-display text-sm font-semibold text-neutral-900">
                              Experience
                            </span>
                          </div>
                          <p className="mt-2 font-mono text-xs text-neutral-700">
                            {activeExtracted.experience.map((e) => `${e.role} @ ${e.company}`).join(', ')}
                          </p>
                        </div>
                      )}

                      {activeExtracted.education.length > 0 && (
                        <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4">
                          <div className="flex items-center gap-2">
                            <InlineIcon color="var(--status-success)" className="mx-0 size-6 rounded-lg">
                              <IconSchool aria-hidden="true" className="size-3.5" />
                            </InlineIcon>
                            <span className="font-display text-sm font-semibold text-neutral-900">
                              Education
                            </span>
                          </div>
                          <p className="mt-2 font-mono text-xs text-neutral-700">
                            {activeExtracted.education[0]?.degree} · {activeExtracted.education[0]?.institution}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3">
                {step > 1 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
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
                  disabled={step === 1 && !canProceedStep1}
                  loading={step === 1 && isUploadingUi}
                >
                  {step === 3 ? 'Save & continue' : 'Next'}
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
