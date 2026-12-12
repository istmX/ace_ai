import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'

import type { InterviewLanguage, InterviewMode } from '@/lib/constants'

export type PersistedInterviewSetup = {
  sessionId: string
  interviewId?: string | null
  resumeId: string | null
  resumeName: string
  fileSize: number | null
  interviewType: string
  targetRole: string
  jobDescription: string
  interviewMode: InterviewMode
  questionCount: number
  durationMinutes: number
  language: InterviewLanguage
  extracted: ExtractedResumeData | null
  isProcessingInBackground: boolean
}

type PracticeState = {
  setup: PersistedInterviewSetup | null
  activeSession: PersistedInterviewSetup | null
  setSetup: (setup: PersistedInterviewSetup | null) => void
  patchSetup: (patch: Partial<PersistedInterviewSetup>) => void
  clearSetup: () => void
  startSession: () => void
  clearSession: () => void
}

export const usePracticeStore = create<PracticeState>()(
  persist(
    (set) => ({
      setup: null,
      activeSession: null,
      setSetup: (setup) => set({ setup }),
      patchSetup: (patch) =>
        set((state) => ({
          setup: state.setup ? { ...state.setup, ...patch } : null,
        })),
      clearSetup: () => set({ setup: null }),
      startSession: () =>
        set((state) => ({
          activeSession: state.setup,
          setup: null,
        })),
      clearSession: () => set({ activeSession: null }),
    }),
    {
      name: 'ace-practice-state',
      storage: createJSONStorage(() => sessionStorage),
    },
  ),
)
