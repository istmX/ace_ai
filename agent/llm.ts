import {
  AIMessage,
  BaseMessage,
  HumanMessage,
  SystemMessage,
} from '@langchain/core/messages'
import type { BaseLanguageModelInput } from '@langchain/core/language_models/base'
import type { Runnable } from '@langchain/core/runnables'
import { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings } from '@langchain/google-genai'
import { ChatGroq } from '@langchain/groq'
import { ChatMistralAI, MistralAIEmbeddings } from '@langchain/mistralai'
import type { z } from 'zod'
import { getCachedJson, setCachedJson } from '@/lib/cache'

type StructuredModelOptions = {
  temperature?: number
  groqModel?: string
  mistralModel?: string
  geminiModel?: string
}

const GROQ_COOLDOWN_KEY = 'ace:llm:groq:cooldown'
const MISTRAL_COOLDOWN_KEY = 'ace:llm:mistral:cooldown'
const GEMINI_COOLDOWN_KEY = 'ace:llm:gemini:cooldown'
const COOLDOWN_SECONDS = 120
const TARGET_EMBEDDING_DIMS = 768

const GROQ_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
] as const
const MISTRAL_MODELS = ['mistral-small-latest', 'open-mistral-nemo'] as const

let memoryGroqCooldownUntil = 0
let memoryMistralCooldownUntil = 0
let memoryGeminiCooldownUntil = 0

async function isProviderOnCooldown(provider: 'groq' | 'mistral' | 'gemini'): Promise<boolean> {
  const memUntil =
    provider === 'groq'
      ? memoryGroqCooldownUntil
      : provider === 'mistral'
        ? memoryMistralCooldownUntil
        : memoryGeminiCooldownUntil
  if (Date.now() < memUntil) return true

  const key =
    provider === 'groq'
      ? GROQ_COOLDOWN_KEY
      : provider === 'mistral'
        ? MISTRAL_COOLDOWN_KEY
        : GEMINI_COOLDOWN_KEY
  const cached = await getCachedJson<{ until: number }>(key).catch(() => null)
  if (cached && Date.now() < cached.until) {
    if (provider === 'groq') memoryGroqCooldownUntil = cached.until
    else if (provider === 'mistral') memoryMistralCooldownUntil = cached.until
    else memoryGeminiCooldownUntil = cached.until
    return true
  }
  return false
}

async function markProviderCooldown(
  provider: 'groq' | 'mistral' | 'gemini',
  reason: unknown,
): Promise<void> {
  const until = Date.now() + COOLDOWN_SECONDS * 1000
  if (provider === 'groq') memoryGroqCooldownUntil = until
  else if (provider === 'mistral') memoryMistralCooldownUntil = until
  else memoryGeminiCooldownUntil = until

  const key =
    provider === 'groq'
      ? GROQ_COOLDOWN_KEY
      : provider === 'mistral'
        ? MISTRAL_COOLDOWN_KEY
        : GEMINI_COOLDOWN_KEY
  const message = reason instanceof Error ? reason.message : String(reason)
  console.warn(`[llm] ${provider} rate-limited/failed; cooling down ${COOLDOWN_SECONDS}s:`, message)
  await setCachedJson(key, { until }, COOLDOWN_SECONDS).catch(() => {})
}

/**
 * Ensures at most one leading SystemMessage so Gemini/Mistral never reject consecutive system messages.
 */
function normalizeMessagesForProvider(messages: BaseMessage[]): BaseMessage[] {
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
  if (rest[0] instanceof AIMessage || rest[0]?.getType() === 'ai') {
    normalized.push(new HumanMessage('Continue the interview with the candidate.'))
  }
  normalized.push(...rest)
  return normalized
}

/**
 * Projects and L2-normalizes a vector to 768 dimensions for pgvector compatibility.
 */
