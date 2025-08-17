import { useEffect, useRef, useState } from 'react'
import api from '../lib/api'
import { useNavigate } from 'react-router-dom'

interface TenantItem {
  id: string
  name: string
  email?: string
  createdAt?: string
}

export default function Tenants() {
  const [items, setItems] = useState<TenantItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const cacheRef = useRef<TenantItem[] | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createEmail, setCreateEmail] = useState('')
  const [createStatus, setCreateStatus] = useState<'active'|'inactive'|'suspended'|'pending'>('active')
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<{ open: boolean; id?: string; name?: string; isLoading?: boolean; error?: string }>({ open: false })

  useEffect(() => {
    let mounted = true
    // Serve cached immediately if available
    if (cacheRef.current) {
      setItems(cacheRef.current)
      setLoading(false)
      return () => { mounted = false }
    }
    setLoading(true)
    api.get('/tenants', { params: { page: 1, limit: 20 }, headers: { 'Cache-Control': 'no-cache' } })
      .then((res) => {
        if (!mounted) return
        const payload = res.data
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.tenants)
          ? payload.tenants
          : Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload?.data?.tenants)
          ? payload.data.tenants
          : []
        setItems(list as TenantItem[])
        cacheRef.current = list as TenantItem[]
      })
      .catch((err) => { if (!mounted) return; setError(err?.response?.data?.message ?? 'Failed to load tenants') })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-lg font-semibold">Tenants</div>
        <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>New Tenant</button>
      </div>
      {createOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200/60 dark:border-white/10 bg-white dark:bg-slate-900 p-5">
            <div className="text-lg font-semibold mb-3">Create Tenant</div>
            <div className="space-y-3">
              <div>
                <label className="muted text-xs">Name</label>
                <input className="input mt-1" value={createName} onChange={(e)=>setCreateName(e.target.value)} placeholder="Acme Corp" />
              </div>
              <div>
                <label className="muted text-xs">Email</label>
                <input className="input mt-1" type="email" value={createEmail} onChange={(e)=>setCreateEmail(e.target.value)} placeholder="admin@acme.test" />
              </div>
              <div>
                <label className="muted text-xs">Status</label>
                <select className="input mt-1" value={createStatus} onChange={(e)=>setCreateStatus(e.target.value as 'active'|'inactive'|'suspended'|'pending')}>
                  <option value="active">active</option>
                  <option value="inactive">inactive</option>
                  <option value="suspended">suspended</option>
                  <option value="pending">pending</option>
                </select>
              </div>
              {createError && <div className="text-sm text-red-400">{createError}</div>}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn btn-ghost" onClick={()=>{ if(!createLoading){ setCreateOpen(false); setCreateError(null) } }}>Cancel</button>
              <button
                className="btn btn-primary"
                disabled={createLoading || !createName.trim() || !createEmail.trim()}
                onClick={async ()=>{
                  if (!createName.trim() || !createEmail.trim()) return
                  setCreateLoading(true)
                  setCreateError(null)
                  try {
                    const res = await api.post('/tenants', { name: createName.trim(), email: createEmail.trim(), status: createStatus })
                    const payload = res.data as { tenant?: TenantItem; data?: TenantItem } | TenantItem
                    const t: TenantItem | undefined = (payload as { tenant?: TenantItem }).tenant ?? (payload as { data?: TenantItem }).data ?? (payload as TenantItem)
                    if (t && t.id) {
                      const newItem: TenantItem = { id: t.id, name: t.name, email: t.email, createdAt: t.createdAt }
                      setItems(prev => [newItem, ...prev])
                      cacheRef.current = [newItem, ...(cacheRef.current || [])]
                      setCreateOpen(false)
                      setCreateName('')
                      setCreateEmail('')
                      setCreateStatus('active')
                      navigate(`/app/tenants/${t.id}`)
                    } else {
                      setCreateError('Failed to create tenant')
                    }
                  } catch (err) {
                    const e = err as { response?: { data?: { message?: string } } }
                    setCreateError(e?.response?.data?.message ?? 'Failed to create tenant')
                  } finally {
                    setCreateLoading(false)
                  }
                }}
              >
                {createLoading ? 'Creating…' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}
      {loading && <div className="muted text-sm">Loading tenants…</div>}
      {error && <div className="text-sm text-red-400">{error}</div>}
      {!loading && !error && (
        <div className="overflow-hidden rounded-xl border border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-white/5">
              <tr>
                <th className="text-left p-3">Name</th>
                <th className="text-left p-3">Email</th>
                <th className="text-left p-3">Created</th>
                <th className="text-left p-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map(t => (
                <tr key={t.id} className="border-t border-white/5 hover:bg-white/5">
                  <td className="p-3">{t.name}</td>
                  <td className="p-3">{t.email ?? '—'}</td>
                  <td className="p-3">{t.createdAt ? new Date(t.createdAt).toLocaleString() : '—'}</td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <button className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5" onClick={() => navigate(`/app/tenants/${t.id}`)}>View</button>
                      <button className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5 text-red-300" onClick={() => setDeleteConfirm({ open: true, id: t.id, name: t.name, isLoading: false })}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td className="p-3" colSpan={4}><div className="muted text-sm">No tenants found</div></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {deleteConfirm.open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200/60 dark:border-white/10 bg-white dark:bg-slate-900 p-5">
            <div className="text-lg font-semibold mb-1">Delete Tenant</div>
            <div className="muted text-sm mb-4">This will permanently remove <span className="font-semibold">{deleteConfirm.name}</span>. This action cannot be undone.</div>
            {deleteConfirm.error && <div className="text-sm text-red-400 mb-3">{deleteConfirm.error}</div>}
            <div className="flex justify-end gap-2">
              <button className="btn btn-ghost" onClick={() => setDeleteConfirm({ open: false })} disabled={deleteConfirm.isLoading}>Cancel</button>
              <button
                className="btn bg-red-600 hover:bg-red-500 text-white"
                disabled={deleteConfirm.isLoading}
                onClick={async () => {
                  if (!deleteConfirm.id) return
                  setDeleteConfirm(prev => ({ ...prev, isLoading: true, error: undefined }))
                  try {
                    await api.delete(`/tenants/${deleteConfirm.id}`)
                    setItems(prev => prev.filter(x => x.id !== deleteConfirm.id))
                    cacheRef.current = (cacheRef.current || []).filter(x => x.id !== deleteConfirm.id)
                    setDeleteConfirm({ open: false })
                  } catch (err) {
                    const e = err as { response?: { data?: { message?: string } } }
                    setDeleteConfirm(prev => ({ ...prev, isLoading: false, error: e?.response?.data?.message ?? 'Failed to delete tenant' }))
                  }
                }}
              >
                {deleteConfirm.isLoading ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

