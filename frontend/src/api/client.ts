// Centralized fetch wrapper. All API calls go through `request()`, which
// throws an ApiError with a parsed message on any non-2xx response.
//
// Every route except /health and /auth/login requires a JWT bearer token.
// This module attaches it automatically and, on any 401 (missing, invalid,
// or expired token), clears the stored token and redirects to /login —
// treating it as "session expired" rather than a generic error.

import { clearToken, getToken } from '../lib/auth'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function parseErrorDetail(response: Response): Promise<string> {
  const contentType = response.headers.get('content-type') ?? ''
  try {
    if (contentType.includes('application/json')) {
      const body: unknown = await response.json()
      if (
        body &&
        typeof body === 'object' &&
        'detail' in body &&
        typeof (body as { detail: unknown }).detail === 'string'
      ) {
        return (body as { detail: string }).detail
      }
      return JSON.stringify(body)
    }
    const text = await response.text()
    if (text) return text
  } catch {
    // fall through to generic message below
  }
  return response.statusText || `Request failed with status ${response.status}`
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {} } = options

  const token = getToken()

  const init: RequestInit = {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  }
  if (body !== undefined) {
    init.body = JSON.stringify(body)
  }

  const response = await fetch(path, init)

  if (!response.ok) {
    const detail = await parseErrorDetail(response)
    if (response.status === 401 && path !== '/api/auth/login') {
      clearToken()
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    throw new ApiError(response.status, detail)
  }

  if (response.status === 204) {
    return undefined as T
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    return (await response.json()) as T
  }
  return undefined as T
}
