import { auth } from '@clerk/nextjs/server'
import { AIMessage, HumanMessage } from '@langchain/core/messages'
import { InterviewStatus, Prisma, Speaker } from '@/src/generated/prisma/client'
import { interviewGraph } from '@/agent/interviewer/graph'
import { consumeUserCredits } from '@/lib/credits'
import { prisma } from '@/lib/db'
import { checkPlanRateLimit, CREDIT_COSTS } from '@/lib/rate-limiter'
import {
  handleUserRouteError,
  isSameOrigin,
  jsonError,
  noStoreHeaders,
} from '@/lib/user'

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

    const { isAuthenticated, userId } = await auth()
    if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

    const { id: interviewId } = await context.params

    const dbUser = await prisma.user.findUnique({
      where: { clerkId: userId },
      select: { id: true, plan: true },
    })
    if (!dbUser) return jsonError('User not found', 404)

    const limit = await checkPlanRateLimit('interview', dbUser.plan, userId)
    if (!limit.allowed) return limit.response

    const body = (await request.json().catch(() => null)) as {
      transcript?: string
      endInterview?: boolean
    } | null

    const transcript = body?.transcript?.trim()
    if (!transcript) {
      return jsonError('transcript is required', 400)
    }

    const interview = await prisma.interview.findFirst({
      where: { id: interviewId, userId: dbUser.id },
      include: {
        turns: { orderBy: { turnIndex: 'asc' } },
      },
    })
    if (!interview) return jsonError('Interview not found', 404)
    if (interview.status === InterviewStatus.COMPLETED) {
      return jsonError('Interview is already completed', 400)
    }

    const creditResult = await consumeUserCredits(dbUser.id, CREDIT_COSTS.INTERVIEW_TURN)
    if (!creditResult.ok) {
      return jsonError('Insufficient credits for interview turn', 402)
    }

    const nextTurnIndex = interview.turns.length
    const candidateTurn = await prisma.interviewTurn.create({
      data: {
        interviewId: interview.id,
        turnIndex: nextTurnIndex,
        speaker: Speaker.CANDIDATE,
        transcript,
      },
    })

    const historyMessages = interview.turns.map((turn) =>
      turn.speaker === Speaker.AI
        ? new AIMessage(turn.transcript)
        : new HumanMessage(turn.transcript),
    )
    historyMessages.push(new HumanMessage(transcript))

    const graphResult = await interviewGraph.invoke({
      interviewId: interview.id,
      resumeId: interview.resumeId ?? '',
      targetRole: interview.targetRole ?? 'Software Engineer',
      turnIndex: nextTurnIndex,
      maxTurns: 10,
      followUpDepth: 0,
      empathyMode: false,
      shouldEnd: Boolean(body?.endInterview),
      currentTopic: interview.targetRole ?? 'Technical interview',
      topicQueue: [],
      followUpStack: [],
      askedQuestionHashes: [],
      retrievedChunks: [],
      lastEvaluation: null,
      aiReply: '',
      finalReport: null,
      messages: historyMessages,
    })

    if (graphResult.lastEvaluation) {
      const { strongPoint, feedback } = graphResult.lastEvaluation
      const combinedFeedback = strongPoint
        ? `Strongest part: ${strongPoint} — ${feedback}`
        : feedback

      await prisma.interviewTurn.update({
        where: { id: candidateTurn.id },
        data: {
          isCorrect: graphResult.lastEvaluation.isCorrect,
          expectedAnswer: graphResult.lastEvaluation.expectedAnswer,
          turnFeedback: combinedFeedback,
        },
      })
    }

    const aiTurn = await prisma.interviewTurn.create({
      data: {
        interviewId: interview.id,
        turnIndex: nextTurnIndex + 1,
        speaker: Speaker.AI,
        transcript: graphResult.aiReply,
      },
    })

    const isCompleted = Boolean(graphResult.finalReport)
    await prisma.interview.update({
      where: { id: interview.id },
      data: {
        totalQuestions: { increment: isCompleted ? 0 : 1 },
        correctAnswersCount: graphResult.lastEvaluation?.isCorrect
          ? { increment: 1 }
          : undefined,
        ...(graphResult.finalReport
          ? {
              status: InterviewStatus.COMPLETED,
              overallScore: Math.round(graphResult.finalReport.overallScore),
              strengths: graphResult.finalReport.strengths,
              areasOfImprovement: graphResult.finalReport.areasOfImprovement,
              topicSummary: { summary: graphResult.finalReport.topicSummary } as Prisma.InputJsonValue,
              completedAt: new Date(),
            }
          : {}),
      },
    })

    return Response.json(
      {
        aiTurn,
        evaluation: graphResult.lastEvaluation,
        finalReport: graphResult.finalReport,
        creditsBalance: creditResult.creditsBalance,
      },
      { headers: noStoreHeaders },
    )
  } catch (error) {
    return handleUserRouteError(error, 'process interview turn')
  }
}
