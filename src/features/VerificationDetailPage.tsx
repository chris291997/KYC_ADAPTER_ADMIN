import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../store/auth'

type Status = 'pending' | 'processing' | 'completed' | 'failed' | 'expired'

type ExtractedFields = {
  firstName?: string
  lastName?: string
  dateOfBirth?: string
  nationality?: string
  documentNumber?: string
  expiryDate?: string
}

interface VerificationDetail {
  id: string
  tenantId?: string
  accountId?: string | null
  providerName?: string
  providerVerificationId?: string
  status: Status
  verificationType: string
  processingMethod?: string
  createdAt?: string
  updatedAt?: string
  result?: {
    overall?: { status?: string; confidence?: number; riskLevel?: string }
    document?: { extracted?: ExtractedFields; checks?: Record<string, string> }
    biometric?: { livenessCheck?: string; faceMatch?: string; confidence?: number }
    metadata?: { imageUrls?: { frontUrl?: string; backUrl?: string; selfieUrl?: string } }
  }
  images?: { front?: string; back?: string; selfie?: string }
  documentImages?: { front?: string; back?: string; selfie?: string }
  files?: { front?: { url?: string } | string; back?: { url?: string } | string; selfie?: { url?: string } | string }
  media?: { front?: { url?: string } | string; back?: { url?: string } | string; selfie?: { url?: string } | string }
}

type LabeledUrl = { label: string; url: string }

function isImageUrl(value: unknown): value is string {
  return typeof value === 'string' && (value.startsWith('http') || value.startsWith('data:image/'))
}

function collectImages(detail: VerificationDetail | null): LabeledUrl[] {
  if (!detail) return []
  const out: LabeledUrl[] = []
  const add = (label: string, v: unknown) => {
    if (isImageUrl(v)) {
      out.push({ label, url: v })
    } else if (v && typeof v === 'object') {
      const obj = v as { url?: unknown }
      if (isImageUrl(obj.url)) {
        out.push({ label, url: obj.url })
      }
    }
  }
  add('front', detail.images?.front)
  add('back', detail.images?.back)
  add('selfie', detail.images?.selfie)
  add('front', detail.documentImages?.front)
  add('back', detail.documentImages?.back)
  add('selfie', detail.documentImages?.selfie)
  add('front', detail.files?.front)
  add('back', detail.files?.back)
  add('selfie', detail.files?.selfie)
  add('front', detail.media?.front)
  add('back', detail.media?.back)
  add('selfie', detail.media?.selfie)
  // Try nested locations inside result.document/media
  const rd = (detail?.result?.document || {}) as {
    images?: { front?: string; back?: string; selfie?: string }
    media?: { front?: { url?: string } | string; back?: { url?: string } | string; selfie?: { url?: string } | string }
  }
  add('front', rd?.images?.front)
  add('back', rd?.images?.back)
  add('selfie', rd?.images?.selfie)
  add('front', rd?.media?.front)
  add('back', rd?.media?.back)
  add('selfie', rd?.media?.selfie)
  // Support documented metadata.imageUrls
  const meta = detail?.result?.metadata?.imageUrls
  if (meta) {
    add('front', meta.frontUrl)
    add('back', meta.backUrl)
    add('selfie', meta.selfieUrl)
  }
  const seen = new Set<string>()
  return out.filter(i => (seen.has(i.url) ? false : (seen.add(i.url), true)))
}

