'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@clerk/nextjs'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteResume, fetchUserResumes, uploadResumePdf } from '@/lib/api/resume'
import { useResumeStore } from '@/store/resume-store'

export const USER_RESUMES_QUERY_KEY = ['user-resumes'] as const

export function useUserResumes() {
  const { isLoaded, isSignedIn } = useAuth()
  const setResumes = useResumeStore((s) => s.setResumes)

  const query = useQuery({
    queryKey: USER_RESUMES_QUERY_KEY,
    queryFn: fetchUserResumes,
    enabled: isLoaded && Boolean(isSignedIn),
  })

  useEffect(() => {
    if (query.data) {
      setResumes(query.data)
    }
  }, [query.data, setResumes])

  return query
}

export function useUploadResume() {
  const queryClient = useQueryClient()
  const addResume = useResumeStore((s) => s.addResume)
  const setUploading = useResumeStore((s) => s.setUploading)
  const [uploadPercent, setUploadPercent] = useState(0)

  const mutation = useMutation({
    mutationFn: (file: File) => uploadResumePdf(file, setUploadPercent),
    onMutate: () => {
      setUploadPercent(0)
      setUploading(true)
    },
    onSuccess: (data) => {
      setUploadPercent(100)
      addResume(data.resume)
      void queryClient.invalidateQueries({ queryKey: USER_RESUMES_QUERY_KEY })
    },
    onSettled: () => {
      setUploading(false)
    },
  })

  return {
    ...mutation,
    uploadPercent,
  }
}

export function useDeleteResume() {
  const queryClient = useQueryClient()
  const removeResume = useResumeStore((s) => s.removeResume)

  return useMutation({
    mutationFn: deleteResume,
    onSuccess: ({ deletedId }) => {
      removeResume(deletedId)
      void queryClient.invalidateQueries({ queryKey: USER_RESUMES_QUERY_KEY })
    },
  })
}
