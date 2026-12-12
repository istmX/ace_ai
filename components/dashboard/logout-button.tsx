'use client'

import { useState } from 'react'
import { useClerk } from '@clerk/nextjs'
import { IconLogout } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { useResumeStore } from '@/store/resume-store'
import { useUserStore } from '@/store/user-store'

export function LogoutButton() {
  const { signOut } = useClerk()
  const clearUser = useUserStore((s) => s.clearUser)
  const clearResumes = useResumeStore((s) => s.clearResumes)
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    clearUser()
    clearResumes()
    await signOut({ redirectUrl: '/login' })
  }

  return (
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
  )
}
