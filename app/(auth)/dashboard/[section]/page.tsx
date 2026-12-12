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
import { InterviewsSection } from '@/components/dashboard/interviews/interviews-section'
import { LiveInterviewRoom } from '@/components/dashboard/interview/live-interview-room'
import { LogoutButton } from '@/components/dashboard/logout-button'
import { PracticeSection } from '@/components/dashboard/practice/practice-section'
import { ProgressSection } from '@/components/dashboard/progress/progress-section'
import { ResumesListSection } from '@/components/dashboard/resumes/resumes-list-section'
import { TranscriptionsSection } from '@/components/dashboard/transcriptions/transcriptions-section'

export const instant = false

type DashboardScreenKey =
  | 'practice'
  | 'interview'
  | 'resumes'
  | 'interviews'
  | 'progress'
  | 'transcriptions'

type DashboardScreen = {
  title: string
  description: string
  icon: ReactNode
}

const screens: Record<DashboardScreenKey, DashboardScreen> = {
  practice: {
    title: 'Practice interview',
    description: 'Set up a focused practice session with your resume and job description.',
    icon: <IconMicrophone aria-hidden="true" />,
  },
  interview: {
    title: 'Live interview',
    description: 'Real-time voice and camera practice powered by Ace.',
    icon: <IconMicrophone aria-hidden="true" />,
  },
  resumes: {
    title: 'My resumes',
    description: 'Manage your uploaded resumes or reuse one in a new interview.',
    icon: <IconFileText aria-hidden="true" />,
  },
  interviews: {
    title: 'My interviews',
    description: 'Review your previous practice sessions, JD match, and scores.',
    icon: <IconTimeline aria-hidden="true" />,
  },
  progress: {
    title: 'Progress',
    description: 'Track how much you improved from your last session and JD alignment.',
    icon: <IconChartBar aria-hidden="true" />,
  },
  transcriptions: {
    title: 'Transcriptions',
    description: 'Read full interview conversations, questions, and per-turn feedback.',
    icon: <IconMessageQuestion aria-hidden="true" />,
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

  if (section === 'interview') {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col justify-center p-4 sm:p-6">
        <LiveInterviewRoom />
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
      {section === 'practice' && <PracticeSection />}
      {section === 'interview' && <LiveInterviewRoom />}
      {section === 'resumes' && <ResumesListSection />}
      {section === 'interviews' && <InterviewsSection />}
      {section === 'progress' && <ProgressSection />}
      {section === 'transcriptions' && <TranscriptionsSection />}
    </div>
  )
}