function to768Dimensions(vector: number[]): number[] {
  if (vector.length === TARGET_EMBEDDING_DIMS) return vector
  const sliced = vector.slice(0, TARGET_EMBEDDING_DIMS)
  while (sliced.length < TARGET_EMBEDDING_DIMS) {
    sliced.push(0)
  }
  let normSq = 0
  for (const v of sliced) normSq += v * v
  const norm = Math.sqrt(normSq) || 1
  return sliced.map((v) => v / norm)
}

/**
 * Embeds multiple documents using Gemini Embedding 2 with automatic Mistral Embeddings fallback.
 */
export async function embedDocumentsWithFallback(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return []

  const geminiKey = process.env.GEMINI_API_KEY
  const mistralKey = process.env.MISTRAL_API_KEY
  const geminiCooled = await isProviderOnCooldown('gemini')

  if (geminiKey && !geminiCooled) {
    try {
      const geminiEmbeddings = new GoogleGenerativeAIEmbeddings({
        apiKey: geminiKey,
        model: 'gemini-embedding-2',
        outputDimensionality: TARGET_EMBEDDING_DIMS,
      })
      return await geminiEmbeddings.embedDocuments(texts)
    } catch (error) {
      await markProviderCooldown('gemini', error)
    }
  }

  if (mistralKey) {
    const mistralEmbeddings = new MistralAIEmbeddings({
      apiKey: mistralKey,
      model: 'mistral-embed',
    })
    const vectors = await mistralEmbeddings.embedDocuments(texts)
    return vectors.map(to768Dimensions)
  }

  throw new Error('No working embedding provider available (check GEMINI_API_KEY or MISTRAL_API_KEY)')
}

/**
 * Embeds a single search query using Gemini Embedding 2 with automatic Mistral Embeddings fallback.
 */
export async function embedQueryWithFallback(text: string): Promise<number[]> {
  const geminiKey = process.env.GEMINI_API_KEY
  const mistralKey = process.env.MISTRAL_API_KEY
  const geminiCooled = await isProviderOnCooldown('gemini')

  if (geminiKey && !geminiCooled) {
    try {
      const geminiEmbeddings = new GoogleGenerativeAIEmbeddings({
        apiKey: geminiKey,
        model: 'gemini-embedding-2',
        outputDimensionality: TARGET_EMBEDDING_DIMS,
      })
      return await geminiEmbeddings.embedQuery(text)
    } catch (error) {
      await markProviderCooldown('gemini', error)
    }
  }

  if (mistralKey) {
    const mistralEmbeddings = new MistralAIEmbeddings({
      apiKey: mistralKey,
      model: 'mistral-embed',
    })
    const vec = await mistralEmbeddings.embedQuery(text)
    return to768Dimensions(vec)
  }

  throw new Error('No working embedding provider available (check GEMINI_API_KEY or MISTRAL_API_KEY)')
}

/**
 * Builds a structured-output LLM runnable: Groq primary -> Mistral fallback -> Gemini last resort.
 */
export function createStructuredModel<T extends z.ZodTypeAny>(
  schema: T,
  options: StructuredModelOptions = {},
): Runnable<BaseLanguageModelInput, z.infer<T>> {
  const temperature = options.temperature ?? 0
  const candidates: Array<Runnable<BaseLanguageModelInput, z.infer<T>>> = []

  const groqKey = process.env.GROQ_API_KEY
  if (groqKey && Date.now() >= memoryGroqCooldownUntil) {
    candidates.push(
      new ChatGroq({
        apiKey: groqKey,
        model: options.groqModel ?? 'openai/gpt-oss-120b',
        temperature,
      }).withStructuredOutput(schema) as unknown as Runnable<BaseLanguageModelInput, z.infer<T>>,
    )
  }

  const mistralKey = process.env.MISTRAL_API_KEY
  if (mistralKey && Date.now() >= memoryMistralCooldownUntil) {
    candidates.push(
      new ChatMistralAI({
        apiKey: mistralKey,
        model: options.mistralModel ?? 'mistral-small-latest',
        temperature,
      }).withStructuredOutput(schema) as unknown as Runnable<BaseLanguageModelInput, z.infer<T>>,
    )
  }

  const geminiKey = process.env.GEMINI_API_KEY
  if (geminiKey && Date.now() >= memoryGeminiCooldownUntil) {
    candidates.push(
      new ChatGoogleGenerativeAI({
        apiKey: geminiKey,
        model: options.geminiModel ?? 'gemini-3-flash-preview',
        temperature,
      }).withStructuredOutput(schema) as unknown as Runnable<BaseLanguageModelInput, z.infer<T>>,
    )
  }

  if (candidates.length === 0) {
    throw new Error('No LLM API key configured (GROQ_API_KEY, MISTRAL_API_KEY, or GEMINI_API_KEY)')
  }

  const [primary, ...fallbacks] = candidates
  return fallbacks.length > 0 ? primary.withFallbacks(fallbacks) : primary
}

