import { auth } from '@clerk/nextjs/server'
import { InterviewStatus, InterviewType } from '@/src/generated/prisma/client'
import { getCachedJson, setCachedJson } from '@/lib/cache'
import { DEFAULT_QUESTION_COUNT, INTERVIEW_SESSION_CREDIT_COST } from '@/lib/constants'
import { consumeUserCredits } from '@/lib/credits'
import { prisma } from '@/lib/db'
import { checkPlanRateLimit } from '@/lib/rate-limiter'
import {
  handleUserRouteError,
  isSameOrigin,
  jsonError,
  noStoreHeaders,
  syncAuthenticatedUser,
} from '@/lib/user'

function mapInterviewType(label?: string): InterviewType {
  const normalized = (label ?? '').toLowerCase()
  if (normalized.includes('hybrid')) return InterviewType.RESUME_AND_JD_HYBRID
  if (normalized.includes('job role')) return InterviewType.JOB_ROLE_BASED
  if (normalized.includes('system design')) return InterviewType.SYSTEM_DESIGN
  if (normalized.includes('behavioral')) return InterviewType.BEHAVIORAL
  return InterviewType.RESUME_BASED
}

type IdempotentStartRecord = {
  interviewId: string
  creditsBalance: number
}

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    let dbUser = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: { id: true, plan: true, creditsBalance: true },
    })
    if (!dbUser) {
      const synced = await syncAuthenticatedUser()
      if (!synced.ok) return synced.response
      dbUser = {
        id: synced.user.id,
        plan: synced.user.plan,
        creditsBalance: synced.user.creditsBalance,
      }
    }

    const limit = await checkPlanRateLimit('interview', dbUser.plan, userId)
    if (!limit.allowed) return limit.response

    const body = (await request.json().catch(() => null)) as {
      sessionId?: string
      resumeId?: string | null
      targetRole?: string
      interviewType?: string
      jobDescription?: string
      interviewMode?: 'duration' | 'questions'
      questionCount?: number
    } | null

    const sessionId = body?.sessionId?.trim()
    if (!sessionId) {
      return jsonError('sessionId is required for idempotent start', 400)
    }

    const idempotencyKey = `ace:idempotency:interview-start:${dbUser.id}:${sessionId}`
    const existing = await getCachedJson<IdempotentStartRecord>(idempotencyKey)
    if (existing) {
      return Response.json(
        {
          interviewId: existing.interviewId,
          creditsCharged: 0,
          creditsBalance: existing.creditsBalance,
          alreadyStarted: true,
        },
        { status: 200, headers: noStoreHeaders },
      )
    }

    let validResumeId: string | null = null
    if (body?.resumeId) {
      const resume = await prisma.resume.findFirst({
        where: { id: body.resumeId, userId: dbUser.id },
        select: { id: true },
      })
      validResumeId = resume?.id ?? null
    }

    const creditCharge = await consumeUserCredits(dbUser.id, INTERVIEW_SESSION_CREDIT_COST)
    if (!creditCharge.ok) {
      return jsonError(
        `Insufficient credits (${INTERVIEW_SESSION_CREDIT_COST} required to start an interview)`,
        402,
      )
    }

    const targetRole = body?.targetRole?.trim() || 'Software Engineer'
    const totalQuestions =
      body?.interviewMode === 'questions'
        ? Math.max(1, body.questionCount ?? DEFAULT_QUESTION_COUNT)
        : 0

    const interview = await prisma.interview.create({
      data: {
        userId: dbUser.id,
        resumeId: validResumeId,
        type: mapInterviewType(body?.interviewType),
        targetRole,
        jobDesc: body?.jobDescription?.trim() || null,
        status: InterviewStatus.IN_PROGRESS,
        totalQuestions,
      },
      select: { id: true },
    })

    await setCachedJson(
      idempotencyKey,
      {
        interviewId: interview.id,
        creditsBalance: creditCharge.creditsBalance,
      } satisfies IdempotentStartRecord,
      86400,
    )

    return Response.json(
      {
        interviewId: interview.id,
        creditsCharged: INTERVIEW_SESSION_CREDIT_COST,
        creditsBalance: creditCharge.creditsBalance,
        alreadyStarted: false,
      },
      { status: 201, headers: noStoreHeaders },
    )
  } catch (error) {
    return handleUserRouteError(error, 'start interview')
  }
}
