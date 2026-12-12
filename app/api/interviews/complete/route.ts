import { auth } from '@clerk/nextjs/server'
import { HumanMessage, SystemMessage } from '@langchain/core/messages'
import { z } from 'zod'
import { InterviewStatus, InterviewType, Speaker } from '@/src/generated/prisma/client'
import { invokeStructuredWithFallback } from '@/agent/llm'
import { INTERVIEW_REPORT_SYSTEM_PROMPT } from '@/agent/prompts'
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

const reportSchema = z.object({
  overallScore: z.number().min(0).max(100),
  strengths: z.array(z.string()),
  areasOfImprovement: z.array(z.string()),
  topicSummary: z.string(),
  correctAnswersCount: z.number().int().min(0),
})

type IncomingTurn = {
  speaker: 'Ace' | 'You'
  text: string
}

function mapInterviewType(label?: string): InterviewType {
  const normalized = (label ?? '').toLowerCase()
  if (normalized.includes('hybrid')) return InterviewType.RESUME_AND_JD_HYBRID
  if (normalized.includes('job role')) return InterviewType.JOB_ROLE_BASED
  if (normalized.includes('system design')) return InterviewType.SYSTEM_DESIGN
  if (normalized.includes('behavioral')) return InterviewType.BEHAVIORAL
  return InterviewType.RESUME_BASED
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
      resumeId?: string | null
      targetRole?: string
      interviewType?: string
      jobDescription?: string
      durationSeconds?: number
      totalQuestions?: number
      turns?: IncomingTurn[]
    } | null

    const turns = (body?.turns ?? []).filter((t) => t.text.trim().length > 0)
    const candidateTurns = turns.filter((t) => t.speaker === 'You')
    const targetRole = body?.targetRole?.trim() || 'Software Engineer'
    const totalQuestions = Math.max(1, body?.totalQuestions ?? DEFAULT_QUESTION_COUNT)

    // Verify resume belongs to user if provided
    let validResumeId: string | null = null
    if (body?.resumeId) {
      const resume = await prisma.resume.findFirst({
        where: { id: body.resumeId, userId: dbUser.id },
        select: { id: true },
      })
      validResumeId = resume?.id ?? null
    }

    const creditCharge = await consumeUserCredits(dbUser.id, INTERVIEW_SESSION_CREDIT_COST)

    let report: z.infer<typeof reportSchema>
    if (candidateTurns.length === 0) {
      report = {
        overallScore: 0,
        strengths: ['Joined the session and reviewed the opening prompt.'],
        areasOfImprovement: [
          'Provide spoken or typed answers before ending so Ace can evaluate your technical depth.',
        ],
        topicSummary: `Session ended early before any candidate responses for ${targetRole}.`,
        correctAnswersCount: 0,
      }
    } else {
      const transcriptText = turns
        .map((t) => `${t.speaker}: ${t.text}`)
        .join('\n')

      report = await invokeStructuredWithFallback(
        reportSchema,
        [
          new SystemMessage(INTERVIEW_REPORT_SYSTEM_PROMPT),
          new HumanMessage(
            [
              `Target Role: ${targetRole}`,
              `Interview Type: ${body?.interviewType ?? 'Technical'}`,
              body?.jobDescription ? `Job Description: ${body.jobDescription.slice(0, 800)}` : '',
              `Duration: ${Math.round((body?.durationSeconds ?? 0) / 60)} min`,
              `Transcript:\n${transcriptText}`,
            ]
              .filter(Boolean)
              .join('\n\n'),
          ),
        ],
        { temperature: 0 },
      )
    }

    const clampedScore = Math.max(0, Math.min(100, Math.round(report.overallScore)))
    const correctCount = Math.max(
      0,
      Math.min(candidateTurns.length, Math.round(report.correctAnswersCount)),
    )

    const interview = await prisma.interview.create({
      data: {
        userId: dbUser.id,
        resumeId: validResumeId,
        type: mapInterviewType(body?.interviewType),
        targetRole,
        jobDesc: body?.jobDescription?.trim() || null,
        status: InterviewStatus.COMPLETED,
        totalQuestions,
        correctAnswersCount: correctCount,
        overallScore: clampedScore,
        strengths: report.strengths,
        areasOfImprovement: report.areasOfImprovement,
        topicSummary: { summary: report.topicSummary },
        completedAt: new Date(),
        turns: {
          create: turns.map((t, index) => ({
            turnIndex: index,
            speaker: t.speaker === 'Ace' ? Speaker.AI : Speaker.CANDIDATE,
            transcript: t.text.trim(),
            isCorrect: t.speaker === 'You' && index <= correctCount * 2 ? true : undefined,
          })),
        },
      },
      select: {
        id: true,
        overallScore: true,
        totalQuestions: true,
        correctAnswersCount: true,
        strengths: true,
        areasOfImprovement: true,
        topicSummary: true,
        completedAt: true,
      },
    })

    return Response.json(
      {
        interview,
        report: {
          overallScore: clampedScore,
          strengths: report.strengths,
          areasOfImprovement: report.areasOfImprovement,
          topicSummary: report.topicSummary,
          correctAnswersCount: correctCount,
          totalQuestions,
        },
        creditsCharged: creditCharge.ok ? INTERVIEW_SESSION_CREDIT_COST : 0,
        creditsBalance: creditCharge.creditsBalance,
      },
      { status: 201, headers: noStoreHeaders },
    )
  } catch (error) {
    return handleUserRouteError(error, 'complete interview')
  }
}
