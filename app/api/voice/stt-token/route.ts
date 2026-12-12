import { auth } from '@clerk/nextjs/server'
import { getElevenLabsClient } from '@/agent/voice/client'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import {
  handleUserRouteError,
  jsonError,
  noStoreHeaders,
} from '@/lib/user'

export async function GET() {
  try {
    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    const client = getElevenLabsClient()
    const tokenResponse = await client.tokens.singleUse.create('realtime_scribe')

    return Response.json(tokenResponse, { headers: noStoreHeaders })
  } catch (error) {
    return handleUserRouteError(error, 'create realtime STT token')
  }
}
