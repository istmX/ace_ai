import { create } from 'zustand'
import type { AppUser } from '@/types/user'

type UserState = {
  user: AppUser | null
  isLoading: boolean
  error: string | null
  setUser: (user: AppUser | null) => void
  updateUser: (patch: Partial<AppUser>) => void
  setLoading: (isLoading: boolean) => void
  setError: (error: string | null) => void
  clearUser: () => void
}

export const useUserStore = create<UserState>((set) => ({
  user: null,
  isLoading: false,
  error: null,
  setUser: (user) => set({ user, error: null }),
  updateUser: (patch) =>
    set((state) => ({
      user: state.user ? { ...state.user, ...patch } : null,
    })),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),
  clearUser: () => set({ user: null, isLoading: false, error: null }),
}))

export const useUser = () => useUserStore((s) => s.user)
export const useUserLoading = () => useUserStore((s) => s.isLoading)
export const useUserError = () => useUserStore((s) => s.error)
