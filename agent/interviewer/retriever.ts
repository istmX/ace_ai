import { createHash } from 'node:crypto'
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai'
import { getCachedJson, setCachedJson } from '@/lib/cache'
import { prisma } from '@/lib/db'

export type RetrievedChunkRow = {
  id: string
  section: string
  content: string
  distance: number
}

function normalizeQueryKey(resumeId: string, queryText: string, limit: number): string {
  const normalized = queryText.trim().toLowerCase().replace(/\s+/g, ' ')
  const hash = createHash('sha1').update(normalized).digest('hex').slice(0, 16)
  return `ace:rag:${resumeId}:${limit}:${hash}`
}

/**
 * Retrieves top-k resume chunks via pgvector cosine distance (<=>),
 * backed by an in-memory LRU + Redis cache to avoid duplicate embeddings.
 */
export async function retrieveRelevantChunks(
  resumeId: string,
  queryText: string,
  limit = 3,
): Promise<RetrievedChunkRow[]> {
  if (!resumeId) return []

  const cacheKey = normalizeQueryKey(resumeId, queryText, limit)
  const cached = await getCachedJson<RetrievedChunkRow[]>(cacheKey)
  if (cached) return cached

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set')
  }

  const embeddings = new GoogleGenerativeAIEmbeddings({
    apiKey,
    model: 'gemini-embedding-2',
    outputDimensionality: 768,
  })

  const queryVector = await embeddings.embedQuery(queryText)
  const vectorLiteral = `[${queryVector.join(',')}]`

  const rows = await prisma.$queryRaw<RetrievedChunkRow[]>`
    SELECT "id", "section", "content", ("embedding" <=> ${vectorLiteral}::vector(768)) AS "distance"
    FROM "ResumeChunk"
    WHERE "resumeId" = ${resumeId}
    ORDER BY "embedding" <=> ${vectorLiteral}::vector(768)
    LIMIT ${limit}
  `

  // Deduplicate identical chunk content in a single O(n) pass
  const seen = new Set<string>()
  const uniqueRows: RetrievedChunkRow[] = []
  for (const row of rows) {
    if (!seen.has(row.content)) {
      seen.add(row.content)
      uniqueRows.push(row)
    }
  }

  await setCachedJson(cacheKey, uniqueRows, 300)
  return uniqueRows
}
