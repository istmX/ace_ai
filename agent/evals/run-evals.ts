import 'dotenv/config'
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages'
import { z } from 'zod'
import { INTERVIEW_EVAL_CASES, REPORT_EVAL_CASES } from '@/agent/evals/datasets'
import { scoreInterviewTurnOutput, type EvalCheckResult } from '@/agent/evals/scorer'
import { invokeStructuredWithFallback, streamChatWithFallback } from '@/agent/llm'
import {
  INTERVIEW_QUESTION_BASED_HINGLISH_SYSTEM_PROMPT,
  INTERVIEW_QUESTION_BASED_SYSTEM_PROMPT,
  INTERVIEW_QUESTION_HINGLISH_SYSTEM_PROMPT,
  INTERVIEW_QUESTION_SYSTEM_PROMPT,
  INTERVIEW_REPORT_SYSTEM_PROMPT,
  liveInterviewPromptTemplate,
} from '@/agent/prompts'

const reportEvalSchema = z.object({
  overallScore: z.number().min(0).max(100),
  strengths: z.array(z.string()),
  areasOfImprovement: z.array(z.string()),
  topicSummary: z.string(),
  correctAnswersCount: z.number().int().min(0),
})

function pickSystemPrompt(mode: 'duration' | 'questions', language: 'english' | 'hinglish'): string {
  if (mode === 'questions') {
    return language === 'hinglish'
      ? INTERVIEW_QUESTION_BASED_HINGLISH_SYSTEM_PROMPT
      : INTERVIEW_QUESTION_BASED_SYSTEM_PROMPT
  }
  return language === 'hinglish'
    ? INTERVIEW_QUESTION_HINGLISH_SYSTEM_PROMPT
    : INTERVIEW_QUESTION_SYSTEM_PROMPT
}

async function run() {
  const results: EvalCheckResult[] = []

  console.info('Running Ace AI Interview Evals...\n')

  for (const testCase of INTERVIEW_EVAL_CASES) {
    const start = Date.now()
    const history = testCase.history.map((item) =>
      item.role === 'assistant' ? new AIMessage(item.content) : new HumanMessage(item.content),
    )

    const messages = await liveInterviewPromptTemplate.formatMessages({
      systemPrompt: pickSystemPrompt(testCase.mode, testCase.language),
      sessionBrief: testCase.sessionBrief,
      history,
      turnContext: testCase.turnContext,
      input: testCase.candidateInput,
    })

    let output = ''
    try {
      for await (const chunk of streamChatWithFallback(messages, {
        temperature: 0.2,
        groqModel: testCase.mode === 'questions' ? 'openai/gpt-oss-20b' : undefined,
      })) {
        output += chunk
      }
    } catch (err) {
      results.push({
        id: testCase.id,
        name: testCase.name,
        passed: false,
        score: 0,
        latencyMs: Date.now() - start,
        failures: [err instanceof Error ? err.message : 'LLM call failed'],
        outputPreview: '',
      })
      continue
    }

    results.push(scoreInterviewTurnOutput(testCase, output, Date.now() - start))
  }

  for (const reportCase of REPORT_EVAL_CASES) {
    const start = Date.now()
    try {
      const report = await invokeStructuredWithFallback(
        reportEvalSchema,
        [
          new SystemMessage(INTERVIEW_REPORT_SYSTEM_PROMPT),
          new HumanMessage(
            `Target Role: ${reportCase.targetRole}\n\nTranscript:\n${reportCase.transcript}`,
          ),
        ],
        { temperature: 0 },
      )
      const [minScore, maxScore] = reportCase.expectedScoreRange
      const inRange = report.overallScore >= minScore && report.overallScore <= maxScore
      results.push({
        id: reportCase.id,
        name: reportCase.name,
        passed: inRange,
        score: inRange ? 100 : 40,
        latencyMs: Date.now() - start,
        failures: inRange
          ? []
          : [`Score ${report.overallScore} outside expected range [${minScore}, ${maxScore}]`],
        outputPreview: `score=${report.overallScore}/100 | ${report.topicSummary.slice(0, 90)}`,
      })
    } catch (err) {
      results.push({
        id: reportCase.id,
        name: reportCase.name,
        passed: false,
        score: 0,
        latencyMs: Date.now() - start,
        failures: [err instanceof Error ? err.message : 'Report eval failed'],
        outputPreview: '',
      })
    }
  }

  for (const r of results) {
    console.info(
      `[${r.passed ? 'PASS' : 'FAIL'}] ${r.id} (${r.score}/100, ${r.latencyMs}ms): ${r.name}`,
    )
    if (r.outputPreview) console.info(`   Output: ${r.outputPreview}`)
    if (r.failures.length > 0) console.info(`   Issues: ${r.failures.join('; ')}`)
  }

  const passedCount = results.filter((r) => r.passed).length
  const avgScore = Math.round(results.reduce((s, r) => s + r.score, 0) / results.length)
  const avgLatency = Math.round(results.reduce((s, r) => s + r.latencyMs, 0) / results.length)

  console.info(
    `\nEval Summary: ${passedCount}/${results.length} passed | Avg Score: ${avgScore}/100 | Avg Latency: ${avgLatency}ms`,
  )

  if (passedCount < results.length) {
    process.exitCode = 1
  }
}

void run()
