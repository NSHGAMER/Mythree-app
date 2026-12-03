import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ForbiddenPage } from '../pages/public/StatusPages'
import { PageFallback } from './Layouts'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PageFallback />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

/** UI-level guard. Real enforcement is in the database (RLS + assert_admin()). */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth()
  const location = useLocation()
  if (loading || (user && !profile)) return <PageFallback />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (profile?.role !== 'admin') return <ForbiddenPage />
  return <>{children}</>
}

/** Where a signed-in user goes from the login/register pages: admins always into the Admin Dashboard
 *  (or the admin page they asked for), members back to the page they asked for, else their dashboard. */
export function homeAfterLogin(isAdmin: boolean, from?: string | null) {
  const wanted = from && from !== '/login' && from !== '/register' ? from : null
  if (isAdmin) return wanted?.startsWith('/admin') ? wanted : '/admin'
  return wanted && !wanted.startsWith('/admin') ? wanted : '/app'
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const { user, isAdmin, loading } = useAuth()
  const location = useLocation()
  if (loading) return <PageFallback />
  if (user) return <Navigate to={homeAfterLogin(isAdmin, (location.state as { from?: string } | null)?.from)} replace />
  return <>{children}</>
}
