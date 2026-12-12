import { auth } from '@clerk/nextjs/server'
import { prisma } from '@/lib/db'
import { checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import { uploadsBucket } from '@/lib/storage'
import {
  handleUserRouteError,
  isSameOrigin,
  jsonError,
  noStoreHeaders,
} from '@/lib/user'

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    const { id } = await context.params
    const dbUser = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: { id: true },
    })
    if (!dbUser) return jsonError('User not found', 404)

    const resume = await prisma.resume.findFirst({
      where: { id, userId: dbUser.id },
      select: { id: true, storageKey: true },
    })
    if (!resume) return jsonError('Resume not found', 404)

    await Promise.all([
      prisma.resume.delete({ where: { id: resume.id } }),
      resume.storageKey
        ? uploadsBucket.delete(resume.storageKey).catch(() => {})
        : Promise.resolve(),
    ])

    return Response.json({ deletedId: resume.id }, { headers: noStoreHeaders })
  } catch (error) {
    return handleUserRouteError(error, 'delete resume')
  }
}
