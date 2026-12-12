import { auth } from '@clerk/nextjs/server'
import { authRateLimiter, checkRateLimit } from '@/lib/rate-limiter'
import {
  handleUserRouteError,
  isSameOrigin,
  jsonError,
  noStoreHeaders,
  syncAuthenticatedUser,
} from '@/lib/user'

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(authRateLimiter, userId)
    if (!limit.allowed) return limit.response

    const result = await syncAuthenticatedUser()
    if (!result.ok) return result.response

    return Response.json(
      { userId: result.user.id, user: result.user },
      { headers: noStoreHeaders },
    )
  } catch (error) {
    return handleUserRouteError(error, 'register user')
  }
}
