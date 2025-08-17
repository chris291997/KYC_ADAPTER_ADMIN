import { useEffect, useRef, useState } from 'react'
import api from '../lib/api'
import { useNavigate } from 'react-router-dom'

interface UserItem {
  id: string
  name?: { first?: string; last?: string }
  birthdate?: string
  referenceId?: string
  verificationCount?: number
  lastVerified?: string
  createdAt?: string
}

function extractUsers(payload: unknown): UserItem[] {
  if (Array.isArray(payload)) return payload as UserItem[]
  if (payload && typeof payload === 'object') {
    const p = payload as Record<string, unknown>
    if (Array.isArray(p.users)) return p.users as UserItem[]
    const d = p.data as Record<string, unknown> | undefined
    if (d && Array.isArray((d as { users?: unknown }).users)) {
      return (d as { users: UserItem[] }).users
    }
    if (Array.isArray(d)) return d as UserItem[]
  }
  return []
}

// Simple in-memory cache to avoid duplicate requests in React 18 StrictMode
const usersCache: Record<string, { items: UserItem[]; hasMore: boolean; ts: number }> = {}
const usersInflight = new Set<string>()

export default function Users({ tenantId }: { tenantId?: string } = {}) {
  const navigate = useNavigate()
  const [items, setItems] = useState<UserItem[]>([])
  const [page, setPage] = useState(1)
  const [limit] = useState(10)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const inFlightKeyRef = useRef<string | null>(null)
  const requestSeqRef = useRef(0)

  useEffect(() => {
    const key = `${tenantId || 'self'}|${page}|${limit}`
    // do not short-circuit; rely on cache/inflight guards only
    // Serve from cache immediately
    const cached = usersCache[key]
    if (cached) {
      setItems(cached.items)
      setHasMore(cached.hasMore)
      setLoading(false)
      return
    }
    if (inFlightKeyRef.current === key || usersInflight.has(key)) return
    inFlightKeyRef.current = key
    usersInflight.add(key)
    const seq = ++requestSeqRef.current
    let mounted = true
    setLoading(true)
    setError(null)

    const params: { page: number; limit: number; tenantId?: string; _ts: number } = { page, limit, _ts: Date.now() }
    if (tenantId) params.tenantId = tenantId
    // Admin acting as tenant: include header; otherwise tenant scope is inferred
    api
      .get('/verifications/users', {
        params,
        headers: tenantId ? { 'X-Tenant-Id': tenantId, 'Cache-Control': 'no-cache' } : { 'Cache-Control': 'no-cache' },
      })
      .then((res) => {
        if (!mounted || requestSeqRef.current !== seq) return
        const users = extractUsers(res.data)
        setItems(users)
        setHasMore(users.length === limit)
        setLoading(false)
        usersCache[key] = { items: users, hasMore: users.length === limit, ts: Date.now() }
      })
      .catch((err) => {
        if (!mounted || requestSeqRef.current !== seq) return
        setError(err?.response?.data?.message ?? 'Failed to load users')
        setLoading(false)
      })
      .finally(() => {
        if (inFlightKeyRef.current === key) inFlightKeyRef.current = null
        usersInflight.delete(key)
      })

    return () => {
      mounted = false
      if (inFlightKeyRef.current === key) inFlightKeyRef.current = null
      usersInflight.delete(key)
    }
  }, [tenantId, page, limit])

  if (loading) return <div className="muted text-sm">Loading users…</div>
  if (error) return <div className="text-sm text-red-400">{error}</div>

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-white/10">
        <table className="w-full text-sm">
          <thead className="bg-white/5">
            <tr>
              <th className="text-left p-3">ID</th>
              <th className="text-left p-3">Name</th>
              <th className="text-left p-3">Reference</th>
              <th className="text-left p-3">Verifications</th>
              <th className="text-left p-3">Last Verified</th>
              <th className="text-left p-3">Created</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td className="p-3" colSpan={6}><div className="muted text-sm">No users found</div></td>
              </tr>
            )}
            {items.map((u, idx) => {
              const id = u.id || ''
              const nameObj = typeof u.name === 'string' ? (() => { try { return JSON.parse(u.name) } catch { return {} } })() : u.name
              const name = [nameObj?.first, nameObj?.last].filter(Boolean).join(' ') || '—'
              const ref = u.referenceId || '—'
              const count = u.verificationCount ?? 0
              const last = u.lastVerified ? new Date(u.lastVerified).toLocaleString() : '—'
              const created = u.createdAt ? new Date(u.createdAt).toLocaleString() : '—'
              return (
                <tr key={id || idx} className="border-t border-white/5 hover:bg-white/5">
                  <td className="p-3 font-mono text-xs">{id ? `${id.slice(0, 8)}…` : '—'}</td>
                  <td className="p-3">{name}</td>
                  <td className="p-3">{ref}</td>
                  <td className="p-3">{count}</td>
                  <td className="p-3">{last}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <span>{created}</span>
                      {id && (
                        <button
                          className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5"
                          onClick={() => {
                            if (tenantId) navigate(`/app/tenants/${tenantId}/users/${id}`)
                            else navigate(`/app/users/${id}`)
                          }}
                        >
                          Open
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <UsersPagination page={page} limit={limit} hasMore={hasMore} onPrev={() => setPage((p)=>Math.max(1,p-1))} onNext={()=>setPage((p)=>p+1)} />
    </div>
  )
}

function UsersPagination({ page, limit, hasMore, onPrev, onNext }: { page: number; limit: number; hasMore: boolean; onPrev: () => void; onNext: () => void }) {
  const rangeStart = (page - 1) * limit + 1
  const rangeEnd = page * limit
  return (
    <div className="flex items-center justify-between text-sm">
      <div className="muted">Page {page} • {rangeStart}–{rangeEnd}</div>
      <div className="flex gap-2">
        <button className="px-3 py-1 rounded-md border border-white/10 hover:bg-white/5 disabled:opacity-50" onClick={onPrev} disabled={page === 1}>Prev</button>
        <button className="px-3 py-1 rounded-md border border-white/10 hover:bg-white/5 disabled:opacity-50" onClick={onNext} disabled={!hasMore}>Next</button>
      </div>
    </div>
  )
}


