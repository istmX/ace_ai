'use client'

import { useState } from 'react'
import Link from 'next/link'
import { IconFileText, IconMicrophone, IconPlus, IconTrash } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'
import { useResumeStore, useResumes, type StoredResume } from '@/store/resume-store'

const INITIAL_DEMO_RESUMES: StoredResume[] = [
  {
    id: 'demo-resume-1',
    userId: 'demo-user',
    fileName: 'Aryan – Resume.pdf',
    storageKey: 'resumes/demo/aryan-resume.pdf',
    fileUrl: '',
    fileSize: 89680,
    createdAt: '2026-12-10T10:00:00.000Z',
    structuredJson: {
      skills: ['TypeScript', 'Next.js', 'React', 'LangGraph', 'PostgreSQL', 'WebGL'],
      experience: [],
      projects: [
        { name: 'istmX UI', description: '5,000+ downloads component & shader library.' },
      ],
      education: [
        { degree: 'B.Tech CSE', institution: 'Engineering University', year: '2023–2027' },
      ],
    },
  },
  {
    id: 'demo-resume-2',
    userId: 'demo-user',
    fileName: 'Aryan – Backend AI Resume.pdf',
    storageKey: 'resumes/demo/aryan-backend.pdf',
    fileUrl: '',
    fileSize: 74210,
    createdAt: '2026-12-08T14:30:00.000Z',
    structuredJson: {
      skills: ['Node.js', 'Python', 'pgvector', 'Redis', 'ElevenLabs', 'Groq'],
      experience: [],
      projects: [
        { name: 'Ace AI', description: 'Voice-first AI interview preparation platform.' },
      ],
      education: [],
    },
  },
]

function formatBytes(bytes: number | null): string {
  if (!bytes) return 'PDF'
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function ResumesListSection() {
  const storeResumes = useResumes()
  const removeFromStore = useResumeStore((s) => s.removeResume)
  const [localResumes, setLocalResumes] = useState<StoredResume[]>(INITIAL_DEMO_RESUMES)

  const items = storeResumes.length > 0 ? storeResumes : localResumes

  function handleDelete(id: string) {
    if (storeResumes.length > 0) {
      removeFromStore(id)
      return
    }
    setLocalResumes((prev) => prev.filter((item) => item.id !== id))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
        <div>
          <h2 className="font-display text-lg font-semibold text-neutral-900">
            Saved resumes ({items.length})
          </h2>
          <p className="mt-1 font-mono text-xs text-neutral-600">
            Reuse any saved resume in Practice interview or remove older versions.
          </p>
        </div>
        <Link href="/dashboard/practice">
          <Button type="button" variant="primary" size="sm">
            <IconPlus aria-hidden="true" className="size-4" data-icon="inline-start" />
            New interview
          </Button>
        </Link>
      </div>

      {items.length === 0 ? (
        <section className="rounded-3xl border border-neutral-200 bg-white p-8 text-center">
          <p className="font-display text-lg font-semibold text-neutral-900">
            No saved resumes
          </p>
          <p className="mt-1.5 font-mono text-xs text-neutral-600">
            Upload a PDF resume in Practice interview to add it here.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((resume) => (
            <article
              key={resume.id}
              className="flex min-w-0 flex-col justify-between gap-4 rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <InlineIcon color="var(--brand-primary)" className="mx-0 size-9 shrink-0 rounded-xl">
                    <IconFileText aria-hidden="true" className="size-4" />
                  </InlineIcon>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-semibold text-neutral-900">
                      {resume.fileName}
                    </h3>
                    <p className="mt-0.5 font-mono text-xs text-neutral-500">
                      {formatBytes(resume.fileSize)} · Added{' '}
                      {new Date(resume.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDelete(resume.id)}
                  aria-label={`Delete ${resume.fileName}`}
                  className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <IconTrash aria-hidden="true" className="size-4" />
                </button>
              </div>

              {resume.structuredJson?.skills && resume.structuredJson.skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {resume.structuredJson.skills.slice(0, 6).map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 font-mono text-[11px] text-neutral-700"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end border-t border-neutral-100 pt-3">
                <Link href="/dashboard/practice">
                  <Button type="button" variant="secondary" size="sm">
                    <IconMicrophone aria-hidden="true" className="size-4" data-icon="inline-start" />
                    Practice with this
                  </Button>
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
