import { useEffect, useState } from 'react'
import api from '../lib/api'
import { useAuth } from '../store/auth'
import { useNavigate } from 'react-router-dom'

interface VerificationItem {
  id: string
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'expired'
  verificationType: string
  createdAt: string
  updatedAt: string
}

interface VerificationDetail extends VerificationItem {
  processingMethod?: string
  result?: {
    overall?: { status?: string; confidence?: number; riskLevel?: string }
    document?: {
      extracted?: {
        firstName?: string
        lastName?: string
        dateOfBirth?: string
        nationality?: string
        documentNumber?: string
        expiryDate?: string
      }
      checks?: Record<string, string>
      confidence?: number
    }
    biometric?: { livenessCheck?: string; faceMatch?: string; confidence?: number }
  }
}

function extractList(payload: unknown): VerificationItem[] {
  if (Array.isArray(payload)) return payload as VerificationItem[]
  if (payload && typeof payload === 'object') {
    const p = payload as Record<string, unknown>
    if (Array.isArray(p.verifications)) return p.verifications as VerificationItem[]
    const d = p.data as Record<string, unknown> | undefined
    if (d && Array.isArray((d as { verifications?: unknown }).verifications)) {
      return (d as { verifications: VerificationItem[] }).verifications
    }
    if (Array.isArray(p.data)) return p.data as VerificationItem[]
    if (Array.isArray(p.items)) return p.items as VerificationItem[]
    if (Array.isArray(p.results)) return p.results as VerificationItem[]
    if (d && Array.isArray((d as { items?: unknown }).items)) {
      return (d as { items: VerificationItem[] }).items
    }
  }
  return []
}

// no meta extraction needed for simple pagination like Users tab

