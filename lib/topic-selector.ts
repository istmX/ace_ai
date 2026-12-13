export type ResumeTopicEntry = {
  label: string
  text: string
  kind: 'project' | 'experience' | 'skill' | 'education'
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'are', 'you',
  'your', 'our', 'will', 'have', 'has', 'about', 'using', 'build', 'work',
  'role', 'engineer', 'developer', 'senior', 'junior', 'looking', 'experience',
])

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
}

export function getRoleSeedTopics(targetRole?: string, jobDescription?: string): string[] {
  const combined = `${targetRole ?? ''} ${jobDescription ?? ''}`.toLowerCase()
  if (/\b(design|ui|ux|framer|motion|css|tailwind)\b/.test(combined)) {
    return [
      'Design tokens, Tailwind CSS & visual hierarchy',
      'Component APIs, accessibility & responsive layout',
      'Motion, micro-interactions & rendering performance',
    ]
  }
  if (/\b(frontend|react|next\.?js|client)\b/.test(combined)) {
    return [
      'React state ownership & rendering performance',
      'Next.js SSR, streaming & data fetching',
      'Accessibility, forms & client error recovery',
    ]
  }
  if (/\b(ai|ml|llm|rag|agent|langchain|langgraph)\b/.test(combined)) {
    return [
      'RAG chunking, embeddings & retrieval quality',
      'Agent orchestration, latency & provider fallbacks',
      'LLM evaluations & hallucination guardrails',
    ]
  }
  return [
    `${targetRole?.trim() || 'Core'} architecture & trade-offs`,
    'API design, caching & rate limiting',
    'Database modeling, consistency & failure recovery',
  ]
}

export function buildPrioritizedTopics(
  rawTopics: ResumeTopicEntry[],
  targetRole?: string,
  jobDescription?: string,
  interviewMode: 'duration' | 'questions' = 'duration',
  interviewType?: string,
): string[] {
  const roleSeeds = getRoleSeedTopics(targetRole, jobDescription)

  if (interviewType?.toLowerCase() === 'job role') {
    return roleSeeds
  }

  const keywords = extractKeywords(`${targetRole ?? ''} ${jobDescription ?? ''}`)
  const scopedTopics =
    interviewMode === 'questions'
      ? rawTopics.filter((t) => t.kind !== 'education')
      : rawTopics

  const scored = scopedTopics.map((entry, index) => {
    const haystack = `${entry.label} ${entry.text}`.toLowerCase()
    let hits = 0
    for (const kw of keywords) {
      if (haystack.includes(kw)) hits += 1
    }
    return { entry, hits, index }
  })

  scored.sort((a, b) => b.hits - a.hits || a.index - b.index)

  const hasRoleFilter = keywords.length > 0
  const matching = scored.filter((s) => s.hits > 0)
  const selected =
    hasRoleFilter && matching.length > 0
      ? matching.map((s) => s.entry.label)
      : scored.map((s) => s.entry.label)

  const merged = new Set<string>(selected)
  for (const seed of roleSeeds) {
    merged.add(seed)
  }

  return Array.from(merged)
}
