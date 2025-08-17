import { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import api from '../lib/api'
import VerificationsList from './VerificationsList'
import Users from './Users'
import TenantProviders from './TenantProviders'

interface Tenant {
  id: string
  name: string
  email?: string
  status?: 'active' | 'inactive' | 'suspended' | 'pending'
  createdAt?: string
  updatedAt?: string
}

interface TenantStats {
  apiKeyCount?: number
  activeApiKeyCount?: number
  totalVerifications?: number
  accountCount?: number
  inquiryCount?: number
  verificationsThisMonth?: number
  lastVerificationAt?: string
}

interface ApiKeyItem {
  id: string
  name?: string
  apiKey?: string
  maskedKey?: string
  status?: string
  createdAt?: string
  expiresAt?: string | null
  lastUsedAt?: string | null
}

function extractTenant(payload: unknown): Tenant | null {
  if (!payload || typeof payload !== 'object') return null
  const p = payload as Record<string, unknown>
  const candidate = (p.tenant as Tenant) || (p.data as Tenant) || (payload as Tenant)
  if (candidate && typeof candidate === 'object' && 'id' in candidate) return candidate
  return null
}

function extractApiKeys(payload: unknown): ApiKeyItem[] {
  if (Array.isArray(payload)) return payload as ApiKeyItem[]
  if (!payload || typeof payload !== 'object') return []
  const p = payload as Record<string, unknown>
  if (Array.isArray(p.apiKeys)) return p.apiKeys as ApiKeyItem[]
  if (Array.isArray(p.keys)) return p.keys as ApiKeyItem[]
  if (Array.isArray(p.data)) return p.data as ApiKeyItem[]
  if (p?.data && typeof p.data === 'object' && Array.isArray((p.data as Record<string,unknown>).apiKeys)) {
    return (p.data as Record<string,unknown>).apiKeys as ApiKeyItem[]
  }
  return []
}

function extractStats(payload: unknown): TenantStats {
  if (!payload || typeof payload !== 'object') return {}
  const p = payload as Record<string, unknown>
  const base = (p.stats as TenantStats) || (p.data as TenantStats) || (payload as TenantStats) || {}
  // Normalize alternative field names
  const b = base as Partial<TenantStats> & {
    monthVerificationCount?: number
    lastVerifiedAt?: string
    lastVerified?: string
    lastVerification?: string
  }
  const normalized: TenantStats = {
    apiKeyCount: base.apiKeyCount ?? 0,
    activeApiKeyCount: base.activeApiKeyCount ?? 0,
    totalVerifications: base.totalVerifications ?? 0,
    accountCount: base.accountCount ?? 0,
    inquiryCount: base.inquiryCount ?? 0,
    verificationsThisMonth: base.verificationsThisMonth ?? b.monthVerificationCount ?? undefined,
    lastVerificationAt:
      base.lastVerificationAt ??
      b.lastVerifiedAt ??
      b.lastVerified ??
      b.lastVerification ??
      undefined,
  }
  return normalized
}

export default function TenantDetail() {
  const { tenantId } = useParams()
  const navigate = useNavigate()

  const [tenant, setTenant] = useState<Tenant | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editStatus, setEditStatus] = useState<Tenant['status']>('active')

  const [keys, setKeys] = useState<ApiKeyItem[]>([])
  const [keysLoading, setKeysLoading] = useState(true)
  const [keysError, setKeysError] = useState<string | null>(null)
  const [isCreatingKey, setIsCreatingKey] = useState(false)
  const [createKeyOpen, setCreateKeyOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createExpiry, setCreateExpiry] = useState<string>('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [expiryEditing, setExpiryEditing] = useState<Record<string, boolean>>({})
  const [expiryDraft, setExpiryDraft] = useState<Record<string, string>>({})
  const [createdKeyPlain, setCreatedKeyPlain] = useState<string | null>(null)
  const [copied, setCopied] = useState<Record<string, boolean>>({})
  
  const copyToClipboard = async (id: string, value: string) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(prev => ({ ...prev, [id]: true }))
      setTimeout(() => setCopied(prev => ({ ...prev, [id]: false })), 1500)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = value
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try { document.execCommand('copy') } catch { /* noop */ }
      document.body.removeChild(ta)
      setCopied(prev => ({ ...prev, [id]: true }))
      setTimeout(() => setCopied(prev => ({ ...prev, [id]: false })), 1500)
    }
  }

  const [stats, setStats] = useState<TenantStats>({})
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<'keys' | 'verifications' | 'users' | 'providers'>('keys')
  const [, setVerifsSeed] = useState<Array<{ status: 'pending' | 'processing' | 'completed' | 'failed' | 'expired' }>>([])

  const [confirm, setConfirm] = useState<{
    open: boolean
    title?: string
    message?: string
    confirmLabel?: string
    isDanger?: boolean
    isLoading?: boolean
    onConfirm?: () => Promise<void>
  }>({ open: false })

  const id = tenantId || ''
  const location = useLocation()

  useEffect(() => {
    if (!id) return
    let mounted = true
    setLoading(true)
    setError(null)
    api
      .get(`/tenants/${id}`)
      .then((res) => {
        if (!mounted) return
        const t = extractTenant(res.data)
        setTenant(t)
        setEditName(t?.name || '')
        setEditStatus((t?.status as Tenant['status']) || 'active')
        setLoading(false)
      })
      .catch((err) => {
        if (!mounted) return
        setError(err?.response?.data?.message ?? 'Failed to load tenant')
        setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [id])

  useEffect(() => {
    if (!id) return
    let mounted = true
    setKeysLoading(true)
    setKeysError(null)
    api
      .get(`/tenants/${id}/api-keys`, { params: { redact: true } })
      .then((res) => {
        if (!mounted) return
        setKeys(extractApiKeys(res.data))
        setKeysLoading(false)
      })
      .catch((err) => {
        if (!mounted) return
        setKeysError(err?.response?.data?.message ?? 'Failed to load API keys')
        setKeysLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [id])

  useEffect(() => {
    if (!id) return
    let mounted = true
    setStatsLoading(true)
    setStatsError(null)
    api
      .get(`/tenants/${id}/stats`, { headers: { 'Cache-Control': 'no-cache' } })
      .then((res) => {
        if (!mounted) return
        setStats(extractStats(res.data) || {})
        setStatsLoading(false)
      })
      .catch((err) => {
        if (!mounted) return
        setStatsError(err?.response?.data?.message ?? 'Failed to load stats')
        setStatsLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [id])

  const handleSave = async () => {
    if (!tenant) return
    await api.put(`/tenants/${tenant.id}`, { name: editName, status: editStatus })
    setTenant({ ...tenant, name: editName, status: editStatus })
    setIsEditing(false)
  }

  const handleDelete = async () => {
    if (!tenant) return
    setConfirm({
      open: true,
      title: 'Delete Tenant',
      message: 'This action cannot be undone. All access via this tenant will be disabled.',
      confirmLabel: 'Delete',
      isDanger: true,
      isLoading: false,
      onConfirm: async () => {
        await api.delete(`/tenants/${tenant.id}`)
        navigate('/app/tenants')
      },
    })
  }

  const handleCreateKey = async () => {
    if (!tenant) return
    setIsCreatingKey(true)
    setCreatedKeyPlain(null)
    try {
      const body: { name: string; expiresAt?: string } = { name: createName || `Key ${new Date().toLocaleString()}` }
      if (createExpiry) body.expiresAt = createExpiry
      const res = await api.post(`/tenants/${tenant.id}/api-keys`, body)
      const created = res.data as { apiKey?: string } | { data?: { apiKey?: string } } | { key?: string } | unknown
      const key = (created as { apiKey?: string })?.apiKey || (created as { data?: { apiKey?: string } })?.data?.apiKey || (created as { key?: string })?.key || ''
      setCreatedKeyPlain(key || null)
      // Refresh list
      const list = await api.get(`/tenants/${tenant.id}/api-keys`, { params: { redact: true } })
      setKeys(extractApiKeys(list.data))
      setCreateKeyOpen(false)
      setCreateName('')
      setCreateExpiry('')
      setCreateError(null)
    } finally {
      setIsCreatingKey(false)
    }
  }

  const handleRevokeKey = async (keyId: string) => {
    if (!tenant) return
    setConfirm({
      open: true,
      title: 'Revoke API Key',
      message: 'Revoked keys cannot be used again. Continue?',
      confirmLabel: 'Revoke',
      isDanger: true,
      isLoading: false,
      onConfirm: async () => {
        await api.delete(`/tenants/${tenant.id}/api-keys/${keyId}`)
        const list = await api.get(`/tenants/${tenant.id}/api-keys`, { params: { redact: true } })
        setKeys(extractApiKeys(list.data))
      },
    })
  }

  const header = useMemo(() => {
    const name = tenant?.name || ''
    const initials = name
      ? name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()
      : 'TN'
    return (
      <div className="mb-3">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 md:h-14 md:w-14 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 grid place-items-center text-sm md:text-base font-extrabold">
            {initials}
          </div>
          <div>
            <div className="text-lg font-semibold">Tenant: {tenant?.name || '—'}</div>
            <div className="muted text-sm break-all">{tenant?.email}</div>
          </div>
        </div>
      </div>
    )
  }, [tenant])

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const tab = params.get('tab')
    if (tab === 'keys' || tab === 'verifications' || tab === 'users' || tab === 'providers') {
      setActiveTab(tab)
    }
  }, [location.search])

  if (!id) return <div className="card">Missing tenant</div>
  if (loading) return <div className="card">Loading tenant…</div>
  if (error) return <div className="card text-red-400">{error}</div>

  return (
    <div className="space-y-4">
      <ConfirmModal state={confirm} onClose={() => setConfirm({ open: false })} />
      <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
        <div className="space-y-4">
          <div className="card">
            {header}
            <div className="grid md:grid-cols-1 gap-3">
              <div>
                <div className="muted text-xs mb-1">Status</div>
                {isEditing ? (
                  <select className="input" value={editStatus} onChange={(e) => setEditStatus(e.target.value as Tenant['status'])}>
                    <option value="active">active</option>
                    <option value="inactive">inactive</option>
                    <option value="suspended">suspended</option>
                    <option value="pending">pending</option>
                  </select>
                ) : (
                  <div className="capitalize">{tenant?.status || '—'}</div>
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="flex gap-2">
              {!isEditing ? (
                <>
                  <button className="btn btn-primary" onClick={() => setIsEditing(true)}>Edit</button>
                  <button className="btn btn-ghost" onClick={handleDelete}>Delete</button>
                </>
              ) : (
                <>
                  <button className="btn btn-primary" onClick={handleSave}>Save</button>
                  <button className="btn btn-ghost" onClick={() => { setIsEditing(false); setEditName(tenant?.name || ''); setEditStatus((tenant?.status as Tenant['status']) || 'active') }}>Cancel</button>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="card">
          <div className="text-lg font-semibold mb-2">Stats</div>
          {statsLoading && <div className="muted text-sm">Loading stats…</div>}
          {statsError && <div className="text-sm text-red-400">{statsError}</div>}
          {!statsLoading && !statsError && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              <Stat label="API Keys" value={stats.apiKeyCount ?? 0} />
              <Stat label="Active Keys" value={stats.activeApiKeyCount ?? 0} />
              <Stat label="Verifications" value={stats.totalVerifications ?? 0} />
              <Stat label="Accounts" value={stats.accountCount ?? 0} />
              <Stat label="Inquiries" value={stats.inquiryCount ?? 0} />
              <Stat label="Last Verified" value={stats.lastVerificationAt ? new Date(stats.lastVerificationAt).toLocaleString() : '—'} />
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="mb-3 flex gap-2">
          <button
            className={`px-3 py-2 rounded-lg text-sm border ${activeTab==='keys' ? 'bg-blue-600 text-white border-blue-500' : 'border-slate-300 dark:border-white/10 hover:bg-slate-900/5 dark:hover:bg-white/5'}`}
            onClick={() => setActiveTab('keys')}
          >
            API Keys
          </button>
          <button
            className={`px-3 py-2 rounded-lg text-sm border ${activeTab==='verifications' ? 'bg-blue-600 text-white border-blue-500' : 'border-slate-300 dark:border-white/10 hover:bg-slate-900/5 dark:hover:bg-white/5'}`}
            onClick={() => setActiveTab('verifications')}
          >
            Verifications
          </button>
          <button
            className={`px-3 py-2 rounded-lg text-sm border ${activeTab==='users' ? 'bg-blue-600 text-white border-blue-500' : 'border-slate-300 dark:border-white/10 hover:bg-slate-900/5 dark:hover:bg-white/5'}`}
            onClick={() => setActiveTab('users')}
          >
            Users
          </button>
          <button
            className={`px-3 py-2 rounded-lg text-sm border ${activeTab==='providers' ? 'bg-blue-600 text-white border-blue-500' : 'border-slate-300 dark:border-white/10 hover:bg-slate-900/5 dark:hover:bg-white/5'}`}
            onClick={() => setActiveTab('providers')}
          >
            Providers
          </button>
        </div>

        {activeTab === 'keys' && (
          <div>
            <div className="mb-3">
              <button className="btn btn-primary" onClick={() => setCreateKeyOpen(true)}>Create API Key</button>
            </div>
            {createdKeyPlain && (
              <div className="mb-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">
                <div className="font-semibold mb-1">New API Key</div>
                <div className="font-mono break-all">{createdKeyPlain}</div>
                <div className="mt-2">
                  <button
                    className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5"
                    onClick={() => copyToClipboard('new-key', createdKeyPlain)}
                  >
                    {copied['new-key'] ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="muted text-xs mt-1">Copy and store this key securely. You won’t be able to see it again.</div>
              </div>
            )}
            {keysLoading && <div className="muted text-sm">Loading keys…</div>}
            {keysError && <div className="text-sm text-red-400">{keysError}</div>}
            {!keysLoading && !keysError && (
              <div className="overflow-hidden rounded-xl border border-white/10">
                <table className="w-full text-sm">
                  <thead className="bg-white/5">
                    <tr>
                      <th className="text-left p-3">Name</th>
                      <th className="text-left p-3">Key</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-left p-3">Created</th>
                      <th className="text-left p-3">Expires</th>
                      <th className="text-left p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {keys.map(k => {
                      const isRevoked = (k.status || '').toLowerCase() === 'revoked'
                      const raw = k.apiKey || ''
                      const masked = k.maskedKey || (raw ? maskKey(raw) : '—')
                      return (
                      <tr key={k.id} className="border-t border-white/5 hover:bg-white/5">
                        <td className="p-3">{k.name || '—'}</td>
                        <td className={`p-3 font-mono text-xs select-all ${isRevoked ? 'text-red-400' : ''}`}>
                          {masked}
                        </td>
                        <td className={`p-3 capitalize ${isRevoked ? 'text-red-400' : ''}`}>{k.status || 'active'}</td>
                        <td className="p-3">{k.createdAt ? new Date(k.createdAt).toLocaleString() : '—'}</td>
                        <td className="p-3">
                          {!expiryEditing[k.id] ? (
                            <div className="flex items-center gap-2">
                              <span>{k.expiresAt ? new Date(k.expiresAt).toLocaleString() : '—'}</span>
                              <button
                                className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5"
                                onClick={() => {
                                  setExpiryEditing(prev => ({ ...prev, [k.id]: true }))
                                  setExpiryDraft(prev => ({ ...prev, [k.id]: k.expiresAt ? new Date(k.expiresAt).toISOString().slice(0,16) : '' }))
                                }}
                              >
                                Edit
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <input className="input" type="datetime-local" value={expiryDraft[k.id] || ''} onChange={(e)=> setExpiryDraft(prev => ({ ...prev, [k.id]: e.target.value }))} />
                              <button
                                className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5"
                                onClick={async () => {
                                  if (!tenant) return
                                  try {
                                    const next = expiryDraft[k.id]
                                    await api.put(`/tenants/${tenant.id}/api-keys/${k.id}`, { expiresAt: next || null })
                                    const list = await api.get(`/tenants/${tenant.id}/api-keys`)
                                    setKeys(extractApiKeys(list.data))
                                    setExpiryEditing(prev => ({ ...prev, [k.id]: false }))
                                  } catch {
                                    setExpiryEditing(prev => ({ ...prev, [k.id]: false }))
                                  }
                                }}
                              >
                                Save
                              </button>
                              <button
                                className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5"
                                onClick={() => setExpiryEditing(prev => ({ ...prev, [k.id]: false }))}
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex gap-2">
                            <button
                              className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5 disabled:opacity-50"
                              onClick={async () => {
                                if (!tenant) return
                                try {
                                  let value = raw
                                  if (!value) {
                                    const resp = await api.post(`/tenants/${tenant.id}/api-keys/${k.id}/copy`)
                                    value = (resp.data && (resp.data.apiKey || resp.data.key || resp.data?.data?.apiKey)) || ''
                                  }
                                  if (value) await copyToClipboard(k.id, value)
                                } catch {
                                  // ignore copy errors
                                }
                              }}
                            >
                              {copied[k.id] ? 'Copied' : 'Copy'}
                            </button>
                            <button className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5 disabled:opacity-50" disabled={isRevoked} onClick={() => handleRevokeKey(k.id)}>{isRevoked ? 'Revoked' : 'Revoke'}</button>
                          </div>
                        </td>
                      </tr>
                      )})}
                    {keys.length === 0 && (
                      <tr>
                        <td className="p-3" colSpan={6}><div className="muted text-sm">No API keys</div></td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {createKeyOpen && (
              <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-2xl border border-slate-200/60 dark:border-white/10 bg-white dark:bg-slate-900 p-5">
                  <div className="text-lg font-semibold mb-2">Create API Key</div>
                  {createError && <div className="text-sm text-red-400 mb-2">{createError}</div>}
                  <div className="space-y-3">
                    <div>
                      <label className="muted text-xs">Name</label>
                      <input className="input mt-1" placeholder="Key name" value={createName} onChange={(e)=>setCreateName(e.target.value)} />
                    </div>
                    <div>
                      <label className="muted text-xs">Expiration (UTC)</label>
                      <input className="input mt-1" type="datetime-local" value={createExpiry} onChange={(e)=>setCreateExpiry(e.target.value)} />
                    </div>
                  </div>
                  <div className="mt-4 flex justify-end gap-2">
                    <button className="btn btn-ghost" onClick={()=>{ if (!isCreatingKey) { setCreateKeyOpen(false); setCreateError(null) } }}>Cancel</button>
                    <button className="btn btn-primary" disabled={isCreatingKey} onClick={handleCreateKey}>{isCreatingKey ? 'Creating…' : 'Create'}</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'verifications' && (
          <div>
            <VerificationsList 
              tenantId={id}
              onLoaded={(items) => {
                setVerifsSeed(items.map(i => ({ status: i.status as 'pending' | 'processing' | 'completed' | 'failed' | 'expired' })))
              }}
            />
          </div>
        )}

        {activeTab === 'users' && (
          <div>
            <Users tenantId={id} />
          </div>
        )}

        {activeTab === 'providers' && id && (
          <div>
            <TenantProviders tenantId={id} />
          </div>
        )}
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  const variant = (() => {
    switch (label) {
      case 'API Keys':
        return 'border-blue-400/30 bg-blue-600/15 text-blue-100'
      case 'Active Keys':
        return 'border-emerald-400/30 bg-emerald-600/15 text-emerald-100'
      case 'Verifications':
        return 'border-indigo-400/30 bg-indigo-600/15 text-indigo-100'
      case 'Accounts':
        return 'border-amber-400/30 bg-amber-600/15 text-amber-100'
      case 'Inquiries':
        return 'border-rose-400/30 bg-rose-600/15 text-rose-100'
      default:
        return 'border-slate-400/30 bg-slate-600/15 text-slate-100'
    }
  })()
  return (
    <div className={`rounded-xl border px-3 py-3 ${variant}`}>
      <div className="text-xs opacity-80">{label}</div>
      <div className={label === 'Last Verified' ? 'text-sm font-bold' : 'text-lg font-bold'}>{value}</div>
    </div>
  )
}

function maskKey(key: string): string {
  if (!key) return '—'
  const visible = Math.min(4, key.length)
  const hidden = Math.max(0, key.length - visible)
  return `${'*'.repeat(hidden)}${key.slice(-visible)}`
}

function ConfirmModal({ state, onClose }: { state: { open: boolean; title?: string; message?: string; confirmLabel?: string; isDanger?: boolean; isLoading?: boolean; onConfirm?: () => Promise<void> }; onClose: () => void }) {
  if (!state.open) return null
  const confirm = async () => {
    if (state.isLoading) return
    try {
      state.isLoading = true
      await state.onConfirm?.()
    } finally {
      state.isLoading = false
      onClose()
    }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/60 dark:border-white/10 bg-white dark:bg-slate-900 p-5">
        <div className="text-lg font-semibold mb-1">{state.title}</div>
        <div className="muted text-sm mb-4">{state.message}</div>
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className={`btn ${state.isDanger ? 'bg-red-600 hover:bg-red-500 text-white' : 'btn-primary'}`} onClick={confirm} disabled={state.isLoading}>
            {state.isLoading ? 'Working…' : (state.confirmLabel || 'Confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}


