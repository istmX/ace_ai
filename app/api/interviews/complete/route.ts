import { auth } from '@clerk/nextjs/server'
import { HumanMessage, SystemMessage } from '@langchain/core/messages'
import { z } from 'zod'
import { InterviewStatus, InterviewType, Speaker } from '@/src/generated/prisma/client'
import { invokeStructuredWithFallback } from '@/agent/llm'
import { INTERVIEW_REPORT_SYSTEM_PROMPT } from '@/agent/prompts'
import { DEFAULT_QUESTION_COUNT } from '@/lib/constants'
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
      interviewId?: string | null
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
    const totalQuestions = Math.max(
      1,
      candidateTurns.length,
      body?.totalQuestions ?? DEFAULT_QUESTION_COUNT,
    )

    // Verify resume belongs to user if provided
    let validResumeId: string | null = null
    if (body?.resumeId) {
      const resume = await prisma.resume.findFirst({
        where: { id: body.resumeId, userId: dbUser.id },
        select: { id: true },
      })
      validResumeId = resume?.id ?? null
    }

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

      try {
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
      } catch (err) {
        console.warn('[complete] All LLM providers failed for report, using deterministic summary:', err)
        const avgWords = Math.round(
          candidateTurns.reduce((sum, t) => sum + t.text.split(/\s+/).length, 0) /
            candidateTurns.length,
        )
        report = {
          overallScore: Math.min(82, Math.max(45, 45 + candidateTurns.length * 6)),
          strengths: [
            `Completed ${candidateTurns.length} interview responses for ${targetRole}.`,
            avgWords >= 25
              ? 'Provided detailed, multi-sentence explanations during the session.'
              : 'Responded concisely to live prompts.',
          ],
          areasOfImprovement: [
            'AI scoring was temporarily rate-limited; review your full transcript for self-evaluation.',
          ],
          topicSummary: `Completed ${candidateTurns.length} turns for ${targetRole} (${Math.round((body?.durationSeconds ?? 0) / 60)} min).`,
          correctAnswersCount: Math.max(1, Math.floor(candidateTurns.length * 0.7)),
        }
      }
    }

    const clampedScore = Math.max(0, Math.min(100, Math.round(report.overallScore)))
    const correctCount = Math.max(
      0,
      Math.min(totalQuestions, candidateTurns.length, Math.round(report.correctAnswersCount)),
    )

    // Pick the most substantive candidate turn (longest technical explanation) as strongest
    let strongestCandidateTurnIndex = -1
    let maxTurnWords = 0
    for (let i = 0; i < turns.length; i += 1) {
      if (turns[i]?.speaker === 'You') {
        const words = turns[i]!.text.trim().split(/\s+/).length
        if (words > maxTurnWords) {
          maxTurnWords = words
          strongestCandidateTurnIndex = i
        }
      }
    }

    const turnCreateData = turns.map((t, index) => ({
      turnIndex: index,
      speaker: t.speaker === 'Ace' ? Speaker.AI : Speaker.CANDIDATE,
      transcript: t.text.trim(),
      isCorrect:
        t.speaker === 'You' && correctCount > 0 && index === strongestCandidateTurnIndex
          ? true
          : undefined,
      turnFeedback:
        t.speaker === 'You' && correctCount > 0 && index === strongestCandidateTurnIndex
          ? (report.strengths[0] ?? 'Strong, detailed technical explanation.')
          : undefined,
    }))

    const existingInterview = body?.interviewId
      ? await prisma.interview.findFirst({
          where: { id: body.interviewId, userId: dbUser.id },
          select: { id: true },
        })
      : null

    const interview = existingInterview
      ? await prisma.interview.update({
          where: { id: existingInterview.id },
          data: {
            status: InterviewStatus.COMPLETED,
            totalQuestions,
            correctAnswersCount: correctCount,
            overallScore: clampedScore,
            strengths: report.strengths,
            areasOfImprovement: report.areasOfImprovement,
            topicSummary: { summary: report.topicSummary },
            completedAt: new Date(),
            turns: {
              deleteMany: {},
              create: turnCreateData,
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
      : await prisma.interview.create({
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
              create: turnCreateData,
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
        creditsCharged: 0,
        creditsBalance: dbUser.creditsBalance,
      },
      { status: 201, headers: noStoreHeaders },
    )
  } catch (error) {
    return handleUserRouteError(error, 'complete interview')
  }
}
