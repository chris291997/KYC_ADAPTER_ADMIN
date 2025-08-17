import React, { useState } from 'react'
import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom'
import { useThemeStore } from './store/theme'
import { useAuth, type Role } from './store/auth'
import VerificationsList from './features/VerificationsList'
import VerificationStatusSummary from './features/VerificationStatusSummary'
import Tenants from './features/Tenants'
import Users from './features/Users'
import UserDetailPage from './features/UserDetailPage'
//
import TenantDetail from './features/TenantDetail'
import VerificationDetailPage from './features/VerificationDetailPage'
import api from './lib/api'

function ThemeToggle() {
  const mode = useThemeStore(s => s.mode)
  const toggle = useThemeStore(s => s.toggle)
  return (
    <button className="btn btn-ghost" onClick={toggle} aria-label="Toggle theme">
      {mode === 'dark' ? '🌙 Dark' : '☀️ Light'}
    </button>
  )
}

function Login() {
  const auth = useAuth()
  const [role, setRole] = useState<Role>('tenant')
  const [email, setEmail] = useState('test@kyc-adapter.dev')
  const [password, setPassword] = useState('tenant123')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    await auth.login(role, email, password)
  }

  return (
    <div className="min-h-screen grid place-items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-12 w-12 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 grid place-items-center font-extrabold">KA</div>
          <h1 className="text-2xl font-bold">KYC Portal</h1>
          <p className="muted">Choose role and sign in</p>
        </div>
        <form onSubmit={submit} className="card space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={()=>setRole('admin')} className={`px-3 py-2 rounded-lg text-sm border ${role==='admin' ? 'bg-blue-600 text-white border-blue-500':'border-white/10 hover:bg-white/5'}`}>Admin</button>
            <button type="button" onClick={()=>setRole('tenant')} className={`px-3 py-2 rounded-lg text-sm border ${role==='tenant' ? 'bg-blue-600 text-white border-blue-500':'border-white/10 hover:bg-white/5'}`}>Tenant</button>
          </div>
          <div>
            <label className="muted text-xs">Email</label>
            <input className="input mt-1" type="email" value={email} onChange={e=>setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="muted text-xs">Password</label>
            <input className="input mt-1" type="password" value={password} onChange={e=>setPassword(e.target.value)} required />
          </div>
          {auth.error && <div className="text-sm text-red-400">{auth.error}</div>}
          <button className="btn btn-primary w-full" disabled={auth.isLoading}>{auth.isLoading?'Signing in…':'Sign In'}</button>
          <p className="muted text-xs">Demo (Tenant): test@kyc-adapter.dev / tenant123</p>
        </form>
      </div>
    </div>
  )
}

function Sidebar({ role }: { role: Role }) {
  const auth = useAuth()
  return (
    <aside className="hidden md:block h-screen sticky top-0 border-r border-slate-200/60 dark:border-white/10 p-4 relative">
      {/* Header */}
      <div className="flex items-center gap-2 font-bold mb-6">
        <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-600 to-emerald-500 grid place-items-center text-xs">KA</div>
        <span>KYC Admin</span>
      </div>
      
      {/* Navigation */}
      <nav className="space-y-1">
        <Link className="block px-3 py-2 rounded-lg hover:bg-white/10" to="/app/overview">Overview</Link>
        {role === 'admin' && (
          <Link className="block px-3 py-2 rounded-lg hover:bg-white/10" to="/app/tenants">Tenants</Link>
        )}
        {role !== 'admin' && (
          <Link className="block px-3 py-2 rounded-lg hover:bg-white/10" to="/app/verifications">Verifications</Link>
        )}
        {role !== 'admin' && (
          <Link className="block px-3 py-2 rounded-lg hover:bg-white/10" to="/app/users">Users</Link>
        )}
        {role !== 'admin' && (
          <Link className="block px-3 py-2 rounded-lg hover:bg-white/10" to="/app/settings">Settings</Link>
        )}
        <button onClick={auth.logout} className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 mt-4">Logout</button>
      </nav>
      
      {/* Footer - positioned at bottom */}
      <div className="absolute bottom-4 left-4 right-4 pt-4 border-t border-white/10">
        <div className="text-xs text-center muted">
          <div className="mb-1">KYC Adapter</div>
          <div className="text-xs opacity-60">v1.0.0</div>
        </div>
      </div>
    </aside>
  )
}

function Topbar() {
  return (
    <div className="h-16 flex items-center justify-between px-4 sticky top-0 backdrop-blur z-10 border-b border-slate-200/60 dark:border-white/10 bg-white/70 dark:bg-slate-900/70">
      <div className="font-semibold">Overview</div>
      <div className="flex items-center gap-2">
        <ThemeToggle />
      </div>
    </div>
  )
}

function Overview() {
  const { role } = useAuth()
  const isAdmin = role === 'admin'
  return (
    <div className="grid gap-4">
      {isAdmin ? <AdminOverview /> : (
        <div className="card">
          <div className="text-sm muted mb-2">Status Summary</div>
          <VerificationStatusSummary />
        </div>
      )}
    </div>
  )
}

