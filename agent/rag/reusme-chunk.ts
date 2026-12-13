import { Document } from '@langchain/core/documents'
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters'
import { PDFParse } from 'pdf-parse'
import { z } from 'zod'
import { createStructuredModel, embedDocumentsWithFallback } from '@/agent/llm'
import { RESUME_EXTRACTION_SYSTEM_PROMPT } from '@/agent/prompts'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'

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

export type ResumeChunkWithEmbedding = {
  section: string
  content: string
  embedding: number[]
}

export type ProcessedResumeResult = {
  rawText: string
  chunks: ResumeChunkWithEmbedding[]
  structuredJson: ExtractedResumeData
}

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 500,
  chunkOverlap: 80,
})

async function loadPdfDocuments(pdfBlob: Blob): Promise<Document[]> {
  const bytes = new Uint8Array(await pdfBlob.arrayBuffer())
  const parser = new PDFParse({ data: bytes })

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

/**
 * Extracts text from a resume PDF Blob, then runs chunking + Gemini Embedding 2
 * in parallel with structured resume extraction (Groq primary, Gemini fallback).
 */
export async function processResumePdf(pdfBlob: Blob): Promise<ProcessedResumeResult> {
  const rawDocs = await loadPdfDocuments(pdfBlob)
  const rawText = rawDocs.map((doc) => doc.pageContent).join('\n\n').trim()

  if (!rawText) {
    throw new Error('Could not extract text from PDF. Ensure the PDF contains selectable text.')
  }

  console.info('[resume-chunk] Extracted PDF text', {
    pages: rawDocs.length,
    chars: rawText.length,
  })

  const extractor = createStructuredModel(extractedResumeSchema, {
    temperature: 0,
  })

  const [chunks, structuredJson] = await Promise.all([
    (async () => {
      const docs = await splitter.splitDocuments(rawDocs)
      if (docs.length === 0) return []

      const vectors = await embedDocumentsWithFallback(
        docs.map((doc) => doc.pageContent),
      )

      console.info('[resume-chunk] Embedded resume chunks', {
        chunkCount: docs.length,
        dimensions: vectors[0]?.length ?? 0,
      })

      return docs.map((doc, index) => ({
        section: `page_${doc.metadata?.loc?.pageNumber ?? 1}`,
        content: doc.pageContent,
        embedding: vectors[index] ?? [],
      }))
    })(),
    extractor.invoke([
      { role: 'system', content: RESUME_EXTRACTION_SYSTEM_PROMPT },
      { role: 'user', content: rawText },
    ]),
  ])

  console.info('[resume-chunk] Structured extraction complete', {
    skillsCount: structuredJson.skills.length,
    experienceCount: structuredJson.experience.length,
    educationCount: structuredJson.education.length,
  })

  return {
    rawText,
    chunks,
    structuredJson: structuredJson as ExtractedResumeData,
  }
}
