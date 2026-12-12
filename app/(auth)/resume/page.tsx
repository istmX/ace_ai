import Link from 'next/link'
import { auth } from '@clerk/nextjs/server'
import { ResumesPageClient } from '@/components/dashboard/resumes/resumes-page-client'
import { VoiceDemoCard } from '@/components/dashboard/resumes/voice-demo-card'

export const instant = false

export default async function ResumeTestPage() {
  await auth.protect({ unauthenticatedUrl: '/login' })

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 sm:p-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-neutral-900">
            Resume chunking & agent lab
          </h1>
          <p className="mt-2 font-mono text-sm leading-6 text-neutral-700">
            Upload a PDF resume to inspect the created chunks, 768-dim embeddings, and extracted JSON.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="rounded-xl border border-neutral-300 bg-white px-4 py-2 font-mono text-xs font-medium text-neutral-900 transition-colors hover:bg-neutral-50"
        >
          Back to dashboard
        </Link>
      </header>
      <VoiceDemoCard />
      <ResumesPageClient />
    </main>
  )
}