/**
 * Builds a plain text chat LLM runnable: Groq primary -> Mistral fallback -> Gemini last resort.
 */
export function createChatModel(options: StructuredModelOptions = {}) {
  const temperature = options.temperature ?? 0.3
  const candidates: Array<ChatGroq | ChatMistralAI | ChatGoogleGenerativeAI> = []

  const groqKey = process.env.GROQ_API_KEY
  if (groqKey && Date.now() >= memoryGroqCooldownUntil) {
    candidates.push(
      new ChatGroq({
        apiKey: groqKey,
        model: options.groqModel ?? 'openai/gpt-oss-120b',
        temperature,
      }),
    )
  }

  const mistralKey = process.env.MISTRAL_API_KEY
  if (mistralKey && Date.now() >= memoryMistralCooldownUntil) {
    candidates.push(
      new ChatMistralAI({
        apiKey: mistralKey,
        model: options.mistralModel ?? 'mistral-small-latest',
        temperature,
      }),
    )
  }

  const geminiKey = process.env.GEMINI_API_KEY
  if (geminiKey && Date.now() >= memoryGeminiCooldownUntil) {
    candidates.push(
      new ChatGoogleGenerativeAI({
        apiKey: geminiKey,
        model: options.geminiModel ?? 'gemini-3-flash-preview',
        temperature,
      }),
    )
  }

  if (candidates.length === 0) {
    throw new Error('No LLM API key configured (GROQ_API_KEY, MISTRAL_API_KEY, or GEMINI_API_KEY)')
  }

  const [primary, ...fallbacks] = candidates
  return fallbacks.length > 0 ? primary.withFallbacks(fallbacks as never) : primary
}

/**
 * Streams chat tokens with Groq -> Mistral -> Gemini fallback, cooldown circuit breaker,
 * and full context normalization so the fallback provider receives the entire session state.
 */
