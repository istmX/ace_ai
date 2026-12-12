import { Suspense, type ReactNode } from 'react'
import { UserProfile } from '@clerk/nextjs'
import { auth } from '@clerk/nextjs/server'
import { notFound } from 'next/navigation'
import {
  IconChartBar,
  IconFileText,
  IconMessageQuestion,
  IconMicrophone,
  IconTimeline,
} from '@tabler/icons-react'
import { DashboardEmptyState } from '@/components/dashboard/empty-state'
import { LogoutButton } from '@/components/dashboard/logout-button'
import { PracticeSection } from '@/components/dashboard/practice/practice-section'
import { ResumesPageClient } from '@/components/dashboard/resumes/resumes-page-client'
import { StartPracticeButton } from '@/components/dashboard/start-practice-button'

export const instant = false

type DashboardScreenKey = 'practice' | 'resumes' | 'interviews' | 'progress' | 'questions'
type DashboardScreen = {
  title: string
  description: string
  icon: ReactNode
  emptyTitle: string
  emptyDescription: string
  actionLabel?: string
  actionDisabled?: boolean
}

const screens: Record<DashboardScreenKey, DashboardScreen> = {
  practice: {
    title: 'Practice interview',
    description: 'Set up a focused practice session for your next interview.',
    icon: <IconMicrophone aria-hidden="true" />,
    emptyTitle: 'Ready to create your first interview?',
    emptyDescription: 'Interview creation is not connected yet. Once available, choose a role and interview style before you begin.',
    actionLabel: 'Create an interview',
    actionDisabled: true,
  },
  resumes: {
    title: 'My resumes',
    description: 'Upload your resume PDF to test extraction, chunking, and Neon Object Storage.',
    icon: <IconFileText aria-hidden="true" />,
    emptyTitle: 'No resumes uploaded yet',
    emptyDescription: 'Upload a PDF resume to inspect extracted sections and vector chunks.',
  },
  interviews: {
    title: 'My interviews',
    description: 'Review your practice sessions and interview transcripts.',
    icon: <IconTimeline aria-hidden="true" />,
    emptyTitle: 'No interview history yet',
    emptyDescription: 'Your completed interviews, scores, and AI transcript will appear here.',
  },
  progress: {
    title: 'Progress',
    description: 'Track your scores and improvement across interviews.',
    icon: <IconChartBar aria-hidden="true" />,
    emptyTitle: 'Your progress starts with a practice session',
    emptyDescription: 'Feedback and improvement trends will appear here after your first session.',
  },
  questions: {
    title: 'Question library',
    description: 'Explore and organize interview questions for your next session.',
    icon: <IconMessageQuestion aria-hidden="true" />,
    emptyTitle: 'The question library is not available yet',
    emptyDescription: 'Interview questions will appear here when the library is connected.',
  },
}

function isDashboardScreen(section: string): section is DashboardScreenKey {
  return Object.prototype.hasOwnProperty.call(screens, section)
}

export default async function DashboardSectionPage({
  params,
}: {
  params: Promise<{ section: string }>
}) {
  await auth.protect({ unauthenticatedUrl: '/login' })
  const { section } = await params

  if (section === 'profile') {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 sm:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-neutral-900">
              Account profile
            </h1>
            <p className="mt-2 font-mono text-sm leading-6 text-neutral-700">
              Manage your profile and sign-in settings.
            </p>
          </div>
          <LogoutButton />
        </header>
        <div className="overflow-hidden rounded-3xl border bg-card p-4 sm:p-8">
          <Suspense>
            <UserProfile
              routing="hash"
              appearance={{
                variables: { colorPrimary: '#407cf9', borderRadius: '1rem' },
                elements: { rootBox: 'w-full', card: 'w-full shadow-none' },
              }}
            />
          </Suspense>
        </div>
      </div>
    )
  }

  if (!isDashboardScreen(section)) notFound()
  const screen = screens[section]

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6 sm:p-10">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-neutral-900">
          {screen.title}
        </h1>
        <p className="mt-2 font-mono text-sm leading-6 text-neutral-700">
          {screen.description}
        </p>
      </header>
      {section === 'practice' ? (
        <PracticeSection />
      ) : section === 'resumes' ? (
        <ResumesPageClient />
      ) : (
        <DashboardEmptyState
          icon={screen.icon}
          title={screen.emptyTitle}
          description={screen.emptyDescription}
          action={
            <StartPracticeButton
              label={screen.actionLabel ?? 'Start a practice interview'}
              disabled={screen.actionDisabled ?? false}
            />
          }
        />
      )}
    </div>
  )
}
