import axios, { AxiosError } from 'axios'
import type { StoredResume } from '@/store/resume-store'

export type ResumeChunkPreview = {
  index: number
  section: string
  content: string
  embeddingDimensions: number
  embeddingPreview: number[]
}

export type UploadResumeResponse = {
  resume: StoredResume
  chunkCount: number
  chunks: ResumeChunkPreview[]
  rawTextPreview: string
}

export type ResumeStreamEvent =
  | {
      type: 'first_chunk'
      chunk: { index: number; section: string; content: string; embeddingDimensions: number }
    }
  | {
      type: 'complete'
      resume: StoredResume
      chunkCount: number
    }
  | {
      type: 'error'
      error: string
    }

function getAxiosErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as { error?: string } | undefined
    return data?.error ?? error.message ?? fallback
  }
  return error instanceof Error ? error.message : fallback
}

export async function fetchUserResumes(): Promise<StoredResume[]> {
  try {
    const { data } = await axios.get<{ resumes: StoredResume[] }>('/api/resumes', {
      headers: { 'Cache-Control': 'no-store' },
    })
    return data.resumes
  } catch (error) {
    throw new Error(getAxiosErrorMessage(error, 'Failed to fetch resumes'))
  }
}

export async function uploadResumePdf(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<UploadResumeResponse> {
  const formData = new FormData()
  formData.append('file', file)

  try {
    const { data } = await axios.post<UploadResumeResponse>('/api/resumes', formData, {
      onUploadProgress: (event) => {
        if (!onProgress || !event.total) return
        const percent = Math.min(100, Math.round((event.loaded * 100) / event.total))
        onProgress(percent)
      },
    })
    return data
  } catch (error) {
    throw new Error(getAxiosErrorMessage(error, 'Failed to process resume PDF'))
  }
}

export async function streamResumePdf(
  file: File,
  onEvent: (event: ResumeStreamEvent) => void,
): Promise<void> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch('/api/resumes/stream', {
    method: 'POST',
    body: formData,
  })

  if (!response.ok || !response.body) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(payload?.error ?? 'Failed to stream resume processing')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const parsed = JSON.parse(trimmed) as ResumeStreamEvent
      onEvent(parsed)
    }
  }
}

export async function deleteResume(id: string): Promise<{ deletedId: string }> {
  try {
    const { data } = await axios.delete<{ deletedId: string }>(`/api/resumes/${id}`)
    return data
  } catch (error) {
    throw new Error(getAxiosErrorMessage(error, 'Failed to delete resume'))
  }
}
