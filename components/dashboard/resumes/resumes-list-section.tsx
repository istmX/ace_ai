'use client'

import Link from 'next/link'
import { IconFileText, IconMicrophone, IconPlus, IconTrash } from '@tabler/icons-react'
import { SkillBadge } from '@/components/dashboard/practice/skill-badge'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'
import { useDeleteResume, useUserResumes } from '@/hooks/use-resumes'
import { useResumes } from '@/store/resume-store'

function formatBytes(bytes: number | null): string {
  if (!bytes) return 'PDF'
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function ResumesListSection() {
  const { isPending, error } = useUserResumes()
  const resumes = useResumes()
  const deleteMutation = useDeleteResume()

  if (isPending && resumes.length === 0) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[1, 2].map((n) => (
          <div key={n} className="h-44 animate-pulse rounded-3xl border border-neutral-200 bg-white/80" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
        <div>
          <h2 className="font-display text-lg font-semibold text-neutral-900">
            Saved resumes ({resumes.length})
          </h2>
          <p className="mt-1 font-mono text-xs text-neutral-600">
            Reuse any saved resume in Practice interview or delete older versions from Neon.
          </p>
        </div>
        <Link href="/dashboard/practice">
          <Button type="button" variant="primary" size="sm">
            <IconPlus aria-hidden="true" className="size-4" data-icon="inline-start" />
            New interview
          </Button>
        </Link>
      </div>

      {error && (
        <p role="alert" className="font-mono text-xs text-red-600">
          {error instanceof Error ? error.message : 'Unable to load resumes'}
        </p>
      )}

      {resumes.length === 0 ? (
        <section className="rounded-3xl border border-neutral-200 bg-white p-8 text-center">
          <p className="font-display text-lg font-semibold text-neutral-900">
            No saved resumes yet
          </p>
          <p className="mt-1.5 font-mono text-xs text-neutral-600">
            Upload a PDF resume in Practice interview or /resume to save it here.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {resumes.map((resume) => (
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
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(resume.id)}
                  aria-label={`Delete ${resume.fileName}`}
                  className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <IconTrash aria-hidden="true" className="size-4" />
                </button>
              </div>

              {resume.structuredJson?.skills && resume.structuredJson.skills.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {resume.structuredJson.skills.slice(0, 6).map((skill) => (
                    <SkillBadge key={skill} skill={skill} />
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
