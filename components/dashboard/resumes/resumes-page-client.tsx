'use client'

import { useState } from 'react'
import { MotionConfig } from 'motion/react'
import { IconFileText } from '@tabler/icons-react'
import { PdfUploader } from '@/components/dashboard/practice/pdf-uploader'
import { ExtractedResumeView } from '@/components/dashboard/practice/extracted-resume-view'
import { Button } from '@/components/ui/button'
import { InlineIcon } from '@/components/ui/inline-icon'
import { useUploadResume, useUserResumes } from '@/hooks/use-resumes'
import type { UploadResumeResponse } from '@/lib/api/resume'
import { useResumes } from '@/store/resume-store'

export function ResumesPageClient() {
  useUserResumes()
  const resumes = useResumes()
  const uploadMutation = useUploadResume()

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isAnimatingUpload, setIsAnimatingUpload] = useState(false)
  const [latestOutput, setLatestOutput] = useState<UploadResumeResponse | null>(null)

  async function handleProcess() {
    if (!selectedFile || isAnimatingUpload || uploadMutation.isPending) return
    const result = await uploadMutation.mutateAsync(selectedFile)
    setLatestOutput(result)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-8">
          <div className="flex items-start gap-3">
            <InlineIcon color="var(--brand-primary)" className="mx-0 size-9 shrink-0 rounded-xl">
              <IconFileText aria-hidden="true" className="size-5" />
            </InlineIcon>
            <div>
              <h2 className="font-display text-lg font-semibold text-neutral-900">
                Upload & test resume agent
              </h2>
              <p className="mt-1 font-mono text-xs leading-5 text-neutral-600 sm:text-sm">
                Uploads your PDF to Neon Object Storage, chunks & embeds with Gemini Embedding 2, and extracts structured JSON with Groq (Gemini fallback).
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <PdfUploader
              file={selectedFile}
              onFileChange={setSelectedFile}
              onUploadStateChange={setIsAnimatingUpload}
            />

            <div className="flex flex-wrap items-center justify-end gap-3">
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!selectedFile || isAnimatingUpload || uploadMutation.isPending}
                loading={uploadMutation.isPending}
                onClick={handleProcess}
              >
                {uploadMutation.isPending
                  ? uploadMutation.uploadPercent < 100
                    ? `Uploading PDF (${uploadMutation.uploadPercent}%)...`
                    : 'Chunking & extracting with AI...'
                  : 'Run resume agent'}
              </Button>
            </div>

            {uploadMutation.isPending && (
              <div className="rounded-2xl border border-neutral-200 bg-neutral-50/80 p-3.5">
                <div className="flex items-center justify-between font-mono text-xs text-neutral-700">
                  <span>
                    {uploadMutation.uploadPercent < 100
                      ? 'Uploading PDF to Neon Object Storage...'
                      : 'Running PDF parser, Gemini Embedding 2, and Groq extraction...'}
                  </span>
                  <span className="tabular-nums">{uploadMutation.uploadPercent}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
                  <div
                    className="h-full rounded-full bg-brand transition-[width] duration-200"
                    style={{ width: `${Math.max(8, uploadMutation.uploadPercent)}%` }}
                  />
                </div>
              </div>
            )}

            {uploadMutation.error && (
              <p role="alert" className="font-mono text-xs text-red-600">
                {uploadMutation.error instanceof Error
                  ? uploadMutation.error.message
                  : 'Failed to process resume'}
              </p>
            )}
          </div>
        </section>

        {latestOutput && selectedFile && (
          <div className="space-y-4">
            <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
              <h3 className="font-display text-base font-semibold text-neutral-900">
                Agent output
              </h3>
              <p className="mt-1 font-mono text-xs text-neutral-600">
                Stored at {latestOutput.resume.storageKey} · {latestOutput.chunkCount} chunks embedded (768-dim)
              </p>
              <pre className="mt-4 max-h-72 overflow-auto rounded-2xl border border-neutral-200 bg-neutral-50 p-4 font-mono text-xs leading-5 text-neutral-800">
                {JSON.stringify(latestOutput.resume.structuredJson, null, 2)}
              </pre>
            </section>

            <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
              <h3 className="font-display text-base font-semibold text-neutral-900">
                Created chunks ({latestOutput.chunks.length})
              </h3>
              <p className="mt-1 font-mono text-xs text-neutral-600">
                Split with RecursiveCharacterTextSplitter and embedded with Gemini Embedding 2.
              </p>
              <div className="mt-4 space-y-3">
                {latestOutput.chunks.map((chunk) => (
                  <article
                    key={`${chunk.section}-${chunk.index}`}
                    className="rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold text-neutral-900">
                        Chunk #{chunk.index + 1} · {chunk.section}
                      </span>
                      <span className="font-mono text-[11px] text-neutral-500">
                        {chunk.content.length} chars · {chunk.embeddingDimensions}-dim vector
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap font-mono text-xs leading-5 text-neutral-800">
                      {chunk.content}
                    </p>
                    <p className="mt-2 truncate font-mono text-[11px] text-neutral-500">
                      vec[0..5]: [{chunk.embeddingPreview.map((v) => v.toFixed(4)).join(', ')}]
                    </p>
                  </article>
                ))}
              </div>
            </section>

            <ExtractedResumeView
              file={selectedFile}
              extracted={latestOutput.resume.structuredJson}
              onUploadAnother={() => {
                setSelectedFile(null)
                setLatestOutput(null)
              }}
            />
          </div>
        )}

        {resumes.length > 0 && !latestOutput && (
          <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-6">
            <h3 className="font-display text-base font-semibold text-neutral-900">
              Saved resumes ({resumes.length})
            </h3>
            <ul className="mt-4 space-y-2.5">
              {resumes.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-200 bg-neutral-50/70 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-medium text-neutral-900">
                      {item.fileName}
                    </p>
                    <p className="truncate font-mono text-[11px] text-neutral-500">
                      {item.storageKey}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-neutral-600">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </MotionConfig>
  )
}
