import { useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { useSession } from './lib/session'
import { Waiting } from './ui/kit'
import { SignIn } from './pages/SignIn'
import { SignUp, SignUpPassword, SignUpVerify } from './pages/SignUp'
import { Forgot, ForgotCode, ForgotDone, ForgotPassword } from './pages/Forgot'
import { Callback, Redirecting } from './pages/Redirecting'
import { Account } from './pages/Account'
import { DeleteAppData, DeleteConfirm, DeleteExport, DeleteScheduled, DeletionPending } from './pages/Delete'
import { Privacy, Terms } from './pages/Legal'
import { NotFound } from './pages/NotFound'

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Sign in'],
  [/^\/signup/, 'Create account'],
  [/^\/forgot/, 'Reset password'],
  [/^\/account\/delete/, 'Delete account'],
  [/^\/account/, 'Your account'],
  [/^\/terms/, 'Terms'],
  [/^\/privacy/, 'Privacy'],
]

export function App() {
  const { pathname } = useLocation()
  useEffect(() => {
    const t = TITLES.find(([re]) => re.test(pathname))?.[1] ?? 'Sign in'
    document.title = `${t} · praneeth-rdy`
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <Routes>
      <Route path="/" element={<SignIn />} />
      <Route path="/signup" element={<SignUp />} />
      <Route path="/signup/verify" element={<SignUpVerify />} />
      <Route path="/signup/password" element={<SignUpPassword />} />
      <Route path="/forgot" element={<Forgot />} />
      <Route path="/forgot/code" element={<ForgotCode />} />
      <Route path="/forgot/password" element={<ForgotPassword />} />
      <Route path="/forgot/done" element={<ForgotDone />} />
      <Route path="/callback" element={<Callback />} />
      <Route path="/redirecting" element={<Redirecting />} />
      <Route path="/account" element={<RequireUser><Account /></RequireUser>} />
      <Route path="/account/pending" element={<RequireUser allowPending><DeletionPending /></RequireUser>} />
      <Route path="/account/apps/:app/delete" element={<RequireUser><DeleteAppData /></RequireUser>} />
      <Route path="/account/delete" element={<RequireUser><DeleteExport /></RequireUser>} />
      <Route path="/account/delete/confirm" element={<RequireUser><DeleteConfirm /></RequireUser>} />
      <Route path="/account/deleted" element={<DeleteScheduled />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

/** Signed-in pages. An account scheduled for deletion only sees the pending screen. */
function RequireUser({ children, allowPending = false }: { children: ReactNode; allowPending?: boolean }) {
  const { loading, user, profile } = useSession()
  if (loading || (user && !profile)) return <Waiting />
  if (!user) return <Navigate to="/" replace />
  if (profile?.delete_after && !allowPending) return <Navigate to="/account/pending" replace />
  if (!profile?.delete_after && allowPending) return <Navigate to="/account" replace />
  return <>{children}</>
}
