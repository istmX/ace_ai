'use client'

import { useAuth } from '@clerk/nextjs'
import { useQuery } from '@tanstack/react-query'
import { fetchDashboardInsights, fetchUserInterviews } from '@/lib/api/dashboard'

export const DASHBOARD_INSIGHTS_QUERY_KEY = ['dashboard-insights'] as const
export const USER_INTERVIEWS_QUERY_KEY = ['user-interviews'] as const

export function useDashboardInsights() {
  const { isLoaded, isSignedIn } = useAuth()

  return useQuery({
    queryKey: DASHBOARD_INSIGHTS_QUERY_KEY,
    queryFn: fetchDashboardInsights,
    enabled: isLoaded && Boolean(isSignedIn),
  })
}

export function useUserInterviews() {
  const { isLoaded, isSignedIn } = useAuth()

  return useQuery({
    queryKey: USER_INTERVIEWS_QUERY_KEY,
    queryFn: fetchUserInterviews,
    enabled: isLoaded && Boolean(isSignedIn),
  })
}
