import { useEffect, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../store/auth'

type Status = 'pending' | 'processing' | 'completed' | 'failed' | 'expired'

interface VerificationItem {
  id: string
  status: Status
  verificationType: string
  createdAt: string
  updatedAt: string
}

function extractList(payload: unknown): VerificationItem[] {
  if (Array.isArray(payload)) return payload as VerificationItem[]
  if (typeof payload === 'object' && payload !== null) {
    const p = payload as Record<string, unknown>
    if (Array.isArray(p.data)) return p.data as VerificationItem[]
    if (Array.isArray(p.items)) return p.items as VerificationItem[]
    if (Array.isArray(p.results)) return p.results as VerificationItem[]
    if (Array.isArray(p.verifications)) return p.verifications as VerificationItem[]
    const data = p.data as Record<string, unknown> | undefined
    if (data && Array.isArray(data.items)) return data.items as VerificationItem[]
  }
  return []
}

export default function VerificationStatusSummary({ tenantId, seedList }: { tenantId?: string; seedList?: Array<{ status: Status }> } = {}) {
  const { role } = useAuth()
  const [counts, setCounts] = useState<Record<Status | 'total', number>>({
    total: 0,
    pending: 0,
    processing: 0,
    completed: 0,
    failed: 0,
    expired: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Listen for seeded data from VerificationsList to avoid extra fetch
  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent
      const detail = ev.detail as { tenantId?: string; items?: Array<{ status: Status }> }
      if (tenantId && detail?.tenantId !== tenantId) return
      const items = detail?.items || []
      if (items.length === 0) return
      const next = { total: items.length, pending: 0, processing: 0, completed: 0, failed: 0, expired: 0 } as Record<Status | 'total', number>
      items.forEach((v) => { next[v.status] = (next[v.status] || 0) + 1 })
      setCounts(next)
      setLoading(false)
    }
    window.addEventListener('seed-verification-summary', handler as EventListener)
    return () => window.removeEventListener('seed-verification-summary', handler as EventListener)
  }, [tenantId])

  useEffect(() => {
    let mounted = true
    // If we have a seed list, compute immediately and skip network
    if (seedList && Array.isArray(seedList) && seedList.length > 0) {
      const next = { total: seedList.length, pending: 0, processing: 0, completed: 0, failed: 0, expired: 0 } as Record<Status | 'total', number>
      seedList.forEach((v) => { next[v.status] = (next[v.status] || 0) + 1 })
      setCounts(next)
      setLoading(false)
      return () => { mounted = false }
    }

    setLoading(true)
    setError(null)
    const params: { page: number; limit: number; tenantId?: string; _ts: number } = { page: 1, limit: 50, _ts: Date.now() }
    if (role === 'admin' && tenantId) params.tenantId = tenantId
    const headers = role === 'admin' && tenantId
      ? { 'X-Tenant-Id': tenantId, 'Cache-Control': 'no-cache' }
      : { 'Cache-Control': 'no-cache' }

    api.get('/verifications', { params, headers })
      .then((res) => {
        if (!mounted) return
        const list = extractList(res.data)
        const next = { total: list.length, pending: 0, processing: 0, completed: 0, failed: 0, expired: 0 } as Record<Status | 'total', number>
        list.forEach((v) => { next[v.status] = (next[v.status] || 0) + 1 })
        setCounts(next)
      })
      .catch((err) => {
        const e = err as { response?: { data?: { message?: string } } }
        setError(e?.response?.data?.message ?? 'Failed to load summary')
      })
      .finally(() => { if (mounted) setLoading(false) })

    return () => { mounted = false }
  }, [tenantId, role, Array.isArray(seedList) ? seedList.length : 0])

  const Badge = ({ label, value, color }: { label: string; value: number; color: string }) => {
    const variant = (() => {
      switch (label) {
        case 'Completed':
          return 'border-emerald-400/30 bg-emerald-600/15 text-emerald-100'
        case 'Failed':
          return 'border-rose-400/30 bg-rose-600/15 text-rose-100'
        case 'Processing':
          return 'border-amber-400/30 bg-amber-600/15 text-amber-100'
        case 'Pending':
          return 'border-sky-400/30 bg-sky-600/15 text-sky-100'
        case 'Total':
        default:
          return 'border-indigo-400/30 bg-indigo-600/15 text-indigo-100'
      }
    })()
    return (
      <div className={`flex items-center justify-between rounded-xl border px-3 py-3 ${variant}`}>
        <span className="text-xs opacity-80">{label}</span>
        <span className={`text-sm font-bold ${color}`}>{value}</span>
      </div>
    )
  }

  if (loading) return <div className="muted text-sm">Loading summary…</div>
  if (error) return <div className="text-sm text-red-400">{error}</div>

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-2 md:gap-3">
      <Badge label="Total" value={counts.total} color="text-slate-200" />
      <Badge label="Completed" value={counts.completed} color="text-emerald-300" />
      <Badge label="Failed" value={counts.failed} color="text-red-300" />
      <Badge label="Processing" value={counts.processing} color="text-amber-300" />
      <Badge label="Pending" value={counts.pending} color="text-sky-300" />
    </div>
  )
}
