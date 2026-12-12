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
