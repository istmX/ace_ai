import { auth, currentUser } from '@clerk/nextjs/server'
import { AuthProvider, Prisma } from '@/src/generated/prisma/client'
import { prisma } from '@/lib/db'
export type { AppUser } from '@/types/user'

export const userSelect = {
  id: true,
  clerkId: true,
  email: true,
  name: true,
  imageUrl: true,
  provider: true,
  plan: true,
  creditsBalance: true,
  totalCreditsUsed: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect

export const noStoreHeaders = { 'Cache-Control': 'no-store' }

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: noStoreHeaders })
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true

  try {
    return new URL(origin).origin === new URL(request.url).origin
  } catch {
    return false
  }
}

export function getAuthProvider(provider: string | undefined): AuthProvider {
  switch (provider?.replace(/^oauth_/, '').toLowerCase()) {
    case 'google':
      return AuthProvider.GOOGLE
    case 'github':
      return AuthProvider.GITHUB
    default:
      return AuthProvider.EMAIL
  }
}

function getClerkDisplayName(firstName: string | null, lastName: string | null, username: string | null): string | null {
  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim()
  if (fullName) return fullName
  return username?.trim() || null
}

type SyncResult =
  | { ok: true; user: Prisma.UserGetPayload<{ select: typeof userSelect }> }
  | { ok: false; response: Response }

/**
 * Verifies the active Clerk session and upserts the user record in Neon.
 */
export async function syncAuthenticatedUser(): Promise<SyncResult> {
  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated || !userId) {
    return { ok: false, response: jsonError('Unauthorized', 401) }
  }

  const clerkUser = await currentUser()
  if (!clerkUser || clerkUser.id !== userId) {
    return { ok: false, response: jsonError('Unauthorized', 401) }
  }

  const email = clerkUser.primaryEmailAddress?.emailAddress?.trim()
  if (!email) {
    return { ok: false, response: jsonError('A primary email address is required', 422) }
  }

  const provider = getAuthProvider(clerkUser.externalAccounts[0]?.provider)
  const name = getClerkDisplayName(clerkUser.firstName, clerkUser.lastName, clerkUser.username)
  const imageUrl = clerkUser.imageUrl || null

  const user = await prisma.user.upsert({
    where: { clerkId: userId },
    create: {
      clerkId: userId,
      email,
      name,
      imageUrl,
      provider,
    },
    update: {
      email,
      name,
      imageUrl,
      provider,
    },
    select: userSelect,
  })

  return { ok: true, user }
}

export function handleUserRouteError(error: unknown, action: string): Response {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return jsonError('Account already exists', 409)
    if (error.code === 'P2025') return jsonError('User not found', 404)
    if (['P1001', 'P1002', 'P1017'].includes(error.code)) {
      console.error(`Database unavailable during ${action}`, { code: error.code })
      return jsonError('Database is temporarily unavailable', 503)
    }
  }

  console.error(`Unable to ${action}`, {
    errorName: error instanceof Error ? error.name : 'UnknownError',
    errorMessage: error instanceof Error ? error.message : String(error),
  })
  return jsonError(`Unable to ${action}`, 500)
}
