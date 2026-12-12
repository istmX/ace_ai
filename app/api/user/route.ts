import { auth } from '@clerk/nextjs/server'
import { prisma } from '@/lib/db'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import {
  handleUserRouteError,
  isSameOrigin,
  jsonError,
  noStoreHeaders,
  syncAuthenticatedUser,
  userSelect,
} from '@/lib/user'

export async function GET() {
  try {
    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    const existing = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: userSelect,
    })

    if (existing) {
      return Response.json({ user: existing }, { headers: noStoreHeaders })
    }

    // Auto-provision on first authenticated read (e.g. after SSO callback).
    const synced = await syncAuthenticatedUser()
    if (!synced.ok) return synced.response

    return Response.json({ user: synced.user }, { headers: noStoreHeaders })
  } catch (error) {
    return handleUserRouteError(error, 'fetch user')
  }
}

export async function PATCH(request: Request) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return jsonError('Invalid JSON payload', 400)
    }

    if (!body || typeof body !== 'object') {
      return jsonError('Invalid request body', 400)
    }

    const rawName = (body as { name?: unknown }).name
    if (typeof rawName !== 'string') {
      return jsonError('Name must be a string', 400)
    }

    const trimmedName = rawName.trim()
    if (trimmedName.length > 120) {
      return jsonError('Name must be 120 characters or fewer', 400)
    }

    const user = await prisma.user.update({
      where: { clerkId: userId },
      data: { name: trimmedName || null },
      select: userSelect,
    })

    return Response.json({ user }, { headers: noStoreHeaders })
  } catch (error) {
    return handleUserRouteError(error, 'update user')
  }
}
