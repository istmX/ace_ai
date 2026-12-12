'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useSignIn, useSignUp } from '@clerk/nextjs'
import { IconBrandGithubFilled } from '@tabler/icons-react'
import { AuthLayout } from '@/components/auth-layout'
import { syncLoginUser, syncRegisterUser } from '@/lib/api/user'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type AuthPageProps = {
  mode: 'login' | 'signup'
}

type SecondFactor = 'email_code' | 'phone_code' | 'totp' | 'backup_code'

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="h-4 w-4">
      <path fill="var(--google-blue)" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11.1c-.5 2.6-2 4.9-4.3 6.4l7 5.4c4.1-3.8 5.8-9.4 5.8-15.5Z" />
      <path fill="var(--google-green)" d="M24 44c5.6 0 10.3-1.8 13.8-4.9l-7-5.4c-1.9 1.3-4.3 2.1-6.8 2.1-5.2 0-9.6-3.5-11.2-8.3l-7.2 5.5C9 39.6 16 44 24 44Z" />
      <path fill="var(--google-yellow)" d="M12.8 27.5a12.5 12.5 0 0 1 0-7.9L5.6 14c-3.1 6.2-3.1 13.6 0 19.8Z" />
      <path fill="var(--google-red)" d="M24 9.4c3.1 0 5.9 1.1 8.1 3.2l6.1-6.1C34.5 2.9 29.7 1 24 1 16 1 9 5.4 5.6 14l7.2 5.6C14.4 12.8 18.8 9.4 24 9.4Z" />
    </svg>
  )
}

