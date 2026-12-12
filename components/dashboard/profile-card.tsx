'use client'

import { useState } from 'react'
import { UserAvatar, useClerk, useUser as useClerkUser } from '@clerk/nextjs'
import { IconLogout } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { useResumeStore } from '@/store/resume-store'
import { useUser, useUserStore } from '@/store/user-store'

export function ProfileCard() {
  const { signOut } = useClerk()
  const { user: clerkUser, isLoaded } = useClerkUser()
  const dbUser = useUser()
  const clearUser = useUserStore((s) => s.clearUser)
  const clearResumes = useResumeStore((s) => s.clearResumes)
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    clearUser()
    clearResumes()
    await signOut({ redirectUrl: '/login' })
  }

  const displayName =
    clerkUser?.fullName ||
    dbUser?.name ||
    clerkUser?.primaryEmailAddress?.emailAddress ||
    dbUser?.email ||
    'Account'

  const email =
    clerkUser?.primaryEmailAddress?.emailAddress || dbUser?.email || ''

  return (
    <section className="rounded-3xl border border-neutral-200 bg-white p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <UserAvatar
            rounded
            fallback={
              <span className="flex size-12 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
                {isLoaded ? displayName[0]?.toUpperCase() ?? 'A' : 'A'}
              </span>
            }
          />
          <div className="min-w-0">
            <h2 className="truncate font-display text-xl font-semibold text-neutral-900">
              {displayName}
            </h2>
            {email && (
              <p className="truncate font-mono text-sm text-neutral-600">
                {email}
              </p>
            )}
            {dbUser && (
              <p className="mt-1 font-mono text-xs text-neutral-500">
                {dbUser.plan} plan · {dbUser.provider}
              </p>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={signingOut}
          disabled={signingOut}
          onClick={handleSignOut}
        >
          <IconLogout aria-hidden="true" className="size-4" data-icon="inline-start" />
          Log out
        </Button>
      </div>
    </section>
  )
}
