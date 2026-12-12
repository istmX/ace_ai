import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { ExtractedResumeData } from '@/components/dashboard/practice/extracted-resume-view'

export type PersistedInterviewSetup = {
  resumeId: string | null
  resumeName: string
  fileSize: number | null
  interviewType: string
  targetRole: string
  jobDescription: string
  extracted: ExtractedResumeData | null
  isProcessingInBackground: boolean
}

type PracticeState = {
  setup: PersistedInterviewSetup | null
  setSetup: (setup: PersistedInterviewSetup | null) => void
  patchSetup: (patch: Partial<PersistedInterviewSetup>) => void
  clearSetup: () => void
}

export const usePracticeStore = create<PracticeState>()(
  persist(
    (set) => ({
      setup: null,
      setSetup: (setup) => set({ setup }),
      patchSetup: (patch) =>
        set((state) => ({
          setup: state.setup ? { ...state.setup, ...patch } : null,
        })),
      clearSetup: () => set({ setup: null }),
    }),
    {
      name: 'ace-practice-state',
      storage: createJSONStorage(() => sessionStorage),
    },
  ),
)
