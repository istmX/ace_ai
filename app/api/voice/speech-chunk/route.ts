import { auth } from '@clerk/nextjs/server'
import { embedSpeechChunks } from '@/agent/rag/speech-chunk'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import {
  handleUserRouteError,
  isSameOrigin,
  jsonError,
  noStoreHeaders,
} from '@/lib/user'

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    const body = (await request.json().catch(() => null)) as {
      chunks?: unknown
      resumeId?: string
    } | null

    if (!Array.isArray(body?.chunks)) {
      return jsonError('chunks must be an array of strings', 400)
    }

    const chunks = body.chunks
      .filter((item): item is string => typeof item === 'string')
      .slice(0, 12)

    if (chunks.length === 0) {
      return jsonError('At least one non-empty speech chunk is required', 400)
    }

    const result = await embedSpeechChunks(chunks, body.resumeId)
    return Response.json(result, { headers: noStoreHeaders })
  } catch (error) {
    return handleUserRouteError(error, 'embed speech chunks')
  }
}
