'use client'

import type { ReactNode } from 'react'
import {
  IconBrain,
  IconBrandAws,
  IconBrandDocker,
  IconBrandGit,
  IconBrandGithub,
  IconBrandJavascript,
  IconBrandNextjs,
  IconBrandNodejs,
  IconBrandPython,
  IconBrandReact,
  IconBrandTailwind,
  IconBrandTypescript,
  IconCode,
  IconCube,
  IconDatabase,
  IconServer,
  IconWaveSine,
} from '@tabler/icons-react'
import { InlineIcon } from '@/components/ui/inline-icon'

type SkillMeta = {
  icon: ReactNode
  color: string
}

function getSkillMeta(skill: string): SkillMeta {
  const s = skill.toLowerCase()

  if (s.includes('typescript') || s === 'ts') {
    return { icon: <IconBrandTypescript className="size-3.5" aria-hidden="true" />, color: 'var(--brand-primary)' }
  }
  if (s.includes('javascript') || s === 'js') {
    return { icon: <IconBrandJavascript className="size-3.5" aria-hidden="true" />, color: 'var(--status-warning)' }
  }
  if (s.includes('next')) {
    return { icon: <IconBrandNextjs className="size-3.5" aria-hidden="true" />, color: 'var(--palette-neutral-800)' }
  }
  if (s.includes('react')) {
    return { icon: <IconBrandReact className="size-3.5" aria-hidden="true" />, color: 'var(--status-info)' }
  }
  if (s.includes('node')) {
    return { icon: <IconBrandNodejs className="size-3.5" aria-hidden="true" />, color: 'var(--status-success)' }
  }
  if (s.includes('python')) {
    return { icon: <IconBrandPython className="size-3.5" aria-hidden="true" />, color: 'var(--status-info)' }
  }
  if (s.includes('tailwind')) {
    return { icon: <IconBrandTailwind className="size-3.5" aria-hidden="true" />, color: 'var(--status-info)' }
  }
  if (s.includes('docker')) {
    return { icon: <IconBrandDocker className="size-3.5" aria-hidden="true" />, color: 'var(--brand-primary)' }
  }
  if (s.includes('github')) {
    return { icon: <IconBrandGithub className="size-3.5" aria-hidden="true" />, color: 'var(--palette-neutral-800)' }
  }
  if (s.includes('git')) {
    return { icon: <IconBrandGit className="size-3.5" aria-hidden="true" />, color: 'var(--status-warning)' }
  }
  if (s.includes('aws')) {
    return { icon: <IconBrandAws className="size-3.5" aria-hidden="true" />, color: 'var(--status-warning)' }
  }
  if (s.includes('postgres') || s.includes('pgvector') || s.includes('sql') || s.includes('redis') || s.includes('neon')) {
    return { icon: <IconDatabase className="size-3.5" aria-hidden="true" />, color: 'var(--brand-primary)' }
  }
  if (s.includes('webgl') || s.includes('glsl') || s.includes('three')) {
    return { icon: <IconCube className="size-3.5" aria-hidden="true" />, color: 'var(--accent-violet)' }
  }
  if (s.includes('lang') || s.includes('ai') || s.includes('gemini') || s.includes('groq')) {
    return { icon: <IconBrain className="size-3.5" aria-hidden="true" />, color: 'var(--accent-violet)' }
  }
  if (s.includes('elevenlabs') || s.includes('voice') || s.includes('audio')) {
    return { icon: <IconWaveSine className="size-3.5" aria-hidden="true" />, color: 'var(--accent-rose)' }
  }
  if (s.includes('api') || s.includes('backend') || s.includes('websocket')) {
    return { icon: <IconServer className="size-3.5" aria-hidden="true" />, color: 'var(--status-success)' }
  }

  return { icon: <IconCode className="size-3.5" aria-hidden="true" />, color: 'var(--brand-primary)' }
}

type SkillBadgeProps = {
  skill: string
  matched?: boolean
}

export function SkillBadge({ skill, matched = false }: SkillBadgeProps) {
  const { icon, color } = getSkillMeta(skill)

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 font-mono text-xs transition-colors ${
        matched
          ? 'border-brand/35 bg-brand/[0.06] font-medium text-brand'
          : 'border-neutral-200 bg-neutral-50/90 text-neutral-800'
      }`}
    >
      <InlineIcon color={color} className="mx-0 size-5 shrink-0 rounded-md">
        {icon}
      </InlineIcon>
      <span>{skill}</span>
    </span>
  )
}