export async function* streamChatWithFallback(
  messages: BaseMessage[],
  options: StructuredModelOptions = {},
): AsyncGenerator<string> {
  const temperature = options.temperature ?? 0.35
  const groqKey = process.env.GROQ_API_KEY
  const mistralKey = process.env.MISTRAL_API_KEY
  const geminiKey = process.env.GEMINI_API_KEY

  if (groqKey && !(await isProviderOnCooldown('groq'))) {
    const modelsToTry = options.groqModel ? [options.groqModel] : [...GROQ_MODELS]
    let lastGroqError: unknown = null

    for (const modelName of modelsToTry) {
      try {
        const groqModel = new ChatGroq({
          apiKey: groqKey,
          model: modelName,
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
        lastGroqError = error
      }
    }

    if (lastGroqError) {
      await markProviderCooldown('groq', lastGroqError)
    }
  }

  const normalizedMessages = normalizeMessagesForProvider(messages)

  if (mistralKey && !(await isProviderOnCooldown('mistral'))) {
    const mistralModels = options.mistralModel ? [options.mistralModel] : [...MISTRAL_MODELS]
    let lastMistralError: unknown = null

    for (const modelName of mistralModels) {
      try {
        const mistralModel = new ChatMistralAI({
          apiKey: mistralKey,
          model: modelName,
          temperature,
        })
        const mistralStream = await mistralModel.stream(normalizedMessages)
        let yieldedAny = false
        for await (const chunk of mistralStream) {
          const text = typeof chunk.content === 'string' ? chunk.content : ''
          if (text) {
            yieldedAny = true
            yield text
          }
        }
        if (yieldedAny) return
      } catch (error) {
        lastMistralError = error
      }
    }

    if (lastMistralError) {
      await markProviderCooldown('mistral', lastMistralError)
    }
  }

  if (geminiKey && !(await isProviderOnCooldown('gemini'))) {
    try {
      const geminiModel = new ChatGoogleGenerativeAI({
        apiKey: geminiKey,
        model: options.geminiModel ?? 'gemini-3-flash-preview',
        temperature,
      })
      const fallbackStream = await geminiModel.stream(normalizedMessages)
      for await (const chunk of fallbackStream) {
        const text = typeof chunk.content === 'string' ? chunk.content : ''
        if (text) yield text
      }
      return
    } catch (error) {
      await markProviderCooldown('gemini', error)
      throw error
    }
  }

  throw new Error('All configured LLM providers are currently unavailable or rate-limited.')
}

/**
 * Invokes a structured-output LLM with Groq -> Mistral -> Gemini fallback and cooldown circuit breaker.
 */
export async function invokeStructuredWithFallback<T extends z.ZodTypeAny>(
  schema: T,
  messages: BaseMessage[],
  options: StructuredModelOptions = {},
): Promise<z.infer<T>> {
  const temperature = options.temperature ?? 0
  const groqKey = process.env.GROQ_API_KEY
  const mistralKey = process.env.MISTRAL_API_KEY
  const geminiKey = process.env.GEMINI_API_KEY

  if (groqKey && !(await isProviderOnCooldown('groq'))) {
    const modelsToTry = options.groqModel ? [options.groqModel] : [...GROQ_MODELS]
    let lastGroqError: unknown = null

    for (const modelName of modelsToTry) {
      try {
        const groqModel = new ChatGroq({
          apiKey: groqKey,
          model: modelName,
          temperature,
        }).withStructuredOutput(schema)
        const result = await groqModel.invoke(messages)
        return schema.parse(result)
      } catch (error) {
        lastGroqError = error
      }
    }

    if (lastGroqError) {
      await markProviderCooldown('groq', lastGroqError)
    }
  }

  const normalizedMessages = normalizeMessagesForProvider(messages)

  if (mistralKey && !(await isProviderOnCooldown('mistral'))) {
    const mistralModels = options.mistralModel ? [options.mistralModel] : [...MISTRAL_MODELS]
    let lastMistralError: unknown = null

    for (const modelName of mistralModels) {
      try {
        const mistralModel = new ChatMistralAI({
          apiKey: mistralKey,
          model: modelName,
          temperature,
        }).withStructuredOutput(schema)
        const mistralResult = await mistralModel.invoke(normalizedMessages)
        return schema.parse(mistralResult)
      } catch (error) {
        lastMistralError = error
      }
    }

    if (lastMistralError) {
      await markProviderCooldown('mistral', lastMistralError)
    }
  }

  if (geminiKey && !(await isProviderOnCooldown('gemini'))) {
    try {
      const geminiModel = new ChatGoogleGenerativeAI({
        apiKey: geminiKey,
        model: options.geminiModel ?? 'gemini-3-flash-preview',
        temperature,
      }).withStructuredOutput(schema)
      const geminiResult = await geminiModel.invoke(normalizedMessages)
      return schema.parse(geminiResult)
    } catch (error) {
      await markProviderCooldown('gemini', error)
      throw error
    }
  }

  throw new Error('All configured LLM providers are currently unavailable or rate-limited.')
}
