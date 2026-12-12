import { auth } from '@clerk/nextjs/server'
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages'
import { createChatModel } from '@/agent/llm'
import { INTERVIEW_QUESTION_SYSTEM_PROMPT } from '@/agent/prompts'
import { retrieveRelevantChunks } from '@/agent/interviewer/retriever'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'
import { getCachedJson, setCachedJson } from '@/lib/cache'
import { prisma } from '@/lib/db'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import { handleUserRouteError, isSameOrigin, jsonError } from '@/lib/user'

type TurnMessage = {
  role: 'user' | 'assistant'
  content: string
}

const MAX_TURNS_PER_TOPIC = 2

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
    for (const project of structured.projects ?? []) {
      if (project.name) topics.add(`Project: ${project.name}`)
    }
    for (const exp of structured.experience ?? []) {
      if (exp.role && exp.company) topics.add(`Experience: ${exp.role} at ${exp.company}`)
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
    } | null

    const message = body?.message?.trim()
    if (!message) return jsonError('message is required', 400)

    const history = body?.history ?? []
    const turnCount = Math.floor(history.length / 2)
    const topics = body?.resumeId ? await getResumeTopics(body.resumeId).catch(() => []) : []

    // Rotate topics every MAX_TURNS_PER_TOPIC turns so the whole resume is covered
    const topicIndex = topics.length > 0 ? Math.floor(turnCount / MAX_TURNS_PER_TOPIC) % topics.length : 0
    const turnWithinTopic = turnCount % MAX_TURNS_PER_TOPIC
    const activeTopic = topics[topicIndex] ?? null
    const shouldPivot = topics.length > 1 && turnCount > 0 && turnWithinTopic === 0

    // On topic pivot, retrieve chunks for the NEW topic rather than the old answer
    const retrievalQuery = shouldPivot && activeTopic ? activeTopic : message
    const resumeChunks = body?.resumeId
      ? await retrieveRelevantChunks(body.resumeId, retrievalQuery, 2).catch(() => [])
      : []

    const topicDirective = activeTopic
      ? `\n\nTopic Control:\n- Full resume topics: ${topics.join(' | ')}\n- Current target topic: ${activeTopic}\n- Follow-up depth on current topic: ${turnWithinTopic}/${MAX_TURNS_PER_TOPIC}\n- ${
          shouldPivot
            ? `PIVOT NOW: Acknowledge briefly and switch to asking one focused question about "${activeTopic}". Do NOT ask another question about the previous project.`
            : 'Ask ONE focused follow-up or clarifying question on the current topic.'
        }`
      : ''

    const resumeContext =
      resumeChunks.length > 0
        ? `\n\nRetrieved resume context:\n${resumeChunks.map((c) => c.content).join('\n---\n')}`
        : ''

    const historyMessages = history
      .slice(-8)
      .map((item) =>
        item.role === 'assistant'
          ? new AIMessage(item.content)
          : new HumanMessage(item.content),
      )

    const model = createChatModel({ temperature: 0.35 })
    const stream = await model.stream([
      new SystemMessage(`${INTERVIEW_QUESTION_SYSTEM_PROMPT}${topicDirective}${resumeContext}`),
      ...historyMessages,
      new HumanMessage(message),
    ])

    const encoder = new TextEncoder()
    const readable = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const text =
              typeof chunk.content === 'string' ? chunk.content : ''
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
