'use client'

import { useState } from 'react'
import { IconMessageDots } from '@tabler/icons-react'
import { InlineIcon } from '@/components/ui/inline-icon'

type TranscriptTurn = {
  speaker: 'Ace (Sarah)' | 'You'
  text: string
  feedback?: string
}

type TranscriptSession = {
  id: string
  title: string
  date: string
  turns: TranscriptTurn[]
}

const DEMO_TRANSCRIPTS: TranscriptSession[] = [
  {
    id: 'tr-1',
    title: 'Full-Stack AI Engineer · Resume + JD Hybrid',
    date: 'Dec 12, 2026',
    turns: [
      {
        speaker: 'Ace (Sarah)',
        text: 'Hi Aryan, I saw your work on istmX UI and Ace AI. Walk me through how you structured the source-first CLI distribution.',
      },
      {
        speaker: 'You',
        text: 'I used a source-first model where the CLI copies component and shader files directly into the user codebase and checks existing dependencies before installing.',
        feedback: 'Clear explanation of distribution trade-offs and dependency checks.',
      },
      {
        speaker: 'Ace (Sarah)',
        text: 'Shifting to Ace AI, how did you reduce voice-to-AI latency during live interviews?',
      },
      {
        speaker: 'You',
        text: 'We stream microphone audio directly to ElevenLabs Scribe v3 Live, strip fillers, pre-embed speech chunks, and stream Groq tokens back to Sarah TTS.',
        feedback: 'Strong end-to-end systems reasoning.',
      },
    ],
  },
  {
    id: 'tr-2',
    title: 'Frontend Systems Engineer · System Design',
    date: 'Dec 10, 2026',
    turns: [
      {
        speaker: 'Ace (Sarah)',
        text: 'How do you prevent layout shift and maintain 60fps when animating interactive modals?',
      },
      {
        speaker: 'You',
        text: 'Animate only transform and opacity on GPU-composited layers and keep scroll contained inside overlays.',
        feedback: 'Good answer; next time mention reduced-motion handling as well.',
      },
    ],
  },
]

export function TranscriptionsSection() {
  const [selectedId, setSelectedId] = useState(DEMO_TRANSCRIPTS[0]!.id)
  const active = DEMO_TRANSCRIPTS.find((s) => s.id === selectedId) ?? DEMO_TRANSCRIPTS[0]!

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <aside className="space-y-2.5 lg:col-span-4">
        {DEMO_TRANSCRIPTS.map((session) => {
          const isSelected = session.id === active.id
          return (
            <button
              key={session.id}
              type="button"
              onClick={() => setSelectedId(session.id)}
              className={`flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition-colors ${
                isSelected
                  ? 'border-brand bg-brand/[0.04]'
                  : 'border-neutral-200 bg-white hover:bg-neutral-50'
              }`}
            >
              <InlineIcon
                color={isSelected ? 'var(--brand-primary)' : 'var(--palette-neutral-600)'}
                className="mx-0 size-8 shrink-0 rounded-lg"
              >
                <IconMessageDots aria-hidden="true" className="size-4" />
              </InlineIcon>
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-neutral-900">
                  {session.title}
                </p>
                <p className="mt-1 font-mono text-xs text-neutral-500">
                  {session.date} · {session.turns.length} turns
                </p>
              </div>
            </button>
          )
        })}
      </aside>

      <section className="space-y-3 rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 lg:col-span-8">
        <header className="border-b border-neutral-200 pb-4">
          <h2 className="font-display text-lg font-semibold text-neutral-900">
            {active.title}
          </h2>
          <p className="mt-1 font-mono text-xs text-neutral-500">{active.date}</p>
        </header>

        <div className="space-y-3">
          {active.turns.map((turn, index) => (
            <article
              key={`${active.id}-${index}`}
              className={`rounded-2xl border p-4 ${
                turn.speaker === 'You'
                  ? 'border-neutral-200 bg-neutral-50/70'
                  : 'border-brand/20 bg-brand/[0.04]'
              }`}
            >
              <p className="font-mono text-[11px] font-semibold text-neutral-500">
                {turn.speaker}
              </p>
              <p className="mt-1 font-mono text-xs leading-6 text-neutral-900">
                {turn.text}
              </p>
              {turn.feedback && (
                <p className="mt-2 border-t border-neutral-200/80 pt-2 font-mono text-[11px] text-emerald-700">
                  Feedback: {turn.feedback}
                </p>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
