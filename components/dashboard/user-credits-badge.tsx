'use client'

import { useUser, useUserLoading } from '@/store/user-store'

export function UserCreditsBadge() {
  const user = useUser()
  const isLoading = useUserLoading()

  if (isLoading && !user) {
    return (
      <span
        aria-hidden="true"
        className="h-7 w-28 animate-pulse rounded-full bg-neutral-200/70"
      />
    )
  }

  if (!user) return null

  return (
    <div className="flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-1 font-mono text-xs text-neutral-700">
      <span className="rounded-full bg-brand/10 px-2 py-0.5 font-semibold text-brand">
        {user.plan}
      </span>
      <span>{user.creditsBalance} credits</span>
    </div>
  )
}
