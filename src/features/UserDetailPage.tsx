import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../store/auth'

type VerificationStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'expired'

interface UserBasic {
  id: string
  name?: { first?: string; last?: string } | string
  birthdate?: string
  referenceId?: string
  createdAt?: string
  lastVerified?: string | null
}

interface OverviewResponse {
  user: UserBasic
  verifications: Array<{ id: string; status: VerificationStatus; providerName?: string; createdAt: string; imageUrls?: { frontUrl?: string; backUrl?: string; selfieUrl?: string } }>
  images?: Array<{ type: string; url: string; verificationId?: string }>
  stats?: { verificationCount: number; lastVerified?: string | null }
}

function normalizeName(name: UserBasic['name']): string {
  if (!name) return '—'
  if (typeof name === 'string') return name
  const first = name.first || ''
  const last = name.last || ''
  return [first, last].filter(Boolean).join(' ') || '—'
}

function isImageUrl(u?: string): u is string {
  return !!u && (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('data:image/'))
}

export default function UserDetailPage() {
  const { role } = useAuth()
  const { tenantId, accountId } = useParams()
  const navigate = useNavigate()

  const [user, setUser] = useState<UserBasic | null>(null)
  const [verifs, setVerifs] = useState<OverviewResponse['verifications']>([])
  const [images, setImages] = useState<OverviewResponse['images']>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    const load = async () => {
      if (!accountId) return
      setLoading(true)
      setError(null)
      try {
        if (role === 'admin' && tenantId) {
          // Prefer overview endpoint when available
          try {
            const res = await api.get(`/tenants/${tenantId}/users/${accountId}/overview`)
            if (!mounted) return
            const data = res.data as OverviewResponse
            setUser(data.user || null)
            setVerifs(Array.isArray(data.verifications) ? data.verifications : [])
            setImages(Array.isArray(data.images) ? data.images : [])
            setLoading(false)
            return
          } catch {
            // Fallback to basic + verifications
            const [u, v] = await Promise.all([
              api.get(`/tenants/${tenantId}/users/${accountId}`),
              api.get(`/verifications`, { params: { tenantId, accountId, page: 1, limit: 50 }, headers: { 'X-Tenant-Id': tenantId } }),
            ])
            if (!mounted) return
            setUser((u.data as UserBasic) || null)
            const payload = v.data as any
            const list = Array.isArray(payload?.verifications) ? payload.verifications : Array.isArray(payload?.data) ? payload.data : []
            setVerifs(list)
            setImages([])
            setLoading(false)
            return
          }
        } else {
          // Tenant view: derive from verifications list filtered by accountId
          const v = await api.get(`/verifications`, { params: { accountId, page: 1, limit: 50 } })
          if (!mounted) return
          const payload = v.data as any
          const list = Array.isArray(payload?.verifications) ? payload.verifications : Array.isArray(payload?.data) ? payload.data : []
          setVerifs(list)
          // Build a minimal user object from verifications if possible
          const first = list[0] as any
          const userGuess: UserBasic = {
            id: accountId,
            name: first?.result?.document?.extracted ? { first: first?.result?.document?.extracted?.firstName, last: first?.result?.document?.extracted?.lastName } : undefined,
            birthdate: first?.result?.document?.extracted?.dateOfBirth,
            referenceId: first?.result?.document?.extracted?.documentNumber,
          }
          setUser(userGuess)
          setImages([])
          setLoading(false)
        }
      } catch (e: any) {
        if (!mounted) return
        setError(e?.response?.data?.message ?? 'Failed to load user')
        setLoading(false)
      }
    }
    load()
    return () => { mounted = false }
  }, [role, tenantId, accountId])

  const backHref = useMemo(() => {
    if (role === 'admin' && tenantId) return `/app/tenants/${tenantId}?tab=users`
    return '/app/users'
  }, [role, tenantId])

  const latestCompletedAt = useMemo(() => {
    if (!verifs || verifs.length === 0) return null as string | null
    const completed = verifs
      .filter(v => v.status === 'completed')
      .sort((a, b) => {
        const aTs = (a as any).updatedAt || a.createdAt
        const bTs = (b as any).updatedAt || b.createdAt
        return new Date(bTs).getTime() - new Date(aTs).getTime()
      })
    const top = completed[0]
    if (!top) return null
    const ts = (top as any).updatedAt || top.createdAt
    return ts || null
  }, [verifs])

  if (loading) return <div className="card">Loading user…</div>
  if (error) return <div className="card text-red-400">{error}</div>

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-lg font-semibold">User Details</div>
        <button className="btn btn-ghost" onClick={() => navigate(backHref)}>Back</button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card md:col-span-2">
          <div className="grid md:grid-cols-2 gap-3 text-sm">
            <div><span className="muted text-xs">Account ID</span><div className="font-mono text-xs break-all">{user?.id || '—'}</div></div>
            <div><span className="muted text-xs">Name</span><div>{normalizeName(user?.name)}</div></div>
            <div><span className="muted text-xs">Birthdate</span><div>{user?.birthdate || '—'}</div></div>
            <div><span className="muted text-xs">Reference</span><div>{user?.referenceId || '—'}</div></div>
            <div><span className="muted text-xs">Created</span><div>{user?.createdAt ? new Date(user.createdAt).toLocaleString() : '—'}</div></div>
            <div><span className="muted text-xs">Last Verified</span><div>{latestCompletedAt ? new Date(latestCompletedAt).toLocaleString() : '—'}</div></div>
          </div>
        </div>
        <div className="card">
          <div className="text-lg font-semibold mb-2">Images</div>
          {(!images || images.length === 0) ? (
            <div className="muted text-sm">No images</div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {images.map((img, i) => (
                <a key={i} href={img.url} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-white/10 bg-white/5">
                  <div className="px-2 py-1 text-xs muted capitalize">{img.type}</div>
                  {isImageUrl(img.url) ? (
                    <img src={img.url} alt={img.type} className="w-full h-36 object-cover" />
                  ) : (
                    <div className="w-full h-36 grid place-items-center text-xs muted">Unsupported</div>
                  )}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="text-lg font-semibold mb-2">Verifications</div>
        <div className="overflow-hidden rounded-xl border border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-white/5">
              <tr>
                <th className="text-left p-3">ID</th>
                <th className="text-left p-3">Status</th>
                <th className="text-left p-3">Provider</th>
                <th className="text-left p-3">Created</th>
              </tr>
            </thead>
            <tbody>
              {(!verifs || verifs.length === 0) && (
                <tr><td className="p-3" colSpan={4}><div className="muted text-sm">No verifications</div></td></tr>
              )}
              {verifs.map(v => (
                <tr key={v.id} className="border-t border-white/5 hover:bg-white/5">
                  <td className="p-3 font-mono text-xs">{v.id.slice(0,8)}…</td>
                  <td className="p-3 capitalize">{v.status}</td>
                  <td className="p-3">{v.providerName || '—'}</td>
                  <td className="p-3">{v.createdAt ? new Date(v.createdAt).toLocaleString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}


