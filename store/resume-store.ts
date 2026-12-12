import { create } from 'zustand'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'

export type StoredResume = {
  id: string
  userId: string
  fileName: string
  storageKey: string
  fileUrl: string
  fileSize: number | null
  createdAt: string
  structuredJson?: ExtractedResumeData | null
}

type ResumeState = {
  resumes: StoredResume[]
  activeResumeId: string | null
  isUploading: boolean
  setResumes: (resumes: StoredResume[]) => void
  addResume: (resume: StoredResume) => void
  removeResume: (id: string) => void
  setActiveResume: (id: string | null) => void
  setUploading: (isUploading: boolean) => void
  clearResumes: () => void
}

export const useResumeStore = create<ResumeState>((set) => ({
  resumes: [],
  activeResumeId: null,
  isUploading: false,
  setResumes: (resumes) =>
    set((state) => ({
      resumes,
      activeResumeId: state.activeResumeId ?? resumes[0]?.id ?? null,
    })),
  addResume: (resume) =>
    set((state) => ({
      resumes: [resume, ...state.resumes.filter((r) => r.id !== resume.id)],
      activeResumeId: resume.id,
    })),
  removeResume: (id) =>
    set((state) => {
      const remaining = state.resumes.filter((r) => r.id !== id)
      return {
        resumes: remaining,
        activeResumeId:
          state.activeResumeId === id ? (remaining[0]?.id ?? null) : state.activeResumeId,
      }
    }),
  setActiveResume: (activeResumeId) => set({ activeResumeId }),
  setUploading: (isUploading) => set({ isUploading }),
  clearResumes: () => set({ resumes: [], activeResumeId: null, isUploading: false }),
}))

export const useResumes = () => useResumeStore((s) => s.resumes)
export const useActiveResume = () =>
  useResumeStore((s) => s.resumes.find((r) => r.id === s.activeResumeId) ?? null)
