import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import NavBar from './components/NavBar'
import RequireAuth from './components/RequireAuth'
import WatchlistPage from './pages/WatchlistPage'
import SymbolDetailPage from './pages/SymbolDetailPage'
import SignalHistoryPage from './pages/SignalHistoryPage'
import LoginPage from './pages/LoginPage'
import { getToken } from './lib/auth'

function RedirectIfAuthed({ children }: { children: ReactNode }) {
  if (getToken()) {
    return <Navigate to="/" replace />
  }
  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <RedirectIfAuthed>
            <LoginPage />
          </RedirectIfAuthed>
        }
      />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <NavBar />
            <main className="app-main">
              <Routes>
                <Route path="/" element={<WatchlistPage />} />
                <Route path="/symbols/:symbol" element={<SymbolDetailPage />} />
                <Route path="/signals" element={<SignalHistoryPage />} />
              </Routes>
            </main>
          </RequireAuth>
        }
      />
    </Routes>
  )
}
