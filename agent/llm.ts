import { ChatGoogleGenerativeAI } from '@langchain/google-genai'
import { ChatGroq } from '@langchain/groq'
import type { z } from 'zod'

type StructuredModelOptions = {
  temperature?: number
  groqModel?: string
  geminiModel?: string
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
  if (!groqApiKey) {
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
  if (!groqApiKey) {
    return geminiFallback
  }

  const groqPrimary = new ChatGroq({
    apiKey: groqApiKey,
    model: options.groqModel ?? 'llama-3.3-70b-versatile',
    temperature,
  })

  return groqPrimary.withFallbacks([geminiFallback])
}
