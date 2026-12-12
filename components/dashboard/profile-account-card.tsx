'use client'

import { useState, type FormEvent } from 'react'
import { useUpdateUser } from '@/hooks/use-current-user'
import { useUser, useUserLoading } from '@/store/user-store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function ProfileAccountCard() {
  const user = useUser()
  const isLoading = useUserLoading()
  const updateUser = useUpdateUser()
  const [draftName, setDraftName] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)

  const currentName = draftName ?? user?.name ?? ''

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavedMessage(null)

    try {
      const updated = await updateUser.mutateAsync({ name: currentName })
      setDraftName(updated.name ?? '')
      setSavedMessage('Profile saved.')
    } catch {
      // Error is exposed via updateUser.error
    }
  }

  if (isLoading && !user) {
    return (
      <div className="rounded-3xl border bg-card p-6">
        <div className="h-5 w-40 animate-pulse rounded bg-neutral-200/70" />
        <div className="mt-4 h-10 w-full max-w-sm animate-pulse rounded-xl bg-neutral-200/70" />
      </div>
    )
  }

  if (!user) return null

  return (
    <section
      aria-labelledby="workspace-account-heading"
      className="rounded-3xl border bg-card p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2
            id="workspace-account-heading"
            className="font-display text-lg font-semibold text-neutral-900"
          >
            Workspace account
          </h2>
          <p className="mt-1 font-mono text-xs text-neutral-600">
            {user.email} · {user.provider} · {user.plan} plan
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-wrap items-end gap-3">
        <div className="w-full max-w-sm">
          <label
            htmlFor="workspace-display-name"
            className="mb-1.5 block font-mono text-xs font-medium text-neutral-700"
          >
            Display name
          </label>
          <Input
            id="workspace-display-name"
            name="name"
            value={currentName}
            maxLength={120}
            placeholder="Your name"
            onChange={(e) => {
              setDraftName(e.target.value)
              setSavedMessage(null)
            }}
          />
        </div>
        <Button
          type="submit"
          size="sm"
          loading={updateUser.isPending}
          disabled={updateUser.isPending}
        >
          Save name
        </Button>
      </form>

      {updateUser.error && (
        <p role="alert" className="mt-3 font-mono text-xs text-red-600">
          {updateUser.error instanceof Error ? updateUser.error.message : 'Unable to update profile'}
        </p>
      )}
      {savedMessage && (
        <p role="status" className="mt-3 font-mono text-xs text-emerald-700">
          {savedMessage}
        </p>
      )}
    </section>
  )
}
