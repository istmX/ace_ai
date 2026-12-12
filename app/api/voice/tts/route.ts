import { auth } from '@clerk/nextjs/server'
import { synthesizeSpeech } from '@/agent/voice/tts'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import { handleUserRouteError, isSameOrigin, jsonError } from '@/lib/user'

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    const body = (await request.json().catch(() => null)) as {
      text?: string
      voiceId?: string
    } | null

    const text = body?.text?.trim()
    if (!text) return jsonError('text is required', 400)
    if (text.length > 2500) return jsonError('text must be 2500 characters or fewer', 400)

    const audioStream = await synthesizeSpeech(text, {
      voiceId: body?.voiceId,
    })

    return new Response(audioStream, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    return handleUserRouteError(error, 'synthesize speech')
  }
}
