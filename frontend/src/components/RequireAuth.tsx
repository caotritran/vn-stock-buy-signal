import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { getToken } from '../lib/auth'

interface RequireAuthProps {
  children: ReactNode
}

// Route guard: redirects unauthenticated users to /login, preserving the
// page they were trying to reach so LoginPage can send them back after a
// successful sign-in.
export default function RequireAuth({ children }: RequireAuthProps) {
  const location = useLocation()
  const token = getToken()

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <>{children}</>
}
