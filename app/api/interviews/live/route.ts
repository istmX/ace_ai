import { auth } from '@clerk/nextjs/server'
import { AIMessage, HumanMessage } from '@langchain/core/messages'
import { streamChatWithFallback } from '@/agent/llm'
import {
  INTERVIEW_QUESTION_BASED_HINGLISH_SYSTEM_PROMPT,
  INTERVIEW_QUESTION_BASED_SYSTEM_PROMPT,
  INTERVIEW_QUESTION_HINGLISH_SYSTEM_PROMPT,
  INTERVIEW_QUESTION_SYSTEM_PROMPT,
  liveInterviewPromptTemplate,
  openingInterviewPromptTemplate,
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
  interviewMode: 'duration' | 'questions' = 'duration',
): string[] {
  const roleText = `${targetRole ?? ''} ${jobDescription ?? ''}`.toLowerCase()
  const keywords = roleText
    .split(/[^a-z0-9+#.]+/)
    .filter((w) => w.length >= 3)

  // In question-based mode, focus strictly on projects, experience, and technical skills (skip education trivia)
  const scopedTopics =
    interviewMode === 'questions'
      ? rawTopics.filter((t) => !t.startsWith('Education:'))
      : rawTopics

  const scored = scopedTopics.map((topic, index) => {
    const lower = topic.toLowerCase()
    let hits = 0
    for (const kw of keywords) {
      if (lower.includes(kw)) hits += 1
    }
    const projectBoost = interviewMode === 'questions' && topic.startsWith('Project:') ? 1 : 0
    return { topic, hits: hits + projectBoost, index }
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
      isOpening?: boolean
      history?: TurnMessage[]
      resumeId?: string
      targetRole?: string
      interviewType?: string
      jobDescription?: string
      interviewMode?: 'duration' | 'questions'
      questionCount?: number
      durationMinutes?: number
      language?: InterviewLanguage
    } | null

    const isOpening = Boolean(body?.isOpening)
    const message = body?.message?.trim()
    if (!isOpening && !message) return jsonError('message is required', 400)

    const history = body?.history ?? []
    const turnCount = Math.floor(history.length / 2)
    const interviewMode = body?.interviewMode === 'questions' ? 'questions' : 'duration'
    const totalQuestions = Math.max(1, Math.min(20, body?.questionCount ?? DEFAULT_QUESTION_COUNT))
    const durationMinutes = Math.max(1, Math.min(60, body?.durationMinutes ?? DEFAULT_DURATION_MINUTES))
    const language: InterviewLanguage = body?.language === 'hinglish' ? 'hinglish' : 'english'
    const maxTurnsPerTopic = interviewMode === 'questions' ? 1 : totalQuestions <= 5 ? 1 : 2

    const systemPrompt =
      interviewMode === 'questions'
        ? language === 'hinglish'
          ? INTERVIEW_QUESTION_BASED_HINGLISH_SYSTEM_PROMPT
          : INTERVIEW_QUESTION_BASED_SYSTEM_PROMPT
        : language === 'hinglish'
          ? INTERVIEW_QUESTION_HINGLISH_SYSTEM_PROMPT
          : INTERVIEW_QUESTION_SYSTEM_PROMPT

    let promptMessages

    if (isOpening) {
      let firstChunkText = ''
      if (body?.resumeId) {
        const [firstChunk, resumeRow] = await Promise.all([
          prisma.resumeChunk
            .findFirst({
              where: { resumeId: body.resumeId },
              orderBy: { id: 'asc' },
              select: { content: true },
            })
            .catch(() => null),
          prisma.resume
            .findUnique({
              where: { id: body.resumeId },
              select: { rawText: true },
            })
            .catch(() => null),
        ])
        firstChunkText = firstChunk?.content || resumeRow?.rawText?.slice(0, 600) || ''
      }

      const openingContext = [
        `Target Role: ${body?.targetRole || 'Software Engineer'}`,
        `Interview Type: ${body?.interviewType || 'Technical'}`,
        `Session: ${totalQuestions} questions, ${durationMinutes} minutes`,
        body?.jobDescription ? `Job Description:\n${body.jobDescription.slice(0, 800)}` : '',
        firstChunkText ? `Resume Top Section / First Chunk:\n${firstChunkText}` : '',
        `Instruction: Welcome the candidate warmly by their actual name from the resume snippet (do NOT invent a name if missing, and NEVER say "Thanks for applying" since this is a practice interview). Mention the ${body?.targetRole || 'Software Engineer'} role and invite them to introduce themselves and share a quick overview of their background first.`,
      ]
        .filter(Boolean)
        .join('\n\n')

      promptMessages = await openingInterviewPromptTemplate.formatMessages({
        systemPrompt,
        openingContext,
      })
    } else {
      const candidateUnsure =
        /\b(don'?t know|do not know|no idea|not sure|skip|haven'?t worked|never used|can'?t recall)\b/i.test(
          message ?? '',
        )
      const rawTopics = body?.resumeId ? await getResumeTopics(body.resumeId).catch(() => []) : []
      const topics = buildPrioritizedTopics(
        rawTopics,
        body?.targetRole,
        body?.jobDescription,
        interviewMode,
      )

      // Rotate topics strictly so Ace covers the role, JD, and full resume; advance immediately if candidate is unsure
      const baseTopicIndex =
        topics.length > 0 ? Math.floor(turnCount / maxTurnsPerTopic) % topics.length : 0
      const topicIndex =
        topics.length > 1 && candidateUnsure
          ? (baseTopicIndex + 1) % topics.length
          : baseTopicIndex
      const turnWithinTopic = turnCount % maxTurnsPerTopic
      const rawActiveTopic =
        topics[topicIndex] ?? (body?.targetRole ? `${body.targetRole}` : null)
      const activeTopic = rawActiveTopic
        ? rawActiveTopic.replace(/^(Project|Experience|Skill|Education):\s*/i, '')
        : null
      const cleanTopics = topics.map((t) =>
        t.replace(/^(Project|Experience|Skill|Education):\s*/i, ''),
      )
      const shouldPivot =
        topics.length > 1 && (candidateUnsure || (turnCount > 0 && turnWithinTopic === 0))

      // Always include targetRole + JD keywords so RAG retrieves role-relevant parts of each project
      const jdSnippet = (body?.jobDescription ?? '').slice(0, 180)
      const retrievalQuery =
        shouldPivot && activeTopic
          ? `${body?.targetRole ?? ''} ${activeTopic} ${jdSnippet}`.trim()
          : `${body?.targetRole ?? ''} ${jdSnippet} ${message}`.trim()
      const chunkLimit = interviewMode === 'questions' ? 1 : 2
      const resumeChunks = body?.resumeId
        ? await retrieveRelevantChunks(body.resumeId, retrievalQuery, chunkLimit).catch(() => [])
        : []

      // Keep sessionBrief static across turns for 2-layer prefix prompt caching
      const sessionBrief = [
        `Target Role: ${body?.targetRole || 'Software Engineer'}`,
        `Interview Type: ${body?.interviewType || 'Technical'}`,
        `Mode: ${interviewMode === 'questions' ? `Question-based (${totalQuestions} questions)` : `Duration-based (${durationMinutes} min)`}`,
        'Stage: Introduction is COMPLETE after Turn 0. Do NOT re-greet or ask for another introduction.',
        body?.jobDescription ? `Job Description:\n${body.jobDescription.slice(0, 1200)}` : '',
      ]
        .filter(Boolean)
        .join('\n')

      const isFinalQuestionComplete =
        interviewMode === 'questions' && turnCount >= totalQuestions

      const pacingLine = isFinalQuestionComplete
        ? `CLOSING TURN: All ${totalQuestions} questions are complete. Thank the candidate warmly in 1-2 short sentences, highlight one genuine strength from their session, and wrap up WITHOUT asking another question.`
        : interviewMode === 'questions'
          ? `Current Turn: Question ${Math.min(turnCount + 1, totalQuestions)} of ${totalQuestions}`
          : `Current Turn: ${turnCount + 1} (${durationMinutes}-min session)`

      const empathyDirective = candidateUnsure
        ? `EMPATHY & RESONANCE REQUIRED: The candidate just said they don't know or are unfamiliar with that topic. React warmly in 1 short sentence, do NOT ask another question about that topic, and move smoothly to "${activeTopic ?? 'their core background'}".`
        : ''

      const topicDirective = activeTopic
        ? `Topic Control:\n- Topics: ${cleanTopics.join(' | ')}\n- Current target topic: ${activeTopic}\n- ${
            shouldPivot
              ? `PIVOT NOW: Switch cleanly to "${activeTopic}" and ask a question strictly relevant to "${body?.targetRole || 'the target role'}" and the Job Description. Do NOT ask more questions about the previous topic.`
              : `Acknowledge their answer briefly, then ask ONE focused question on "${activeTopic}" strictly relevant to "${body?.targetRole || 'the target role'}" and the Job Description.`
          }`
        : ''

      const resumeContext =
        resumeChunks.length > 0
          ? `Retrieved resume context:\n${resumeChunks.map((c) => c.content).join('\n---\n')}`
          : ''

      const turnContext = [pacingLine, empathyDirective, topicDirective, resumeContext]
        .filter(Boolean)
        .join('\n\n')

      const historyMessages = history
        .slice(-8)
        .map((item) =>
          item.role === 'assistant'
            ? new AIMessage(item.content)
            : new HumanMessage(item.content),
        )

      promptMessages = await liveInterviewPromptTemplate.formatMessages({
        systemPrompt,
        sessionBrief,
        history: historyMessages,
        turnContext,
        input: message!,
      })
    }

    const tokenStream = streamChatWithFallback(promptMessages, {
      temperature: 0.35,
      groqModel: interviewMode === 'questions' ? 'openai/gpt-oss-20b' : undefined,
    })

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
