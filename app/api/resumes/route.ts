import { randomUUID } from 'node:crypto'
import { auth } from '@clerk/nextjs/server'
import { Prisma } from '@/src/generated/prisma/client'
import { processResumePdf } from '@/agent/rag/reusme-chunk'
import { prisma } from '@/lib/db'
import { checkPlanRateLimit, checkRateLimit, userRateLimiter } from '@/lib/rate-limiter'
import { buildResumeStorageKey, uploadsBucket } from '@/lib/storage'
import {
  handleUserRouteError,
  isSameOrigin,
  jsonError,
  noStoreHeaders,
  syncAuthenticatedUser,
} from '@/lib/user'

const MAX_RESUME_BYTES = 5 * 1024 * 1024

async function resolveDbUser(clerkUserId: string) {
  const existing = await prisma.user.findUnique({
    where: { clerkId: clerkUserId },
    select: { id: true, plan: true },
  })
  if (existing) return existing

  const synced = await syncAuthenticatedUser()
  return synced.ok ? { id: synced.user.id, plan: synced.user.plan } : null
}

export async function GET() {
  try {
    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const limit = await checkRateLimit(userRateLimiter, userId)
    if (!limit.allowed) return limit.response

    const dbUser = await resolveDbUser(userId)
    if (!dbUser) return jsonError('User not found', 404)

    const resumes = await prisma.resume.findMany({
      where: { userId: dbUser.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        userId: true,
        fileName: true,
        storageKey: true,
        fileUrl: true,
        fileSize: true,
        structuredJson: true,
        createdAt: true,
      },
    })

    return Response.json({ resumes }, { headers: noStoreHeaders })
  } catch (error) {
    return handleUserRouteError(error, 'fetch resumes')
  }
}

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const dbUser = await resolveDbUser(userId)
    if (!dbUser) return jsonError('User not found', 404)

    const limit = await checkPlanRateLimit('resume', dbUser.plan, userId)
    if (!limit.allowed) return limit.response

    const dbUserId = dbUser.id

    const formData = await request.formData().catch(() => null)
    const file = formData?.get('file')
    if (!(file instanceof File)) {
      return jsonError('A PDF file is required', 400)
    }

    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      return jsonError('Only PDF files are supported', 400)
    }
    if (file.size === 0 || file.size > MAX_RESUME_BYTES) {
      return jsonError('PDF must be between 1 byte and 5 MB', 400)
    }

    console.info('[resumes POST] Starting resume processing', {
      fileName: file.name,
      fileSize: file.size,
      userId: dbUserId,
    })

    const storageKey = buildResumeStorageKey(dbUserId, file.name)
    const fileBuffer = Buffer.from(await file.arrayBuffer())

    const [processed] = await Promise.all([
      processResumePdf(new Blob([fileBuffer], { type: 'application/pdf' })),
      uploadsBucket.upload(storageKey, fileBuffer, {
        contentType: 'application/pdf',
      }),
    ])

    console.info('[resumes POST] Uploaded to Neon Storage & processed AI chunks', {
      storageKey,
      chunkCount: processed.chunks.length,
    })

    const fileUrl = await uploadsBucket.url(storageKey, { expiresIn: 3600 })

    const resume = await prisma.resume.create({
      data: {
        userId: dbUserId,
        fileName: file.name,
        storageKey,
        fileUrl,
        fileSize: file.size,
        mimeType: 'application/pdf',
        rawText: processed.rawText,
        structuredJson: processed.structuredJson as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        userId: true,
        fileName: true,
        storageKey: true,
        fileUrl: true,
        fileSize: true,
        structuredJson: true,
        createdAt: true,
      },
    })

    if (processed.chunks.length > 0) {
      const values = processed.chunks.map((chunk) => {
        const vectorLiteral = `[${chunk.embedding.join(',')}]`
        return Prisma.sql`(${randomUUID()}, ${resume.id}, ${chunk.section}, ${chunk.content}, ${vectorLiteral}::vector(768))`
      })

      await prisma.$executeRaw`
        INSERT INTO "ResumeChunk" ("id", "resumeId", "section", "content", "embedding")
        VALUES ${Prisma.join(values)}
      `
    }

    return Response.json(
      {
        resume,
        chunkCount: processed.chunks.length,
        chunks: processed.chunks.map((chunk, index) => ({
          index,
          section: chunk.section,
          content: chunk.content,
          embeddingDimensions: chunk.embedding.length,
          embeddingPreview: chunk.embedding.slice(0, 6),
        })),
        rawTextPreview: processed.rawText.slice(0, 1200),
      },
      { status: 201, headers: noStoreHeaders },
    )
  } catch (error) {
    return handleUserRouteError(error, 'process resume')
  }
}