export default function VerificationsList({ tenantId, onLoaded }: { tenantId?: string; onLoaded?: (items: VerificationItem[]) => void } = {}) {
  const { role } = useAuth()
  const navigate = useNavigate()
  const [items, setItems] = useState<VerificationItem[]>([])
  const [page, setPage] = useState(1)
  const [limit] = useState(10)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<VerificationDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  // simplified: no dev init guard; allow effect to run normally

  useEffect(() => {
    let mounted = true
    setError(null)
    // bust cache to avoid 304-without-body issues during development
    const params: { page: number; limit: number; tenantId?: string; _ts: number } = { page, limit, _ts: Date.now() }
    const baseHeaders: Record<string, string> = { 'Cache-Control': 'no-cache' }
    if (role === 'admin') {
      if (!tenantId) {
        setItems([])
        setHasMore(false)
        setLoading(false)
        setError('Select a tenant to view its verifications')
        return () => { mounted = false }
      }
      params.tenantId = tenantId
      baseHeaders['X-Tenant-Id'] = tenantId
    }
    setLoading(true)
    api
      .get('/verifications', { params, headers: baseHeaders })
      .then((res) => {
        if (!mounted) return
        const list = extractList(res.data).filter((i): i is VerificationItem => {
          const obj = i as Partial<VerificationItem> | null | undefined
          return !!obj && typeof obj === 'object' && typeof obj.id === 'string' && obj.id.length > 0
        })
        setItems(list)
        setHasMore(list.length === limit)
        if (onLoaded) onLoaded(list)
      })
      .catch((err) => {
        if (!mounted) return
        const e = err as { response?: { data?: { message?: string } } }
        setError(e?.response?.data?.message ?? 'Failed to load')
      })
      .finally(() => { if (mounted) setLoading(false) })

    return () => { mounted = false }
  }, [role, tenantId, page, limit])

  const openDetail = (id: string) => {
    if (!id) return
    setSelectedId(id)
    setDetail(null)
    setDetailLoading(true)
    const fetchDetail = async () => {
      try {
        const res = await api.get(`/verifications/${id}`, {
          headers: role === 'admin' && tenantId ? { 'X-Tenant-Id': tenantId } : undefined,
          params: role === 'admin' && tenantId ? { tenantId } : undefined,
        })
        setDetail(res.data as VerificationDetail)
      } catch {
        setDetail(null)
      } finally {
        setDetailLoading(false)
      }
    }
    fetchDetail()
  }

  const closeDetail = () => {
    setSelectedId(null)
    setDetail(null)
  }

  if (loading) return <div className="muted text-sm">Loading verifications…</div>
  if (error) return <div className="text-red-400 text-sm">{error}</div>

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-white/10">
        <table className="w-full text-sm">
          <thead className="bg-white/5">
            <tr>
              <th className="text-left p-3">ID</th>
              <th className="text-left p-3">Status</th>
              <th className="text-left p-3">Type</th>
              <th className="text-left p-3">Created</th>
              <th className="text-left p-3">Updated</th>
              <th className="text-left p-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td className="p-3" colSpan={6}>
                  <div className="muted text-sm">No verifications found for this account</div>
                </td>
              </tr>
            )}
            {items.map((v, idx) => {
              const id = v?.id ?? ''
              const status = v?.status ?? 'pending'
              const type = v?.verificationType ?? 'document'
              const created = v?.createdAt ? new Date(v.createdAt).toLocaleString() : '—'
              const updated = v?.updatedAt ? new Date(v.updatedAt).toLocaleString() : '—'
              return (
                <tr key={id || idx} className="border-t border-white/5 hover:bg-white/5">
                  <td className="p-3 font-mono text-xs">{id ? `${id.slice(0, 8)}…` : '—'}</td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-1 rounded-md text-xs ${
                        status === 'completed'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : status === 'failed'
                          ? 'bg-red-500/20 text-red-300'
                          : 'bg-slate-500/20 text-slate-300'
                      }`}
                    >
                      {status}
                    </span>
                  </td>
                  <td className="p-3">{type}</td>
                  <td className="p-3">{created}</td>
                  <td className="p-3">{updated}</td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <button className="px-2 py-1 text-xs rounded-md bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-50" onClick={() => openDetail(id)} disabled={!id}>
                        Quick View
                      </button>
                      <button
                        className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5 disabled:opacity-50"
                        onClick={() => {
                          if (!id) return
                          if (role === 'admin' && tenantId) navigate(`/app/tenants/${tenantId}/verifications/${id}?tab=verifications`)
                          else navigate(`/app/verifications/${id}`)
                        }}
                        disabled={!id}
                      >
                        Open Page
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <div className="muted">Page {page} • {(page - 1) * limit + 1}–{page * limit}</div>
        <div className="flex gap-2">
          <button className="px-3 py-1 rounded-md border border-white/10 hover:bg-white/5 disabled:opacity-50" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>Prev</button>
          <button className="px-3 py-1 rounded-md border border-white/10 hover:bg-white/5 disabled:opacity-50" onClick={() => setPage((p) => p + 1)} disabled={!hasMore}>Next</button>
        </div>
      </div>

      {selectedId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm grid place-items-center z-50">
          <div className="w-full max-w-2xl card">
            <div className="flex items-center justify-between">
              <div className="text-lg font-semibold">Verification Details</div>
              <button className="btn btn-ghost" onClick={closeDetail}>Close</button>
            </div>
            {detailLoading && <div className="mt-3 muted text-sm">Loading…</div>}
            {!detailLoading && detail && (
              <div className="mt-4 space-y-4">
                <div className="grid md:grid-cols-2 gap-3 text-sm">
                  <div><span className="muted">ID</span><div className="font-mono text-xs break-all">{detail?.id}</div></div>
                  <div><span className="muted">Status</span><div className="capitalize">{detail?.status}</div></div>
                  <div><span className="muted">Type</span><div>{detail?.verificationType}</div></div>
                  <div><span className="muted">Confidence</span><div>{detail?.result?.overall?.confidence ?? '—'}</div></div>
                </div>
                <DocumentsPreview detail={detail} />
                {detail?.result?.document?.extracted && (
                  <div>
                    <div className="font-semibold mb-2">Extracted</div>
                    <div className="grid md:grid-cols-2 gap-3 text-sm">
                      <div><span className="muted">Name</span><div>{detail?.result?.document?.extracted?.firstName ?? '—'} {detail?.result?.document?.extracted?.lastName ?? ''}</div></div>
                      <div><span className="muted">DOB</span><div>{detail?.result?.document?.extracted?.dateOfBirth ?? '—'}</div></div>
                      <div><span className="muted">Nationality</span><div>{detail?.result?.document?.extracted?.nationality ?? '—'}</div></div>
                      <div><span className="muted">Doc #</span><div>{detail?.result?.document?.extracted?.documentNumber ?? '—'}</div></div>
                      <div><span className="muted">Expiry</span><div>{detail?.result?.document?.extracted?.expiryDate ?? '—'}</div></div>
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <div className="font-semibold">Raw Data</div>
                  <pre className="text-xs overflow-auto max-h-64 bg-black/30 p-2 rounded-lg border border-white/10">{JSON.stringify(detail, null, 2)}</pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function isImageLike(value: unknown): value is string {
  if (typeof value !== 'string') return false
  return value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:image/')
}

// pagination now matches Users tab style

type LabeledUrl = { label: string; url: string }
type MaybeWithUrl = { url?: string } | string | undefined | null
type DocumentContainers = {
  images?: { front?: string; back?: string; selfie?: string }
  documentImages?: { front?: string; back?: string; selfie?: string }
  files?: { front?: { url?: string } | string; back?: { url?: string } | string; selfie?: { url?: string } | string }
  media?: { front?: { url?: string } | string; back?: { url?: string } | string; selfie?: { url?: string } | string }
}

function collectDocumentUrls(detail: unknown): LabeledUrl[] {
  const d = (detail as DocumentContainers) || {}
  const out: LabeledUrl[] = []
  const hasStringUrl = (o: unknown): o is { url: string } => {
    if (typeof o !== 'object' || o === null) return false
    const r = o as Record<string, unknown>
    return typeof r.url === 'string'
  }
  const extract = (val: MaybeWithUrl): string | undefined => {
    if (!val) return undefined
    if (typeof val === 'string') return val
    if (hasStringUrl(val)) return val.url
    return undefined
  }
  const candidates: Array<[string, string | undefined]> = [
    ['front', d.images?.front],
    ['back', d.images?.back],
    ['selfie', d.images?.selfie],
    ['front', d.documentImages?.front],
    ['back', d.documentImages?.back],
    ['selfie', d.documentImages?.selfie],
    ['front', extract(d.files?.front)],
    ['back', extract(d.files?.back)],
    ['selfie', extract(d.files?.selfie)],
    ['front', extract(d.media?.front)],
    ['back', extract(d.media?.back)],
    ['selfie', extract(d.media?.selfie)],
  ]
  for (const [label, val] of candidates) {
    if (val && isImageLike(val)) out.push({ label, url: val })
  }
  const seen = new Set<string>()
  return out.filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)))
}

function DocumentsPreview({ detail }: { detail: unknown }) {
  const images = collectDocumentUrls(detail)
  if (images.length === 0) return null
  return (
    <div>
      <div className="font-semibold mb-2">Documents</div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {images.map((img, idx) => (
          <div key={idx} className="rounded-lg overflow-hidden border border-white/10 bg-white/5">
            <div className="px-2 py-1 text-xs muted capitalize">{img.label}</div>
            <a href={img.url} target="_blank" rel="noreferrer">
              <img src={img.url} alt={img.label} className="w-full h-40 object-cover" />
            </a>
            <div className="p-2">
              <a className="text-xs text-blue-300 hover:underline" href={img.url} target="_blank" rel="noreferrer">Open Full</a>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
