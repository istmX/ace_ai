import { createHash } from 'node:crypto'
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai'
import {
  retrieveRelevantChunks,
  type RetrievedChunkRow,
} from '@/agent/interviewer/retriever'
import { getCachedJson, setCachedJson } from '@/lib/cache'

export type EmbeddedSpeechChunk = {
  index: number
  content: string
  dimensions: number
  preview: number[]
  cached: boolean
}

function getChunkCacheKey(text: string): string {
  const normalized = text.trim().toLowerCase().replace(/\s+/g, ' ')
  const hash = createHash('sha1').update(normalized).digest('hex').slice(0, 16)
  return `ace:speech-emb:${hash}`
}

/**
 * Incrementally embeds finalized STT speech chunks with Gemini Embedding 2,
 * using Redis/LRU cache for seen chunks and optionally pre-fetching matching resume chunks.
 */
export async function embedSpeechChunks(
  chunks: string[],
  resumeId?: string,
): Promise<{
  embeddedChunks: EmbeddedSpeechChunk[]
  matchedResumeChunks: RetrievedChunkRow[]
}> {
  const cleaned = chunks.map((c) => c.trim()).filter(Boolean)
  if (cleaned.length === 0) {
    return { embeddedChunks: [], matchedResumeChunks: [] }
  }

  const cachedVectors = await Promise.all(
    cleaned.map((text) => getCachedJson<number[]>(getChunkCacheKey(text))),
  )

  const uncachedIndices: number[] = []
  const uncachedTexts: string[] = []
  for (let i = 0; i < cleaned.length; i += 1) {
    if (!cachedVectors[i]) {
      uncachedIndices.push(i)
      uncachedTexts.push(cleaned[i]!)
    }
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set')
  }

  const embedPromise =
    uncachedTexts.length > 0
      ? new GoogleGenerativeAIEmbeddings({
          apiKey,
          model: 'gemini-embedding-2',
          outputDimensionality: 768,
        }).embedDocuments(uncachedTexts)
      : Promise.resolve([] as number[][])

  const latestChunk = cleaned[cleaned.length - 1]!
  const resumeMatchPromise = resumeId
    ? retrieveRelevantChunks(resumeId, latestChunk, 2)
    : Promise.resolve([] as RetrievedChunkRow[])

  const [freshVectors, matchedResumeChunks] = await Promise.all([
    embedPromise,
    resumeMatchPromise,
  ])

  const cacheWrites: Promise<void>[] = []
  for (let i = 0; i < uncachedIndices.length; i += 1) {
    const targetIndex = uncachedIndices[i]!
    const vec = freshVectors[i] ?? []
    cachedVectors[targetIndex] = vec
    cacheWrites.push(setCachedJson(getChunkCacheKey(cleaned[targetIndex]!), vec, 600))
  }
  if (cacheWrites.length > 0) {
    await Promise.all(cacheWrites)
  }

  const embeddedChunks: EmbeddedSpeechChunk[] = cleaned.map((content, index) => {
    const vec = cachedVectors[index] ?? []
    return {
      index,
      content,
      dimensions: vec.length,
      preview: vec.slice(0, 6),
      cached: !uncachedIndices.includes(index),
    }
  })

  return { embeddedChunks, matchedResumeChunks }
}
