'use client'

import { Suspense } from 'react'
import { useRouter } from 'next/navigation'
import { HandleSSOCallback } from '@clerk/nextjs'
import { syncLoginUser } from '@/lib/api/user'

export default function SSOCallbackPage() {
  const router = useRouter()

  return (
    <Suspense fallback={<p role="status" className="p-8 text-center">Completing sign-in...</p>}>
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          void syncLoginUser().catch(() => {})
          const url = decorateUrl('/dashboard')
          if (url.startsWith('http')) {
            window.location.href = url
          } else {
            router.replace(url)
          }
        }}
        navigateToSignIn={() => router.replace('/login')}
        navigateToSignUp={() => router.replace('/signup')}
      />
    </Suspense>
  )
}
