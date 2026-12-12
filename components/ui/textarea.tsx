'use client'

import * as React from 'react'
import { twMerge } from 'tailwind-merge'

const cn = (...classes: Array<string | false | null | undefined>) =>
  twMerge(classes.filter(Boolean).join(' '))

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string
  helperText?: string
  error?: string
  wrapperClassName?: string
  rightLabelContent?: React.ReactNode
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      id,
      label,
      helperText,
      error,
      wrapperClassName,
      rightLabelContent,
      className,
      rows = 4,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId()
    const textareaId = id ?? generatedId
    const hintId = error ? `${textareaId}-error` : helperText ? `${textareaId}-hint` : undefined

    return (
      <div className={cn('flex w-full flex-col gap-1.5', wrapperClassName)}>
        {(label || rightLabelContent) && (
          <div className="flex items-center justify-between gap-2">
            {label && (
              <label
                htmlFor={textareaId}
                className="font-mono text-xs font-medium text-neutral-700"
              >
                {label}
              </label>
            )}
            {rightLabelContent}
          </div>
        )}

        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={hintId}
          className={cn(
            'w-full resize-none rounded-2xl border bg-white/90 px-4 py-3 font-mono text-sm leading-6 text-neutral-900 placeholder:text-neutral-500',
            'transition-[border-color,background-color,box-shadow] duration-150',
            'focus:bg-white focus:outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20',
            error ? 'border-red-400 focus-visible:border-red-500 focus-visible:ring-red-200' : 'border-neutral-400',
            'disabled:cursor-not-allowed disabled:opacity-55',
            className,
          )}
          {...props}
        />

        {error ? (
          <p id={`${textareaId}-error`} role="alert" className="font-mono text-xs text-red-600">
            {error}
          </p>
        ) : helperText ? (
          <p id={`${textareaId}-hint`} className="font-mono text-xs text-neutral-600">
            {helperText}
          </p>
        ) : null}
      </div>
    )
  },
)
Textarea.displayName = 'Textarea'
