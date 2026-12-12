import { auth } from '@clerk/nextjs/server'
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages'
import { streamChatWithFallback } from '@/agent/llm'
import {
  INTERVIEW_QUESTION_HINGLISH_SYSTEM_PROMPT,
  INTERVIEW_QUESTION_SYSTEM_PROMPT,
} from '@/agent/prompts'
import { retrieveRelevantChunks } from '@/agent/interviewer/retriever'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'
import { getCachedJson, setCachedJson } from '@/lib/cache'
import {
  DEFAULT_DURATION_MINUTES,
  DEFAULT_QUESTION_COUNT,
  type InterviewLanguage,
} from '@/lib/constants'
import { prisma } from '@/lib/db'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import { handleUserRouteError, isSameOrigin, jsonError } from '@/lib/user'

type TurnMessage = {
  role: 'user' | 'assistant'
  content: string
}

function buildPrioritizedTopics(
  rawTopics: string[],
  targetRole?: string,
  jobDescription?: string,
): string[] {
  const roleText = `${targetRole ?? ''} ${jobDescription ?? ''}`.toLowerCase()
  const keywords = roleText
    .split(/[^a-z0-9+#.]+/)
    .filter((w) => w.length >= 3)

  const scored = rawTopics.map((topic, index) => {
    const lower = topic.toLowerCase()
    let hits = 0
    for (const kw of keywords) {
      if (lower.includes(kw)) hits += 1
    }
    return { topic, hits, index }
  })

  scored.sort((a, b) => b.hits - a.hits || a.index - b.index)

  const roleTopic = targetRole?.trim()
    ? `Role Core (${targetRole.trim()}): architecture, APIs, state & trade-offs`
    : null

  const result = scored.map((s) => s.topic)
  if (roleTopic && !result.includes(roleTopic)) {
    result.splice(Math.min(1, result.length), 0, roleTopic)
  }
  return result
}

async function getResumeTopics(resumeId: string): Promise<string[]> {
  const cacheKey = `ace:resume-topics:${resumeId}`
  const cached = await getCachedJson<string[]>(cacheKey)
  if (cached) return cached

  const resume = await prisma.resume.findUnique({
    where: { id: resumeId },
    select: { structuredJson: true },
  })

  const structured = resume?.structuredJson as ExtractedResumeData | null
  const topics = new Set<string>()

  if (structured) {
    for (const exp of structured.experience ?? []) {
      if (exp.role && exp.company) topics.add(`Experience: ${exp.role} at ${exp.company}`)
    }
    for (const project of structured.projects ?? []) {
      if (project.name) topics.add(`Project: ${project.name}`)
    }
    for (const skill of (structured.skills ?? []).slice(0, 6)) {
      if (skill) topics.add(`Skill: ${skill}`)
    }
    for (const edu of structured.education ?? []) {
      if (edu.degree && edu.institution) topics.add(`Education: ${edu.degree} (${edu.institution})`)
    }
  }

  const list = Array.from(topics)
  await setCachedJson(cacheKey, list, 600)
  return list
}

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    const body = (await request.json().catch(() => null)) as {
      message?: string
      history?: TurnMessage[]
      resumeId?: string
      targetRole?: string
      interviewType?: string
      jobDescription?: string
      questionCount?: number
      durationMinutes?: number
      language?: InterviewLanguage
    } | null

    const message = body?.message?.trim()
    if (!message) return jsonError('message is required', 400)

    const history = body?.history ?? []
    const turnCount = Math.floor(history.length / 2)
    const totalQuestions = Math.max(1, Math.min(20, body?.questionCount ?? DEFAULT_QUESTION_COUNT))
    const durationMinutes = Math.max(1, Math.min(60, body?.durationMinutes ?? DEFAULT_DURATION_MINUTES))
    const language: InterviewLanguage = body?.language === 'hinglish' ? 'hinglish' : 'english'
    const maxTurnsPerTopic = totalQuestions <= 5 ? 1 : 2

    const rawTopics = body?.resumeId ? await getResumeTopics(body.resumeId).catch(() => []) : []
    const topics = buildPrioritizedTopics(rawTopics, body?.targetRole, body?.jobDescription)

    // Rotate topics strictly so Ace covers the role, JD, and full resume instead of one project
    const topicIndex = topics.length > 0 ? Math.floor(turnCount / maxTurnsPerTopic) % topics.length : 0
    const turnWithinTopic = turnCount % maxTurnsPerTopic
    const activeTopic = topics[topicIndex] ?? (body?.targetRole ? `Role: ${body.targetRole}` : null)
    const shouldPivot = topics.length > 1 && turnCount > 0 && turnWithinTopic === 0

    // On topic pivot, retrieve chunks for the NEW topic rather than the old answer
    const retrievalQuery = shouldPivot && activeTopic ? activeTopic : `${body?.targetRole ?? ''} ${message}`
    const resumeChunks = body?.resumeId
      ? await retrieveRelevantChunks(body.resumeId, retrievalQuery, 2).catch(() => [])
      : []

    const sessionBrief = [
      `Target Role: ${body?.targetRole || 'Software Engineer'}`,
      `Interview Type: ${body?.interviewType || 'Technical'}`,
      `Pacing: Question ${Math.min(turnCount + 1, totalQuestions)} of ${totalQuestions} (${durationMinutes}-min session)`,
      body?.jobDescription ? `Job Description:\n${body.jobDescription.slice(0, 1200)}` : '',
    ]
      .filter(Boolean)
      .join('\n')

    const topicDirective = activeTopic
      ? `Topic Control:\n- Topics: ${topics.join(' | ')}\n- Current target topic: ${activeTopic}\n- ${
          shouldPivot
            ? `PIVOT NOW: Switch cleanly to "${activeTopic}". Do NOT ask more questions about the previous project.`
            : 'Ask ONE focused question aligned with the target role and current topic.'
        }`
      : ''

    const resumeContext =
      resumeChunks.length > 0
        ? `Retrieved resume context:\n${resumeChunks.map((c) => c.content).join('\n---\n')}`
        : ''

    const dynamicContext = [sessionBrief, topicDirective, resumeContext]
      .filter(Boolean)
      .join('\n\n')

    const historyMessages = history
      .slice(-8)
      .map((item) =>
        item.role === 'assistant'
          ? new AIMessage(item.content)
          : new HumanMessage(item.content),
      )

    const systemPrompt =
      language === 'hinglish'
        ? INTERVIEW_QUESTION_HINGLISH_SYSTEM_PROMPT
        : INTERVIEW_QUESTION_SYSTEM_PROMPT

    // Keep static systemPrompt first for prefix prompt caching, and pass dynamic context as a HumanMessage
    // so both Groq and Gemini receive the full context with valid message alternation.
    const tokenStream = streamChatWithFallback(
      [
        new SystemMessage(systemPrompt),
        new HumanMessage(`[Session & Resume Context]\n${dynamicContext}`),
        ...historyMessages,
        new HumanMessage(message),
      ],
      { temperature: 0.35 },
    )

    const encoder = new TextEncoder()
    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const text of tokenStream) {
            if (text) {
              controller.enqueue(encoder.encode(text))
            }
          }
          controller.close()
        } catch (err) {
          controller.error(err)
        }
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    return handleUserRouteError(error, 'stream live interview reply')
  }
}
