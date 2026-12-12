'use client'

import { useEffect, useId, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  IconBriefcase,
  IconCheck,
  IconCode,
  IconFileText,
  IconSchool,
  IconTool,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PdfUploader } from '@/components/dashboard/practice/pdf-uploader'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'
import { useResumes, type StoredResume } from '@/store/resume-store'

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1]

export type InterviewSetupConfig = {
  resumeName: string
  resumeFile: File | null
  interviewType: string
  targetRole: string
  jobDescription: string
  extracted: ExtractedResumeData
}

const INTERVIEW_TYPES = [
  'Resume-based',
  'Resume + JD Hybrid',
  'Job Role',
  'System Design',
  'Behavioral',
] as const

const SAMPLE_SAVED_RESUMES: StoredResume[] = [
  {
    id: 'sample-resume-1',
    userId: 'preview-user',
    fileName: 'Aryan – Resume.pdf',
    storageKey: 'resumes/preview/aryan-resume.pdf',
    fileUrl: '',
    fileSize: 89680,
    createdAt: '2026-12-10T10:00:00.000Z',
    structuredJson: {
      summary:
        'Full-stack & AI engineer building Next.js, LangGraph, and WebGL component systems.',
      skills: ['TypeScript', 'Next.js', 'React', 'PostgreSQL', 'LangGraph', 'WebGL'],
      experience: [],
      projects: [
        {
          name: 'istmX UI',
          description:
            'Component & GLSL shader library with 5,000+ downloads, CLI, and MCP server integration.',
        },
        {
          name: 'Ace AI',
          description:
            'Voice-first AI interview platform using ElevenLabs STT/TTS, Groq, and Neon pgvector.',
        },
      ],
      education: [
        {
          degree: 'B.Tech in Computer Science',
          institution: 'Engineering University',
          year: '2023 – 2027',
        },
      ],
    },
  },
]

const DEFAULT_EXTRACTED: ExtractedResumeData = SAMPLE_SAVED_RESUMES[0]!.structuredJson!

type CreateInterviewModalProps = {
  open: boolean
  onClose: () => void
  onCreated: (config: InterviewSetupConfig) => void
}

export function CreateInterviewModal({
  open,
  onClose,
  onCreated,
}: CreateInterviewModalProps) {
  const titleId = useId()
  const descriptionId = useId()
  const storeResumes = useResumes()
  const savedResumes = storeResumes.length > 0 ? storeResumes : SAMPLE_SAVED_RESUMES

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [resumeMode, setResumeMode] = useState<'upload' | 'saved'>('upload')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [selectedSavedId, setSelectedSavedId] = useState<string>(savedResumes[0]?.id ?? '')
  const [isUploading, setIsUploading] = useState(false)

  const [interviewType, setInterviewType] = useState<string>(INTERVIEW_TYPES[1])
  const [targetRole, setTargetRole] = useState('Full-Stack AI Engineer')
  const [jobDescription, setJobDescription] = useState('')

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

  const activeExtracted: ExtractedResumeData =
    resumeMode === 'saved' && selectedSavedResume?.structuredJson
      ? selectedSavedResume.structuredJson
      : DEFAULT_EXTRACTED

  const canProceedStep1 =
    resumeMode === 'upload'
      ? Boolean(selectedFile) && !isUploading
      : Boolean(selectedSavedResume)

  function handleClose() {
    setStep(1)
    setSelectedFile(null)
    setIsUploading(false)
    onClose()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (step === 1) {
      if (!canProceedStep1) return
      setStep(2)
      return
    }

    if (step === 2) {
      setStep(3)
      return
    }

    onCreated({
      resumeName: activeResumeName || 'Resume.pdf',
      resumeFile: resumeMode === 'upload' ? selectedFile : null,
      interviewType,
      targetRole: targetRole.trim() || 'Software Engineer',
      jobDescription: jobDescription.trim(),
      extracted: activeExtracted,
    })
    handleClose()
  }

  const jdKeywords = jobDescription
    .split(/[\s,.;:/()]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3)
  const jdLower = new Set(jdKeywords.map((w) => w.toLowerCase()))
  const matchedSkills = activeExtracted.skills.filter((s) =>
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
            className={`relative z-10 max-h-[90vh] w-full overflow-y-auto overscroll-contain rounded-3xl border border-neutral-200 bg-white p-5 shadow-xl transition-[max-width] duration-200 sm:p-8 ${
              step === 3 ? 'max-w-3xl' : 'max-w-xl'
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
                      ? 'Add the target role and job description so Ace tailors its questions.'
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
                      className={`cursor-pointer rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                        resumeMode === 'upload'
                          ? 'bg-white text-neutral-900 shadow-xs'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      Upload new PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setResumeMode('saved')}
                      className={`cursor-pointer rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                        resumeMode === 'saved'
                          ? 'bg-white text-neutral-900 shadow-xs'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      Use saved resume ({savedResumes.length})
                    </button>
                  </div>

                  {resumeMode === 'upload' ? (
                    <PdfUploader
                      file={selectedFile}
                      onFileChange={setSelectedFile}
                      onUploadStateChange={setIsUploading}
                    />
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
                    placeholder="e.g. Senior Frontend Engineer"
                  />

                  <Textarea
                    label="Job description"
                    rows={5}
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Paste the job description, key responsibilities, and required stack..."
                    helperText="Ace cross-questions you against both your resume and this job description."
                  />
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
                        Resume: {activeResumeName}
                        {jobDescription ? ` · JD attached (${jobDescription.length} chars)` : ' · No JD attached'}
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 font-mono text-xs font-medium text-brand shadow-xs">
                      100 credits / session
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4">
                      <div className="flex items-center gap-2">
                        <InlineIcon color="var(--brand-primary)" className="mx-0 size-6 rounded-lg">
                          <IconTool aria-hidden="true" className="size-3.5" />
                        </InlineIcon>
                        <span className="font-display text-sm font-semibold text-neutral-900">
                          Skills & JD Match
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {activeExtracted.skills.map((skill) => {
                          const isMatched = matchedSkills.includes(skill)
                          return (
                            <span
                              key={skill}
                              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                                isMatched
                                  ? 'border-brand/30 bg-brand/10 font-medium text-brand'
                                  : 'border-neutral-200 bg-white text-neutral-700'
                              }`}
                            >
                              {skill}
                            </span>
                          )
                        })}
                      </div>
                    </div>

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
                        {activeExtracted.projects.slice(0, 3).map((project) => (
                          <li key={project.name} className="font-mono text-xs text-neutral-700">
                            <span className="font-semibold text-neutral-900">{project.name}:</span>{' '}
                            {project.description}
                          </li>
                        ))}
                      </ul>
                    </div>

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
                  loading={step === 1 && isUploading}
                >
                  {step === 3 ? 'Start interview' : 'Next'}
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
