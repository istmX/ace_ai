import {
  AIMessage,
  BaseMessage,
  HumanMessage,
  SystemMessage,
} from '@langchain/core/messages'
import { ChatGoogleGenerativeAI } from '@langchain/google-genai'
import { ChatGroq } from '@langchain/groq'
import type { z } from 'zod'
import { getCachedJson, setCachedJson } from '@/lib/cache'

type StructuredModelOptions = {
  temperature?: number
  groqModel?: string
  geminiModel?: string
}

const GROQ_COOLDOWN_KEY = 'ace:llm:groq:cooldown'
const GROQ_COOLDOWN_SECONDS = 120
let memoryGroqCooldownUntil = 0

async function isGroqOnCooldown(): Promise<boolean> {
  if (Date.now() < memoryGroqCooldownUntil) return true
  const cached = await getCachedJson<{ until: number }>(GROQ_COOLDOWN_KEY).catch(() => null)
  if (cached && Date.now() < cached.until) {
    memoryGroqCooldownUntil = cached.until
    return true
  }
  return false
}

async function markGroqCooldown(reason: unknown): Promise<void> {
  const until = Date.now() + GROQ_COOLDOWN_SECONDS * 1000
  memoryGroqCooldownUntil = until
  const message = reason instanceof Error ? reason.message : String(reason)
  console.warn(`[llm] Groq rate-limited or failed; cooling down ${GROQ_COOLDOWN_SECONDS}s:`, message)
  await setCachedJson(GROQ_COOLDOWN_KEY, { until }, GROQ_COOLDOWN_SECONDS).catch(() => {})
}

/**
 * Ensures at most one leading SystemMessage so Gemini never rejects consecutive system messages.
 */
function normalizeMessagesForGemini(messages: BaseMessage[]): BaseMessage[] {
  const systemParts: string[] = []
  const rest: BaseMessage[] = []

  for (const msg of messages) {
    if (msg instanceof SystemMessage || msg.getType() === 'system') {
      const text = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)
      if (text.trim()) systemParts.push(text.trim())
    } else {
      rest.push(msg)
    }
  }

  const normalized: BaseMessage[] = []
  if (systemParts.length > 0) {
    normalized.push(new SystemMessage(systemParts.join('\n\n')))
  }
  // Gemini requires a user/human message before an assistant/AI message
  if (rest[0] instanceof AIMessage || rest[0]?.getType() === 'ai') {
    normalized.push(new HumanMessage('Continue the interview with the candidate.'))
  }
  normalized.push(...rest)
  return normalized
}

/**
 * Builds a structured-output LLM runnable with Groq as primary and Gemini as automatic fallback.
 */
export function createStructuredModel<T extends z.ZodTypeAny>(
  schema: T,
  options: StructuredModelOptions = {},
) {
  const geminiApiKey = process.env.GEMINI_API_KEY
  if (!geminiApiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set')
  }

  const temperature = options.temperature ?? 0
  const geminiFallback = new ChatGoogleGenerativeAI({
    apiKey: geminiApiKey,
    model: options.geminiModel ?? 'gemini-3-flash-preview',
    temperature,
  }).withStructuredOutput(schema)

  const groqApiKey = process.env.GROQ_API_KEY
  if (!groqApiKey || Date.now() < memoryGroqCooldownUntil) {
    return geminiFallback
  }

  const groqPrimary = new ChatGroq({
    apiKey: groqApiKey,
    model: options.groqModel ?? 'llama-3.3-70b-versatile',
    temperature,
  }).withStructuredOutput(schema)

  return groqPrimary.withFallbacks([geminiFallback])
}

/**
 * Builds a plain text chat LLM runnable with Groq as primary and Gemini as automatic fallback.
 */
export function createChatModel(options: StructuredModelOptions = {}) {
  const geminiApiKey = process.env.GEMINI_API_KEY
  if (!geminiApiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set')
  }

  const temperature = options.temperature ?? 0.3
  const geminiFallback = new ChatGoogleGenerativeAI({
    apiKey: geminiApiKey,
    model: options.geminiModel ?? 'gemini-3-flash-preview',
    temperature,
  })

  const groqApiKey = process.env.GROQ_API_KEY
  if (!groqApiKey || Date.now() < memoryGroqCooldownUntil) {
    return geminiFallback
  }

  const groqPrimary = new ChatGroq({
    apiKey: groqApiKey,
    model: options.groqModel ?? 'llama-3.3-70b-versatile',
    temperature,
  })

  return groqPrimary.withFallbacks([geminiFallback])
}

/**
 * Streams chat tokens with explicit Groq -> Gemini fallback, cooldown circuit breaker,
 * and full context normalization so the second provider receives the entire session state.
 */
export async function* streamChatWithFallback(
  messages: BaseMessage[],
  options: StructuredModelOptions = {},
): AsyncGenerator<string> {
  const geminiApiKey = process.env.GEMINI_API_KEY
  if (!geminiApiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set')
  }

  const temperature = options.temperature ?? 0.35
  const groqApiKey = process.env.GROQ_API_KEY
  const onCooldown = await isGroqOnCooldown()

  if (groqApiKey && !onCooldown) {
    try {
      const groqModel = new ChatGroq({
        apiKey: groqApiKey,
        model: options.groqModel ?? 'llama-3.3-70b-versatile',
        temperature,
      })

      const stream = await groqModel.stream(messages)
      let yieldedAny = false

      for await (const chunk of stream) {
        const text = typeof chunk.content === 'string' ? chunk.content : ''
        if (text) {
          yieldedAny = true
          yield text
        }
      }

      if (yieldedAny) return
    } catch (error) {
      await markGroqCooldown(error)
    }
  }

  const geminiModel = new ChatGoogleGenerativeAI({
    apiKey: geminiApiKey,
    model: options.geminiModel ?? 'gemini-3-flash-preview',
    temperature,
  })

  const geminiMessages = normalizeMessagesForGemini(messages)
  const fallbackStream = await geminiModel.stream(geminiMessages)

  for await (const chunk of fallbackStream) {
    const text = typeof chunk.content === 'string' ? chunk.content : ''
    if (text) {
      yield text
    }
  }
}

/**
 * Invokes a structured-output LLM with explicit Groq -> Gemini fallback and cooldown circuit breaker.
 */
export async function invokeStructuredWithFallback<T extends z.ZodTypeAny>(
  schema: T,
  messages: BaseMessage[],
  options: StructuredModelOptions = {},
): Promise<z.infer<T>> {
  const geminiApiKey = process.env.GEMINI_API_KEY
  if (!geminiApiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set')
  }

  const temperature = options.temperature ?? 0
  const groqApiKey = process.env.GROQ_API_KEY
  const onCooldown = await isGroqOnCooldown()

  if (groqApiKey && !onCooldown) {
    try {
      const groqModel = new ChatGroq({
        apiKey: groqApiKey,
        model: options.groqModel ?? 'llama-3.3-70b-versatile',
        temperature,
      }).withStructuredOutput(schema)
      const result = await groqModel.invoke(messages)
      return schema.parse(result)
    } catch (error) {
      await markGroqCooldown(error)
    }
  }

  const geminiModel = new ChatGoogleGenerativeAI({
    apiKey: geminiApiKey,
    model: options.geminiModel ?? 'gemini-3-flash-preview',
    temperature,
  }).withStructuredOutput(schema)

  const geminiResult = await geminiModel.invoke(normalizeMessagesForGemini(messages))
  return schema.parse(geminiResult)
}
