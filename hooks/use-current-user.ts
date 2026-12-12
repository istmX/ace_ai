'use client'

import { useEffect } from 'react'
import { useAuth } from '@clerk/nextjs'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchCurrentUser, updateCurrentUser } from '@/lib/api/user'
import { useUserStore } from '@/store/user-store'

export const CURRENT_USER_QUERY_KEY = ['current-user'] as const

/**
 * Fetches the authenticated user from `/api/user` with TanStack Query
 * and keeps the global Zustand `useUserStore` synchronized.
 */
export function useCurrentUser() {
  const { isLoaded, isSignedIn } = useAuth()
  const queryClient = useQueryClient()
  const setUser = useUserStore((s) => s.setUser)
  const setLoading = useUserStore((s) => s.setLoading)
  const setError = useUserStore((s) => s.setError)
  const clearUser = useUserStore((s) => s.clearUser)

  const enabled = isLoaded && Boolean(isSignedIn)

  const query = useQuery({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: fetchCurrentUser,
    enabled,
  })

  useEffect(() => {
    if (!isLoaded) return

    if (!isSignedIn) {
      clearUser()
      queryClient.removeQueries({ queryKey: CURRENT_USER_QUERY_KEY })
      return
    }

    setLoading(query.isPending || query.isFetching)

    if (query.data) {
      setUser(query.data)
    } else if (query.error) {
      setError(query.error instanceof Error ? query.error.message : 'Unable to load user')
    }
  }, [
    isLoaded,
    isSignedIn,
    query.data,
    query.error,
    query.isPending,
    query.isFetching,
    setUser,
    setLoading,
    setError,
    clearUser,
    queryClient,
  ])

  return {
    ...query,
    user: query.data ?? null,
  }
}

/**
 * Updates the authenticated user's profile via `PATCH /api/user`
 * and updates both TanStack Query cache and Zustand store.
 */
export function useUpdateUser() {
  const queryClient = useQueryClient()
  const setUser = useUserStore((s) => s.setUser)

  return useMutation({
    mutationFn: updateCurrentUser,
    onSuccess: (updatedUser) => {
      setUser(updatedUser)
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, updatedUser)
    },
  })
}
