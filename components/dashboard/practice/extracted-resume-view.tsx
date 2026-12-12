'use client'

import { useState, type ReactNode } from 'react'
import {
  IconBriefcase,
  IconCode,
  IconFileText,
  IconMicrophone,
  IconSchool,
  IconTool,
} from '@tabler/icons-react'
import { DotGridBackdrop } from '@/components/dashboard/practice/dot-grid-backdrop'
import { SkillBadge } from '@/components/dashboard/practice/skill-badge'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'

export type ExtractedResumeData = {
  summary?: string
  skills: string[]
  experience: Array<{
    role: string
    company: string
    period?: string
    highlights: string[]
  }>
  projects: Array<{
    name: string
    description: string
  }>
  education: Array<{
    degree: string
    institution: string
    year?: string
  }>
}

type ExtractedResumeViewProps = {
  file: File
  fileSize?: number | null
  extracted?: ExtractedResumeData | null
  onUploadAnother: () => void
  onStartInterview?: () => void
}

type SectionCard = {
  key: string
  title: string
  icon: ReactNode
  color: string
  content: ReactNode
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return 'PDF'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function ExtractedResumeView({
  file,
  fileSize,
  extracted = null,
  onUploadAnother,
  onStartInterview,
}: ExtractedResumeViewProps) {
  const [headerHovered, setHeaderHovered] = useState(false)

  const skills = extracted?.skills ?? []
  const experience = extracted?.experience ?? []
  const projects = extracted?.projects ?? []
  const education = extracted?.education ?? []

  const cards: SectionCard[] = []

  if (skills.length > 0) {
    cards.push({
      key: 'skills',
      title: 'Skills',
      icon: <IconTool aria-hidden="true" className="size-4" />,
      color: 'var(--brand-primary)',
      content: (
        <div className="mt-4 flex flex-wrap gap-2">
          {skills.map((skill) => (
            <SkillBadge key={skill} skill={skill} />
          ))}
        </div>
      ),
    })
  }

  if (experience.length > 0) {
    cards.push({
      key: 'experience',
      title: 'Experience',
      icon: <IconBriefcase aria-hidden="true" className="size-4" />,
      color: 'var(--status-info)',
      content: (
        <ul className="mt-4 space-y-3">
          {experience.map((item, index) => (
            <li
              key={`${item.company}-${item.role}-${index}`}
              className="border-l-2 border-neutral-200 pl-3"
            >
              <p className="font-display text-sm font-semibold text-neutral-900">
                {item.role} · {item.company}
              </p>
              {item.period && (
                <p className="font-mono text-[11px] text-neutral-500">{item.period}</p>
              )}
              {item.highlights[0] && (
                <p className="mt-1 font-mono text-xs leading-5 text-neutral-700">
                  {item.highlights[0]}
                </p>
              )}
            </li>
          ))}
        </ul>
      ),
    })
  }

  if (projects.length > 0) {
    cards.push({
      key: 'projects',
      title: 'Projects',
      icon: <IconCode aria-hidden="true" className="size-4" />,
      color: 'var(--accent-violet)',
      content: (
        <ul className="mt-4 space-y-3">
          {projects.map((project, index) => (
            <li key={`${project.name}-${index}`}>
              <p className="font-display text-sm font-semibold text-neutral-900">
                {project.name}
              </p>
              <p className="mt-0.5 font-mono text-xs leading-5 text-neutral-700">
                {project.description}
              </p>
            </li>
          ))}
        </ul>
      ),
    })
  }

  if (education.length > 0) {
    cards.push({
      key: 'education',
      title: 'Education',
      icon: <IconSchool aria-hidden="true" className="size-4" />,
      color: 'var(--status-success)',
      content: (
        <ul className="mt-4 space-y-2.5">
          {education.map((edu, index) => (
            <li key={`${edu.institution}-${index}`}>
              <p className="font-display text-sm font-semibold text-neutral-900">
                {edu.degree}
              </p>
              <p className="font-mono text-xs text-neutral-600">
                {edu.institution}
                {edu.year ? ` · ${edu.year}` : ''}
              </p>
            </li>
          ))}
        </ul>
      ),
    })
  }

  return (
    <div className="space-y-6">
      <section
        onMouseEnter={() => setHeaderHovered(true)}
        onMouseLeave={() => setHeaderHovered(false)}
        className="relative overflow-hidden rounded-3xl border border-neutral-200 bg-white p-6 sm:p-8"
      >
        <DotGridBackdrop active={headerHovered} />

        <div className="relative z-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <InlineIcon color="var(--brand-primary)" className="mx-0 size-10 shrink-0 rounded-xl">
              <IconFileText aria-hidden="true" />
            </InlineIcon>
            <div className="min-w-0">
              <h2 className="truncate font-display text-xl font-semibold text-neutral-900">
                {file.name}
              </h2>
              <p className="mt-1 font-mono text-sm text-neutral-700">
                {formatFileSize(fileSize || file.size)} ·{' '}
                {extracted
                  ? 'Resume parsed and chunked for interview questions'
                  : 'PDF uploaded'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onUploadAnother}
            >
              Upload another PDF
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!onStartInterview}
              onClick={onStartInterview}
            >
              <IconMicrophone aria-hidden="true" className="size-4" data-icon="inline-start" />
              Start interview
            </Button>
          </div>
        </div>

        {extracted?.summary && (
          <p className="relative z-10 mt-5 border-t border-neutral-200 pt-4 font-mono text-sm leading-6 text-neutral-700">
            {extracted.summary}
          </p>
        )}
      </section>

      {cards.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {cards.map((card, index) => {
            const isLastOdd = cards.length % 2 === 1 && index === cards.length - 1
            return (
              <section
                key={card.key}
                className={`min-w-0 rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6 ${
                  isLastOdd ? 'sm:col-span-2' : ''
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <InlineIcon color={card.color} className="mx-0 size-7 rounded-lg">
                    {card.icon}
                  </InlineIcon>
                  <h3 className="font-display text-base font-semibold text-neutral-900">
                    {card.title}
                  </h3>
                </div>
                {card.content}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
