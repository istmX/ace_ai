import { createHash } from 'node:crypto'
import { AIMessage } from '@langchain/core/messages'
import { END, START, StateGraph } from '@langchain/langgraph'
import { z } from 'zod'
import { createChatModel, createStructuredModel } from '@/agent/llm'
import {
  INTERVIEW_EVALUATOR_SYSTEM_PROMPT,
  INTERVIEW_QUESTION_SYSTEM_PROMPT,
  INTERVIEW_REPORT_SYSTEM_PROMPT,
} from '@/agent/prompts'
import { retrieveRelevantChunks } from '@/agent/interviewer/retriever'
import { InterviewState, type InterviewGraphState } from '@/agent/interviewer/state'

const evaluationSchema = z.object({
  isCorrect: z.boolean(),
  empathyNeeded: z.boolean(),
  needsFollowUp: z.boolean(),
  followUpAngle: z.string(),
  expectedAnswer: z.string(),
  strongPoint: z.string(),
  feedback: z.string(),
})

const reportSchema = z.object({
  overallScore: z.number().min(0).max(100),
  strengths: z.array(z.string()),
  areasOfImprovement: z.array(z.string()),
  topicSummary: z.string(),
})

function hashQuestion(text: string): string {
  return createHash('sha1')
    .update(text.trim().toLowerCase().replace(/\s+/g, ' '))
    .digest('hex')
    .slice(0, 12)
}

function getMessageText(message: InterviewGraphState['messages'][number] | undefined): string {
  if (!message) return ''
  return typeof message.content === 'string' ? message.content : JSON.stringify(message.content)
}

function routeAfterEval(state: InterviewGraphState) {
  if (state.shouldEnd || state.turnIndex >= state.maxTurns) {
    return 'finalize_report'
  }
  if (state.followUpDepth < 2 && !state.empathyMode && state.followUpStack.length > 0) {
    return 'cross_question'
  }
  return 'next_question'
}

async function generateSpokenPrompt(prompt: string): Promise<string> {
  const model = createChatModel({ temperature: 0.35 })
  const response = await model.invoke([
    { role: 'system', content: INTERVIEW_QUESTION_SYSTEM_PROMPT },
    { role: 'user', content: prompt },
  ])
  return typeof response.content === 'string'
    ? response.content.trim()
    : JSON.stringify(response.content)
}

export const interviewGraph = new StateGraph(InterviewState)
  .addNode('retrieve_context', async (state) => {
    const lastMessage = state.messages[state.messages.length - 1]
    const lastText = getMessageText(lastMessage).trim()
    const queryText =
      lastText || state.currentTopic || state.targetRole || 'technical skills and projects'

    const chunks = await retrieveRelevantChunks(state.resumeId, queryText, 3)

    return {
      retrievedChunks: chunks.map((chunk) => chunk.content),
    }
  })
  .addNode('evaluate_turn', async (state) => {
    if (state.turnIndex === 0 || state.messages.length === 0) {
      return {
        lastEvaluation: null,
        empathyMode: false,
      }
    }

    const lastCandidateMessage = getMessageText(state.messages[state.messages.length - 1])
    const evaluator = createStructuredModel(evaluationSchema, { temperature: 0 })

    const evaluation = await evaluator.invoke([
      { role: 'system', content: INTERVIEW_EVALUATOR_SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          `Target role: ${state.targetRole || 'Software Engineer'}`,
          `Current topic: ${state.currentTopic || 'General background'}`,
          `Retrieved resume context:\n${state.retrievedChunks.join('\n---\n') || 'None'}`,
          `Candidate's answer:\n${lastCandidateMessage}`,
        ].join('\n\n'),
      },
    ])

    const nextStack = evaluation.needsFollowUp && evaluation.followUpAngle
      ? [...state.followUpStack, evaluation.followUpAngle]
      : state.followUpStack

    return {
      lastEvaluation: evaluation,
      empathyMode: evaluation.empathyNeeded,
      followUpStack: nextStack,
    }
  })
  .addNode('cross_question', async (state) => {
    const nextStack = [...state.followUpStack]
    const probeAngle = nextStack.pop() ?? 'Ask for concrete architecture trade-offs or metrics.'

    const reply = await generateSpokenPrompt(
      [
        `Mode: Cross-questioning (empathyMode=false).`,
        `Target role: ${state.targetRole || 'Software Engineer'}`,
        `Current topic: ${state.currentTopic}`,
        `Probe angle: ${probeAngle}`,
        `Resume context:\n${state.retrievedChunks.join('\n---\n') || 'None'}`,
        `Already asked hashes: ${state.askedQuestionHashes.join(', ')}`,
        `Ask one sharp, specific follow-up question.`,
      ].join('\n\n'),
    )

    return {
      aiReply: reply,
      followUpStack: nextStack,
      followUpDepth: state.followUpDepth + 1,
      turnIndex: state.turnIndex + 1,
      askedQuestionHashes: [hashQuestion(reply)],
      messages: [new AIMessage(reply)],
    }
  })
  .addNode('next_question', async (state) => {
    const [dequeuedTopic, ...remainingQueue] = state.topicQueue
    const nextTopic = dequeuedTopic ?? state.currentTopic ?? (state.targetRole || 'Core engineering experience')

    const reply = await generateSpokenPrompt(
      [
        `Mode: ${state.empathyMode ? 'Empathetic transition & supportive question' : 'New topic question'}.`,
        `empathyMode=${String(state.empathyMode)}`,
        `Target role: ${state.targetRole || 'Software Engineer'}`,
        `Next topic: ${nextTopic}`,
        `Previous feedback: ${state.lastEvaluation?.feedback ?? 'Opening question'}`,
        `Resume context:\n${state.retrievedChunks.join('\n---\n') || 'None'}`,
        `Ask one clear, engaging interview question on this topic.`,
      ].join('\n\n'),
    )

    return {
      aiReply: reply,
      currentTopic: nextTopic,
      topicQueue: remainingQueue,
      followUpStack: [],
      followUpDepth: 0,
      empathyMode: false,
      turnIndex: state.turnIndex + 1,
      askedQuestionHashes: [hashQuestion(reply)],
      messages: [new AIMessage(reply)],
    }
  })
  .addNode('finalize_report', async (state) => {
    const reporter = createStructuredModel(reportSchema, { temperature: 0 })
    const transcript = state.messages
      .map((msg) => `${msg.getType()}: ${getMessageText(msg)}`)
      .join('\n')

    const finalReport = await reporter.invoke([
      { role: 'system', content: INTERVIEW_REPORT_SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          `Target role: ${state.targetRole || 'Software Engineer'}`,
          `Transcript:\n${transcript}`,
        ].join('\n\n'),
      },
    ])

    const closingLine = `Thank you for completing this interview! Your overall score is ${finalReport.overallScore}/100.`

    return {
      aiReply: closingLine,
      finalReport,
      shouldEnd: true,
      messages: [new AIMessage(closingLine)],
    }
  })
  .addEdge(START, 'retrieve_context')
  .addEdge('retrieve_context', 'evaluate_turn')
  .addConditionalEdges('evaluate_turn', routeAfterEval, [
    'cross_question',
    'next_question',
    'finalize_report',
  ])
  .addEdge('cross_question', END)
  .addEdge('next_question', END)
  .addEdge('finalize_report', END)
  .compile()
