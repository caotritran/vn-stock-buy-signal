import { request } from './client'
import type { TestEmailResult } from './types'

export function sendTestEmail(email: string): Promise<TestEmailResult> {
  return request<TestEmailResult>('/api/notifications/test-email', {
    method: 'POST',
    body: { email },
  })
}
