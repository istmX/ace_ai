'use client'

import { useRouter } from 'next/navigation'
import { IconMicrophone } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'

type StartPracticeButtonProps = {
  label?: string
  disabled?: boolean
}

export function StartPracticeButton({
  label = 'Start a practice interview',
  disabled = false,
}: StartPracticeButtonProps) {
  const router = useRouter()

  return (
    <Button
      variant="primary"
      size="sm"
      disabled={disabled}
      onClick={() => router.push('/dashboard/practice')}
    >
      <IconMicrophone aria-hidden="true" className="size-4" data-icon="inline-start" />
      {label}
    </Button>
  )
}