export default function VerificationDetailPage() {
  const { role } = useAuth()
  const params = useParams()
  const navigate = useNavigate()
  const tenantId = params.tenantId
  const verificationId = params.verificationId as string | undefined

  const [detail, setDetail] = useState<VerificationDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!verificationId) return
    let mounted = true
    setLoading(true)
    setError(null)
    api
      .get(`/verifications/${verificationId}`, {
        headers: role === 'admin' && tenantId ? { 'X-Tenant-Id': tenantId } : undefined,
        params: role === 'admin' && tenantId ? { tenantId } : undefined,
      })
      .then((res) => { if (!mounted) return; setDetail(res.data as VerificationDetail) })
      .catch((err) => { if (!mounted) return; setError(err?.response?.data?.message ?? 'Failed to load verification'); })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [verificationId, role, tenantId])

  const images = collectImages(detail)
  const backHref = role === 'admin' && tenantId ? `/app/tenants/${tenantId}?tab=verifications` : '/app/verifications'

  if (loading) return <div className="card">Loading verification…</div>
  if (error) return <div className="card text-red-400">{error}</div>
  if (!detail) return <div className="card">Verification not found</div>
  const overall = detail.result?.overall
  const extracted = (detail.result?.document?.extracted ?? {}) as ExtractedFields
  const checks = (detail.result?.document?.checks ?? {}) as Record<string, string>

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-lg font-semibold">Verification {detail.id?.slice(0,8)}…</div>
        <button className="btn btn-ghost" onClick={() => navigate(backHref)}>Back</button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card md:col-span-2">
          <div className="grid md:grid-cols-2 gap-3 text-sm">
            <div><span className="muted">Status</span><div className="capitalize">{detail.status}</div></div>
            <div><span className="muted">Type</span><div>{detail.verificationType}</div></div>
            <div><span className="muted">Provider</span><div>{detail.providerName ?? '—'}</div></div>
            <div><span className="muted">Provider ID</span><div className="font-mono text-xs break-all">{detail.providerVerificationId ?? '—'}</div></div>
            <div><span className="muted">Created</span><div>{detail.createdAt ? new Date(detail.createdAt).toLocaleString() : '—'}</div></div>
            <div><span className="muted">Updated</span><div>{detail.updatedAt ? new Date(detail.updatedAt).toLocaleString() : '—'}</div></div>
          </div>
          <div className="grid md:grid-cols-3 gap-3 mt-4">
            <StatTile label="Overall" value={overall?.status ?? '—'} variant="indigo" />
            <StatTile label="Confidence" value={overall?.confidence ?? '—'} variant="emerald" />
            <StatTile label="Risk" value={overall?.riskLevel ?? '—'} variant="amber" />
          </div>
        </div>

        <div className="card">
          <div className="font-semibold mb-2">Images</div>
          {images.length === 0 ? (
            <div className="muted text-sm">No images</div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {images.map((img, i) => (
                <div key={i} className="block rounded-lg overflow-hidden border border-white/10 bg-white/5">
                  <div className="px-2 py-1 text-xs muted capitalize">{img.label}</div>
                  <SecureImage src={img.url} tenantId={tenantId} isAdmin={role==='admin'} />
                  <div className="p-2">
                    <a className="text-xs text-blue-300 hover:underline" href={normalizeUrl(img.url)} target="_blank" rel="noreferrer">Open Full</a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="font-semibold mb-2">Extracted Data</div>
        {extracted ? (
          <div className="grid md:grid-cols-3 gap-3 text-sm">
            <Field label="First Name" value={extracted.firstName} />
            <Field label="Last Name" value={extracted.lastName} />
            <Field label="DOB" value={extracted.dateOfBirth} />
            <Field label="Nationality" value={extracted.nationality} />
            <Field label="Doc #" value={extracted.documentNumber} />
            <Field label="Expiry" value={extracted.expiryDate} />
          </div>
        ) : (
          <div className="muted text-sm">No extracted data</div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card">
          <div className="font-semibold mb-2">Document Checks</div>
          {checks ? (
            <div className="grid md:grid-cols-2 gap-2 text-sm">
              {Object.entries(checks as Record<string,string>).map(([k,v]) => (
                <div key={k} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 flex items-center justify-between">
                  <span className="muted text-xs capitalize">{k.replace(/_/g,' ')}</span>
                  <span className={`text-xs font-semibold ${v==='passed'?'text-emerald-300':v==='failed'?'text-rose-300':'text-amber-300'}`}>{v}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="muted text-sm">No checks</div>
          )}
        </div>
        <div className="card">
          <div className="font-semibold mb-2">Raw JSON</div>
          <pre className="text-xs overflow-auto max-h-96 bg-black/30 p-2 rounded-lg border border-white/10">{JSON.stringify(detail, null, 2)}</pre>
        </div>
      </div>
    </div>
  )
}

function Field({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <div className="muted text-xs">{label}</div>
      <div className="text-sm">{value ?? '—'}</div>
    </div>
  )
}

function StatTile({ label, value, variant }: { label: string; value: string | number; variant: 'indigo'|'emerald'|'amber' }) {
  const cls = variant==='emerald'
    ? 'border-emerald-400/30 bg-emerald-600/15 text-emerald-100'
    : variant==='amber'
    ? 'border-amber-400/30 bg-amber-600/15 text-amber-100'
    : 'border-indigo-400/30 bg-indigo-600/15 text-indigo-100'
  return (
    <div className={`rounded-xl border px-3 py-3 ${cls}`}>
      <div className="text-xs opacity-80">{label}</div>
      <div className="text-lg font-bold">{value}</div>
    </div>
  )
}


function normalizeUrl(url: string): string {
  if (url.startsWith('data:image/')) return url
  if (url.startsWith('http://') || url.startsWith('https://')) return url
  const apiBase = (import.meta as unknown as { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL
  if (apiBase) {
    try {
      const u = new URL(apiBase)
      return `${u.origin}${url}`
    } catch {
      return url
    }
  }
  return url
}

function SecureImage({ src, tenantId, isAdmin }: { src: string; tenantId?: string; isAdmin?: boolean }) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [errored, setErrored] = useState(false)
  const isData = src.startsWith('data:image/')
  const isExternal = src.startsWith('http://') || src.startsWith('https://')

  useEffect(() => {
    if (isData || isExternal) return
    let revoked: string | null = null
    const controller = new AbortController()
    const fetchBlob = async () => {
      try {
        const res = await api.get(normalizeUrl(src), {
          responseType: 'blob',
          headers: isAdmin && tenantId ? { 'X-Tenant-Id': tenantId } : undefined,
          signal: controller.signal,
        })
        const url = URL.createObjectURL(res.data)
        revoked = url
        setObjectUrl(url)
      } catch {
        setErrored(true)
      }
    }
    fetchBlob()
    return () => {
      controller.abort()
      if (revoked) URL.revokeObjectURL(revoked)
    }
  }, [src, tenantId, isAdmin, isData, isExternal])

  if (isData) return <img src={src} alt="document" className="w-full h-36 object-cover" />
  if (isExternal) return <img src={src} alt="document" className="w-full h-36 object-cover" />
  if (objectUrl) return <img src={objectUrl} alt="document" className="w-full h-36 object-cover" />
  if (errored) return <div className="p-2 text-xs muted">Unable to load preview</div>
  return <div className="w-full h-36 grid place-items-center text-xs muted">Loading…</div>
}


