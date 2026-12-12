import { auth } from '@clerk/nextjs/server'
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages'
import { createChatModel } from '@/agent/llm'
import { INTERVIEW_QUESTION_SYSTEM_PROMPT } from '@/agent/prompts'
import { retrieveRelevantChunks } from '@/agent/interviewer/retriever'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import { handleUserRouteError, isSameOrigin, jsonError } from '@/lib/user'

type TurnMessage = {
  role: 'user' | 'assistant'
  content: string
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

    const resumeChunks = body?.resumeId
      ? await retrieveRelevantChunks(body.resumeId, message, 2).catch(() => [])
      : []

    const resumeContext =
      resumeChunks.length > 0
        ? `\n\nRetrieved resume context:\n${resumeChunks.map((c) => c.content).join('\n---\n')}`
        : ''

    const historyMessages = (body?.history ?? [])
      .slice(-8)
      .map((item) =>
        item.role === 'assistant'
          ? new AIMessage(item.content)
          : new HumanMessage(item.content),
      )

    const model = createChatModel({ temperature: 0.35 })
    const stream = await model.stream([
      new SystemMessage(`${INTERVIEW_QUESTION_SYSTEM_PROMPT}${resumeContext}`),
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