export function AuthPage({ mode }: AuthPageProps) {
  const isLogin = mode === 'login'
  const router = useRouter()
  const { signIn, fetchStatus: signInFetchStatus } = useSignIn()
  const { signUp, fetchStatus: signUpFetchStatus } = useSignUp()
  const [step, setStep] = useState<'credentials' | 'verify-email' | 'second-factor'>('credentials')
  const [secondFactor, setSecondFactor] = useState<SecondFactor | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [socialLoading, setSocialLoading] = useState<'google' | 'github' | null>(null)
  const [email, setEmail] = useState('')

  const isLoading = signInFetchStatus === 'fetching' || signUpFetchStatus === 'fetching' || socialLoading !== null

  function showError(error: { message: string } | null) {
    if (error) setErrorMessage(error.message)
    return error !== null
  }

  function goToDashboard(decorateUrl: (url: string) => string) {
    const url = decorateUrl('/dashboard')
    if (url.startsWith('http')) {
      window.location.href = url
    } else {
      router.replace(url)
    }
  }

  async function syncUserToDatabase(mode: 'login' | 'register') {
    try {
      if (mode === 'login') {
        await syncLoginUser()
      } else {
        await syncRegisterUser()
      }
    } catch {
      // Dashboard/session sync will also ensure the user record is provisioned.
    }
  }

  async function finalizeSignIn() {
    if (!signIn) return
    const { error } = await signIn.finalize({
      navigate: ({ decorateUrl }) => {
        void syncUserToDatabase('login')
        goToDashboard(decorateUrl)
      },
    })
    showError(error)
  }

  async function finalizeSignUp() {
    if (!signUp) return
    const { error } = await signUp.finalize({
      navigate: ({ decorateUrl }) => {
        void syncUserToDatabase('register')
        goToDashboard(decorateUrl)
      },
    })
    showError(error)
  }

  async function handleCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    const formData = new FormData(event.currentTarget)
    const formEmail = String(formData.get('email') ?? '')
    const password = String(formData.get('password') ?? '')
    setEmail(formEmail)

    if (isLogin) {
      if (!signIn) return
      const { error } = await signIn.password({ identifier: formEmail, password })
      if (showError(error)) return

      if (signIn.status === 'complete') {
        await finalizeSignIn()
        return
      }

      if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust') {
        const factor = signIn.supportedSecondFactors.find(({ strategy }) =>
          strategy === 'email_code' || strategy === 'phone_code' || strategy === 'totp' || strategy === 'backup_code',
        )
        if (!factor || factor.strategy === 'email_link' || factor.strategy === 'passkey') {
          setErrorMessage('This account requires a verification method that is not available here.')
          return
        }

        setSecondFactor(factor.strategy)
        if (factor.strategy === 'email_code') {
          const result = await signIn.mfa.sendEmailCode()
          if (showError(result.error)) return
        } else if (factor.strategy === 'phone_code') {
          const result = await signIn.mfa.sendPhoneCode()
          if (showError(result.error)) return
        }
        setStep('second-factor')
        return
      }

      setErrorMessage('Sign-in needs another step. Try resetting your password or contact support.')
      return
    }

    if (!signUp) return
    const name = String(formData.get('name') ?? '').trim()
    const { error } = await signUp.password({
      emailAddress: formEmail,
      password,
      firstName: name,
    })
    if (showError(error)) return

    if (signUp.status === 'complete') {
      await finalizeSignUp()
      return
    }

    const verification = await signUp.verifications.sendEmailCode()
    if (showError(verification.error)) return
    setStep('verify-email')
  }

  async function handleEmailVerification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    if (!signUp) return
    const code = String(new FormData(event.currentTarget).get('code') ?? '')
    const { error } = await signUp.verifications.verifyEmailCode({ code })
    if (showError(error)) return

    if (signUp.status === 'complete') {
      await finalizeSignUp()
    } else {
      setErrorMessage('Email verified, but your account needs another step. Please try signing in.')
    }
  }

  async function handleSecondFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    if (!signIn || !secondFactor) return
    const code = String(new FormData(event.currentTarget).get('code') ?? '')
    let error: { message: string } | null = null

    if (secondFactor === 'email_code') {
      ({ error } = await signIn.mfa.verifyEmailCode({ code }))
    } else if (secondFactor === 'phone_code') {
      ({ error } = await signIn.mfa.verifyPhoneCode({ code }))
    } else if (secondFactor === 'totp') {
      ({ error } = await signIn.mfa.verifyTOTP({ code }))
    } else {
      ({ error } = await signIn.mfa.verifyBackupCode({ code }))
    }
    if (showError(error)) return

    if (signIn.status === 'complete') {
      await finalizeSignIn()
    } else {
      setErrorMessage('The verification code was accepted, but sign-in is not complete.')
    }
  }

  async function handleSocialSignIn(provider: 'google' | 'github') {
    setErrorMessage(null)
    setSocialLoading(provider)
    const auth = isLogin ? signIn : signUp
    if (!auth) {
      setSocialLoading(null)
      return
    }

    const { error } = await auth.sso({
      strategy: `oauth_${provider}`,
      redirectUrl: '/dashboard',
      redirectCallbackUrl: '/sso-callback',
    })
    setSocialLoading(null)
    showError(error)
  }

  const heading = step === 'verify-email'
    ? 'Check your email.'
    : step === 'second-factor'
      ? 'Verify it’s you.'
      : isLogin
        ? 'Sign in'
        : 'Create your account'

  return (
    <AuthLayout
      heading={isLogin ? 'Welcome back to Ace.' : 'Get ready to ace your next interview.'}
      description={isLogin
        ? 'Pick up your interview preparation where you left off.'
        : 'Build confidence, practice your answers, and take the next step in your career.'}
    >
      <div className="w-full max-w-[420px]">
        <div className="mb-8">
          <h2 className="font-display text-3xl font-medium tracking-tight">{heading}</h2>
          <p className="mt-2 text-sm text-body">
            {step === 'verify-email'
              ? `Enter the verification code sent to ${email}.`
              : step === 'second-factor'
                ? `Enter the verification code for ${email}.`
                : isLogin
                  ? 'Enter your details to continue.'
                  : 'Start preparing for your next interview.'}
          </p>
        </div>

        {step === 'credentials' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                width="full"
                className="gap-2 font-mono"
                loading={socialLoading === 'google'}
                disabled={isLoading}
                onClick={() => handleSocialSignIn('google')}
              >
                <GoogleMark />
                Google
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                width="full"
                className="gap-2 font-mono"
                loading={socialLoading === 'github'}
                disabled={isLoading}
                onClick={() => handleSocialSignIn('github')}
              >
                <IconBrandGithubFilled className="h-4 w-4" />
                GitHub
              </Button>
            </div>

            <div className="my-6 flex items-center gap-3 text-xs text-subtle">
              <span className="h-px flex-1 bg-neutral-300" />
              or continue with email
              <span className="h-px flex-1 bg-neutral-300" />
            </div>

            <form onSubmit={handleCredentials} className="flex flex-col gap-5">
              {!isLogin && (
                <Input label="Name" name="name" type="text" autoComplete="name" placeholder="Your name" tone="light" className="font-mono" required disabled={isLoading} />
              )}
              <Input label="Email" name="email" type="email" autoComplete="email" placeholder="you@example.com" tone="light" className="font-mono" required disabled={isLoading} />
              <Input
                label="Password"
                name="password"
                type="password"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                placeholder="Enter your password"
                tone="light"
                className="font-mono"
                required
                disabled={isLoading}
                labelRight={isLogin ? (
                  <Link
                    href="/forgot-password"
                    className="rounded-sm text-xs text-body underline-offset-4 hover:text-neutral-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    Forgot password?
                  </Link>
                ) : undefined}
              />
              {!isLogin && <div id="clerk-captcha" />}
              <Button type="submit" variant="primary" size="md" width="full" color="var(--brand-primary)" className="mt-1 font-mono" loading={isLoading} disabled={isLoading}>
                {isLogin ? 'Sign in' : 'Create account'}
              </Button>
            </form>

            <p className="mt-7 text-center text-sm text-body">
              {isLogin ? 'New to Ace? ' : 'Already have an account? '}
              <Link href={isLogin ? '/signup' : '/login'} className="font-medium text-neutral-950 underline-offset-4 hover:underline">
                {isLogin ? 'Create an account' : 'Sign in'}
              </Link>
            </p>
          </>
        )}

        {step === 'verify-email' && (
          <form onSubmit={handleEmailVerification} className="flex flex-col gap-5">
            <Input label="Verification code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="Enter the code" tone="light" className="font-mono" required disabled={isLoading} />
            <Button type="submit" variant="primary" size="md" width="full" color="var(--brand-primary)" className="font-mono" loading={isLoading} disabled={isLoading}>
              Verify email
            </Button>
            <button type="button" className="text-sm text-body underline-offset-4 hover:text-copy hover:underline" disabled={isLoading} onClick={async () => {
              setErrorMessage(null)
              if (!signUp) return
              const { error } = await signUp.verifications.sendEmailCode()
              showError(error)
            }}>
              Resend code
            </button>
          </form>
        )}

        {step === 'second-factor' && (
          <form onSubmit={handleSecondFactor} className="flex flex-col gap-5">
            <Input
              label={secondFactor === 'totp' ? 'Authenticator code' : secondFactor === 'backup_code' ? 'Backup code' : 'Verification code'}
              name="code"
              type="text"
              inputMode={secondFactor === 'backup_code' ? 'text' : 'numeric'}
              autoComplete="one-time-code"
              placeholder="Enter the code"
              tone="light"
              className="font-mono"
              required
              disabled={isLoading}
            />
            <Button type="submit" variant="primary" size="md" width="full" color="var(--brand-primary)" className="font-mono" loading={isLoading} disabled={isLoading}>
              Verify and sign in
            </Button>
          </form>
        )}

        {errorMessage && <p role="alert" className="mt-5 text-sm text-red-600">{errorMessage}</p>}
      </div>
    </AuthLayout>
  )
}
