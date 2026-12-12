'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useSignIn } from '@clerk/nextjs'
import { AuthLayout } from '@/components/auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type ResetStep = 'email' | 'code' | 'password'

export default function ForgotPasswordPage() {
  const router = useRouter()
  const { signIn, fetchStatus } = useSignIn()
  const [step, setStep] = useState<ResetStep>('email')
  const [email, setEmail] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  function showError(error: { message: string } | null) {
    if (error) setErrorMessage(error.message)
    return error !== null
  }

  async function sendResetCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    if (!signIn) return
    const formEmail = String(new FormData(event.currentTarget).get('email') ?? '')
    setEmail(formEmail)

    const created = await signIn.create({ identifier: formEmail })
    if (showError(created.error)) return

    const sent = await signIn.resetPasswordEmailCode.sendCode()
    if (showError(sent.error)) return
    setStep('code')
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    if (!signIn) return
    const code = String(new FormData(event.currentTarget).get('code') ?? '')
    const { error } = await signIn.resetPasswordEmailCode.verifyCode({ code })
    if (showError(error)) return
    if (signIn.status === 'needs_new_password') {
      setStep('password')
    } else {
      setErrorMessage('The code was accepted, but the password reset is not ready yet.')
    }
  }

  async function submitNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    if (!signIn) return
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    const { error } = await signIn.resetPasswordEmailCode.submitPassword({ password })
    if (showError(error)) return
    if (signIn.status !== 'complete') {
      setErrorMessage('Your password was updated, but sign-in is not complete. Please sign in.')
      return
    }

    const result = await signIn.finalize({
      navigate: ({ decorateUrl }) => {
        const url = decorateUrl('/dashboard')
        if (url.startsWith('http')) {
          window.location.href = url
        } else {
          router.replace(url)
        }
      },
    })
    showError(result.error)
  }

  const headings: Record<ResetStep, string> = {
    email: 'Forgot your password?',
    code: 'Check your email.',
    password: 'Choose a new password.',
  }

  return (
    <AuthLayout
      heading="A fresh start is one step away."
      description="We’ll help you get back to practicing with confidence."
    >
      <div className="w-full max-w-[420px]">
        <div className="mb-8">
          <h2 className="font-display text-3xl font-medium tracking-tight">{headings[step]}</h2>
          <p className="mt-2 text-sm text-body">
            {step === 'email'
              ? 'Enter your email address and we’ll send a reset code.'
              : step === 'code'
                ? `Enter the code sent to ${email}.`
                : 'Enter a new password for your account.'}
          </p>
        </div>

        {step === 'email' && (
          <form onSubmit={sendResetCode} className="flex flex-col gap-5">
            <Input label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" tone="light" className="font-mono" required disabled={fetchStatus === 'fetching'} />
            <Button type="submit" variant="primary" size="md" width="full" color="var(--brand-primary)" className="font-mono" loading={fetchStatus === 'fetching'} disabled={fetchStatus === 'fetching'}>
              Send reset code
            </Button>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={verifyCode} className="flex flex-col gap-5">
            <Input label="Reset code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="Enter the code" tone="light" className="font-mono" required disabled={fetchStatus === 'fetching'} />
            <Button type="submit" variant="primary" size="md" width="full" color="var(--brand-primary)" className="font-mono" loading={fetchStatus === 'fetching'} disabled={fetchStatus === 'fetching'}>
              Verify code
            </Button>
            <button type="button" className="text-sm text-body underline-offset-4 hover:text-copy hover:underline" disabled={fetchStatus === 'fetching'} onClick={async () => {
              setErrorMessage(null)
              if (!signIn) return
              const { error } = await signIn.resetPasswordEmailCode.sendCode()
              showError(error)
            }}>
              Resend code
            </button>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={submitNewPassword} className="flex flex-col gap-5">
            <Input label="New password" name="password" type="password" autoComplete="new-password" placeholder="Enter a new password" tone="light" className="font-mono" required minLength={8} disabled={fetchStatus === 'fetching'} />
            <Button type="submit" variant="primary" size="md" width="full" color="var(--brand-primary)" className="font-mono" loading={fetchStatus === 'fetching'} disabled={fetchStatus === 'fetching'}>
              Update password
            </Button>
          </form>
        )}

        {errorMessage && <p role="alert" className="mt-5 text-sm text-red-600">{errorMessage}</p>}

        <p className="mt-7 text-center text-sm text-body">
          Remember your password?{' '}
          <Link href="/login" className="font-medium text-neutral-950 underline-offset-4 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}