function AdminOverview() {
  const [provRows, setProvRows] = React.useState<Array<{ providerName: string; total: number; completed: number; failed: number }>>([])
  const [tenRows, setTenRows] = React.useState<Array<{ tenantId: string; name: string; completedVerifications: number; failedVerifications: number; userCount: number }>>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let mounted = true
    setLoading(true)
    setError(null)
    Promise.all([
      api.get('/admin/analytics/providers', { headers: { 'Cache-Control': 'no-cache' } }).catch(() => ({ data: [] })),
      api.get('/admin/tenants/active/summary', { headers: { 'Cache-Control': 'no-cache' } }).catch(() => ({ data: [] })),
    ])
      .then(([provRes, tenRes]: [{ data: unknown }, { data: unknown }]) => {
        if (!mounted) return
        const p = provRes.data as { data?: unknown; providers?: unknown } | unknown[]
        const t = tenRes.data as { data?: unknown; tenants?: unknown } | unknown[]
        const providers = (Array.isArray(p)
          ? p
          : Array.isArray((p as { data?: unknown[] }).data)
          ? (p as { data: unknown[] }).data
          : Array.isArray((p as { providers?: unknown[] }).providers)
          ? (p as { providers?: unknown[] }).providers
          : []) as Array<{ providerName: string; total: number; completed: number; failed: number }>
        const tenants = (Array.isArray(t)
          ? t
          : Array.isArray((t as { data?: unknown[] }).data)
          ? (t as { data: unknown[] }).data
          : Array.isArray((t as { tenants?: unknown[] }).tenants)
          ? (t as { tenants?: unknown[] }).tenants
          : []) as Array<{ tenantId: string; name: string; completedVerifications: number; failedVerifications: number; userCount: number }>
        setProvRows(providers)
        setTenRows(tenants)
        setLoading(false)
      })
      .catch((e) => {
        if (!mounted) return
        setError(e?.response?.data?.message ?? 'Failed to load overview')
        setLoading(false)
      })
    return () => { mounted = false }
  }, [])

  return (
    <div className="grid gap-4">
      {error && <div className="card text-red-400">{error}</div>}
      <div className="card">
        <div className="text-lg font-semibold mb-2">Verifications by Provider</div>
        {loading ? (
          <div className="muted text-sm">Loading…</div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-white/5">
                <tr>
                  <th className="text-left p-3">Provider</th>
                  <th className="text-left p-3">Total</th>
                  <th className="text-left p-3">Completed</th>
                  <th className="text-left p-3">Failed</th>
                </tr>
              </thead>
              <tbody>
                {provRows.length === 0 && (
                  <tr><td className="p-3" colSpan={4}><div className="muted text-sm">No data</div></td></tr>
                )}
                {provRows.map((r, idx) => (
                  <tr key={r.providerName || idx} className="border-t border-white/5 hover:bg-white/5">
                    <td className="p-3 capitalize">{r.providerName || '—'}</td>
                    <td className="p-3">{r.total ?? 0}</td>
                    <td className="p-3">{r.completed ?? 0}</td>
                    <td className="p-3">{r.failed ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div className="text-lg font-semibold mb-2">Active Tenants</div>
        {loading ? (
          <div className="muted text-sm">Loading…</div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-white/5">
                <tr>
                  <th className="text-left p-3">Tenant</th>
                  <th className="text-left p-3">Completed</th>
                  <th className="text-left p-3">Failed</th>
                  <th className="text-left p-3">Users</th>
                </tr>
              </thead>
              <tbody>
                {tenRows.length === 0 && (
                  <tr><td className="p-3" colSpan={4}><div className="muted text-sm">No active tenants</div></td></tr>
                )}
                {tenRows.map((t) => (
                  <tr key={t.tenantId} className="border-t border-white/5 hover:bg-white/5">
                    <td className="p-3">{t.name || '—'}</td>
                    <td className="p-3">{t.completedVerifications ?? 0}</td>
                    <td className="p-3">{t.failedVerifications ?? 0}</td>
                    <td className="p-3">{t.userCount ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

// removed TenantVerifications in favor of full TenantDetail page

function DashboardShell() {
  const auth = useAuth()
  const role = auth.role as Role
  return (
    <div className="min-h-screen grid grid-cols-1 md:grid-cols-[16rem_1fr]">
      <Sidebar role={role} />
      <div>
        <Topbar />
        <main className="p-4 bg-gradient-to-br from-slate-50 via-slate-100 to-slate-200 dark:from-slate-900 dark:via-slate-800 dark:to-slate-700 min-h-screen">
          <Routes>
            <Route path="/overview" element={<Overview />} />
            {role !== 'admin' && (
              <Route path="/verifications" element={<div className="card"><div className="text-lg font-semibold mb-3">Verifications</div><VerificationsList /></div>} />
            )}
            {role !== 'admin' && (
              <Route path="/verifications/:verificationId" element={<VerificationDetailPage />} />
            )}
            {role !== 'admin' && (
              <Route path="/users" element={<div className="card"><div className="text-lg font-semibold mb-3">Users</div><Users /></div>} />
            )}
            {role !== 'admin' && (
              <Route path="/users/:accountId" element={<UserDetailPage />} />
            )}
            {role === 'admin' && <Route path="/tenants" element={<Tenants />} />}
            {role === 'admin' && <Route path="/tenants/:tenantId" element={<TenantDetail />} />}
            {role === 'admin' && <Route path="/tenants/:tenantId/verifications/:verificationId" element={<VerificationDetailPage />} />}
            {role === 'admin' && <Route path="/tenants/:tenantId/users/:accountId" element={<UserDetailPage />} />}
            <Route path="*" element={<Navigate to="/app/overview" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export default function App() {
  const auth = useAuth()
  return (
    <BrowserRouter>
      {auth.isAuthenticated ? (
        <Routes>
          <Route path="/app/*" element={<DashboardShell />} />
          <Route path="*" element={<Navigate to="/app/overview" replace />} />
        </Routes>
      ) : (
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </BrowserRouter>
  )
}
