import { randomUUID } from 'node:crypto'
import { auth } from '@clerk/nextjs/server'
import { Document } from '@langchain/core/documents'
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai'
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters'
import { PDFParse } from 'pdf-parse'
import { z } from 'zod'
import { Prisma } from '@/src/generated/prisma/client'
import { createStructuredModel } from '@/agent/llm'
import { RESUME_EXTRACTION_SYSTEM_PROMPT } from '@/agent/prompts'
import { prisma } from '@/lib/db'
import { checkPlanRateLimit } from '@/lib/rate-limiter'
import { buildResumeStorageKey, uploadsBucket } from '@/lib/storage'
import { isSameOrigin, jsonError, syncAuthenticatedUser } from '@/lib/user'

const MAX_RESUME_BYTES = 5 * 1024 * 1024

const extractedResumeSchema = z.object({
  summary: z.string().optional(),
  skills: z.array(z.string()),
  experience: z.array(
    z.object({
      role: z.string(),
      company: z.string(),
      period: z.string().optional(),
      highlights: z.array(z.string()),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
    }),
  ),
  education: z.array(
    z.object({
      degree: z.string(),
      institution: z.string(),
      year: z.string().optional(),
    }),
  ),
})

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 500,
  chunkOverlap: 80,
})

async function extractPdfDocs(fileBuffer: Buffer): Promise<Document[]> {
  const parser = new PDFParse({ data: new Uint8Array(fileBuffer) })
  try {
    const { pages } = await parser.getText()
    return pages
      .map(
        (page) =>
          new Document({
            pageContent: page.text.trim(),
            metadata: { loc: { pageNumber: page.num } },
          }),
      )
      .filter((doc) => doc.pageContent.length > 0)
  } finally {
    await parser.destroy()
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return jsonError('Forbidden', 403)

  const { isAuthenticated, userId } = await auth()
  if (!isAuthenticated || !userId) return jsonError('Unauthorized', 401)

  let dbUser = await prisma.user.findUnique({
    where: { clerkId: userId },
    select: { id: true, plan: true },
  })
  if (!dbUser) {
    const synced = await syncAuthenticatedUser()
    if (!synced.ok) return synced.response
    dbUser = { id: synced.user.id, plan: synced.user.plan }
  }

  const limit = await checkPlanRateLimit('resume', dbUser.plan, userId)
  if (!limit.allowed) return limit.response

  const formData = await request.formData().catch(() => null)
  const file = formData?.get('file')
  if (!(file instanceof File)) return jsonError('A PDF file is required', 400)

  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (!isPdf) return jsonError('Only PDF files are supported', 400)
  if (file.size === 0 || file.size > MAX_RESUME_BYTES) {
    return jsonError('PDF must be between 1 byte and 5 MB', 400)
  }

  const geminiApiKey = process.env.GEMINI_API_KEY
  if (!geminiApiKey) return jsonError('GEMINI_API_KEY is not configured', 500)

  const fileBuffer = Buffer.from(await file.arrayBuffer())
  const storageKey = buildResumeStorageKey(dbUser.id, file.name)
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`))
      }

      try {
        const rawDocs = await extractPdfDocs(fileBuffer)
        const rawText = rawDocs.map((d) => d.pageContent).join('\n\n').trim()
        if (!rawText) {
          sendEvent({ type: 'error', error: 'Could not extract text from PDF.' })
          controller.close()
          return
        }

        const docs = await splitter.splitDocuments(rawDocs)
        const embeddings = new GoogleGenerativeAIEmbeddings({
          apiKey: geminiApiKey,
          model: 'gemini-embedding-2',
          outputDimensionality: 768,
        })

        // Emit first chunk immediately so the interviewer can open with summary/skills
        const firstDoc = docs[0]
        const firstVectorPromise = firstDoc
          ? embeddings.embedQuery(firstDoc.pageContent)
          : Promise.resolve([] as number[])

        const remainingDocs = docs.slice(1)
        const remainingVectorsPromise =
          remainingDocs.length > 0
            ? embeddings.embedDocuments(remainingDocs.map((d) => d.pageContent))
            : Promise.resolve([] as number[][])

        const extractor = createStructuredModel(extractedResumeSchema, { temperature: 0 })
        const structuredPromise = extractor.invoke([
          { role: 'system', content: RESUME_EXTRACTION_SYSTEM_PROMPT },
          { role: 'user', content: rawText },
        ])
        const uploadPromise = uploadsBucket.upload(storageKey, fileBuffer, {
          contentType: 'application/pdf',
        })

        const firstVector = await firstVectorPromise
        if (firstDoc) {
          sendEvent({
            type: 'first_chunk',
            chunk: {
              index: 0,
              section: `page_${firstDoc.metadata?.loc?.pageNumber ?? 1}`,
              content: firstDoc.pageContent,
              embeddingDimensions: firstVector.length,
            },
          })
        }

        const [remainingVectors, structuredJson] = await Promise.all([
          remainingVectorsPromise,
          structuredPromise,
          uploadPromise,
        ])

        const allVectors = firstDoc ? [firstVector, ...remainingVectors] : []
        const allChunks = docs.map((doc, index) => ({
          index,
          section: `page_${doc.metadata?.loc?.pageNumber ?? 1}`,
          content: doc.pageContent,
          embedding: allVectors[index] ?? [],
        }))

        const fileUrl = await uploadsBucket.url(storageKey, { expiresIn: 3600 })
        const resume = await prisma.resume.create({
          data: {
            userId: dbUser.id,
            fileName: file.name,
            storageKey,
            fileUrl,
            fileSize: file.size,
            mimeType: 'application/pdf',
            rawText,
            structuredJson: structuredJson as Prisma.InputJsonValue,
          },
          select: {
            id: true,
            userId: true,
            fileName: true,
            storageKey: true,
            fileUrl: true,
            fileSize: true,
            structuredJson: true,
            createdAt: true,
          },
        })

        if (allChunks.length > 0) {
          const values = allChunks.map((chunk) => {
            const vectorLiteral = `[${chunk.embedding.join(',')}]`
            return Prisma.sql`(${randomUUID()}, ${resume.id}, ${chunk.section}, ${chunk.content}, ${vectorLiteral}::vector(768))`
          })
          await prisma.$executeRaw`
            INSERT INTO "ResumeChunk" ("id", "resumeId", "section", "content", "embedding")
            VALUES ${Prisma.join(values)}
          `
        }

        sendEvent({
          type: 'complete',
          resume,
          chunkCount: allChunks.length,
        })
        controller.close()
      } catch (error) {
        sendEvent({
          type: 'error',
          error: error instanceof Error ? error.message : 'Unable to process resume',
        })
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}
