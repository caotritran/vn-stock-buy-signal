// Client-side storage for the JWT access token issued by POST /api/auth/login.
// This app is single-user: there is no registration flow, just a login form
// backed by ADMIN_EMAIL/ADMIN_PASSWORD seeded on the backend. The token is
// persisted in localStorage and attached as `Authorization: Bearer <token>`
// to every API request (see src/api/client.ts).

export const AUTH_TOKEN_STORAGE_KEY = 'vn_stock_alert_token'

export function getToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY)
}
