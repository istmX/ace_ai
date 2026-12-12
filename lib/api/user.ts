import type { AppUser } from '@/types/user'

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(payload?.error ?? 'Request failed')
  }

  return (await response.json()) as T
}

export async function fetchCurrentUser(): Promise<AppUser> {
  const data = await requestJson<{ user: AppUser }>('/api/user', { method: 'GET' })
  return data.user
}

export async function syncLoginUser(): Promise<AppUser> {
  const data = await requestJson<{ user: AppUser }>('/api/login', { method: 'POST' })
  return data.user
}

export async function syncRegisterUser(): Promise<{ userId: string; user: AppUser }> {
  return requestJson<{ userId: string; user: AppUser }>('/api/register', { method: 'POST' })
}

export async function updateCurrentUser(input: { name: string }): Promise<AppUser> {
  const data = await requestJson<{ user: AppUser }>('/api/user', {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
  return data.user
}
