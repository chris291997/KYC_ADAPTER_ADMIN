import { useEffect, useMemo, useState } from 'react'
import api from '../lib/api'

type ProcessingMethod = 'direct' | 'external_link'

interface ProviderItem {
  name: string
  displayName?: string
  isHealthy?: boolean
  capabilities?: Record<string, boolean>
  version?: string
}

interface ProviderAssignment {
  id: string
  tenantId: string
  providerName: string
  isPrimary: boolean
  config?: {
    processingMethod?: ProcessingMethod
    maxDailyVerifications?: number
    supportedDocumentTypes?: string[]
    enableMRZ?: boolean
    enableRFID?: boolean
    enableBiometric?: boolean
    webhookUrl?: string
  }
  createdAt?: string
  updatedAt?: string
}

function extractProviders(payload: unknown): ProviderItem[] {
  if (Array.isArray(payload)) return payload as ProviderItem[]
  if (payload && typeof payload === 'object') {
    const p = payload as Record<string, unknown>
    if (Array.isArray(p.providers)) return p.providers as ProviderItem[]
    if (Array.isArray(p.data)) return p.data as ProviderItem[]
  }
  return []
}

function extractAssignments(payload: unknown): ProviderAssignment[] {
  if (Array.isArray(payload)) return payload as ProviderAssignment[]
  if (payload && typeof payload === 'object') {
    const p = payload as Record<string, unknown>
    if (Array.isArray(p.assignments)) return p.assignments as ProviderAssignment[]
    if (Array.isArray(p.data)) return p.data as ProviderAssignment[]
  }
  return []
}

export default function TenantProviders({ tenantId }: { tenantId: string }) {
  const [providers, setProviders] = useState<ProviderItem[]>([])
  const [assignments, setAssignments] = useState<ProviderAssignment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // form state
  const [selectedProvider, setSelectedProvider] = useState<string>('')
  const [isPrimary, setIsPrimary] = useState<boolean>(true)
  const [processingMethod, setProcessingMethod] = useState<ProcessingMethod>('direct')
  const [maxDailyVerifications, setMaxDailyVerifications] = useState<string>('')
  const [supportedDocumentTypes, setSupportedDocumentTypes] = useState<string>('')
  const [enableMRZ, setEnableMRZ] = useState<boolean>(true)
  const [enableRFID, setEnableRFID] = useState<boolean>(false)
  const [enableBiometric, setEnableBiometric] = useState<boolean>(true)
  const [webhookUrl, setWebhookUrl] = useState<string>('')
  const [assignLoading, setAssignLoading] = useState(false)
  const [assignError, setAssignError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    setLoading(true)
    setError(null)
    Promise.all([
      api.get('/admin/providers', { headers: { 'Cache-Control': 'no-cache' } }),
      api.get(`/admin/providers/tenants/${tenantId}`, { headers: { 'Cache-Control': 'no-cache' } }),
    ])
      .then(([provRes, asgRes]) => {
        if (!mounted) return
        setProviders(extractProviders(provRes.data))
        setAssignments(extractAssignments(asgRes.data))
        setLoading(false)
      })
      .catch((err) => {
        if (!mounted) return
        setError(err?.response?.data?.message ?? 'Failed to load providers')
        setLoading(false)
      })
    return () => { mounted = false }
  }, [tenantId])

  const canAssign = useMemo(() => selectedProvider.trim().length > 0 && !assignLoading, [selectedProvider, assignLoading])

  const doAssign = async () => {
    if (!selectedProvider) return
    setAssignLoading(true)
    setAssignError(null)
    try {
      const config: ProviderAssignment['config'] = {
        processingMethod,
        maxDailyVerifications: maxDailyVerifications ? Number(maxDailyVerifications) : undefined,
        supportedDocumentTypes: supportedDocumentTypes
          ? supportedDocumentTypes.split(',').map(s => s.trim()).filter(Boolean)
          : undefined,
        enableMRZ,
        enableRFID,
        enableBiometric,
        webhookUrl: webhookUrl || undefined,
      }
      await api.post(`/admin/providers/tenants/${tenantId}/assign`, {
        providerName: selectedProvider,
        isPrimary,
        config,
      })
      // refresh assignments
      const res = await api.get(`/admin/providers/tenants/${tenantId}`, { headers: { 'Cache-Control': 'no-cache' } })
      setAssignments(extractAssignments(res.data))
      // reset form minimal
      setSelectedProvider('')
      setIsPrimary(true)
    } catch (err) {
      const e = err as { response?: { data?: { message?: string } } }
      setAssignError(e?.response?.data?.message ?? 'Failed to assign provider')
    } finally {
      setAssignLoading(false)
    }
  }

  const setPrimary = async (configId: string) => {
    try {
      await api.put(`/admin/providers/configs/${configId}`, { isPrimary: true })
      const res = await api.get(`/admin/providers/tenants/${tenantId}`, { headers: { 'Cache-Control': 'no-cache' } })
      setAssignments(extractAssignments(res.data))
    } catch {}
  }

  const removeAssignment = async (configId: string) => {
    try {
      await api.delete(`/admin/providers/configs/${configId}`)
      setAssignments(prev => prev.filter(a => a.id !== configId))
    } catch {}
  }

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="text-lg font-semibold mb-2">Assign Provider</div>
        {loading && <div className="muted text-sm">Loading providers…</div>}
        {error && <div className="text-sm text-red-400">{error}</div>}
        {!loading && !error && (
          <div className="grid md:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="muted text-xs">Provider</label>
              <select className="input mt-1" value={selectedProvider} onChange={(e)=>setSelectedProvider(e.target.value)}>
                <option value="">Select provider…</option>
                {providers.map(p => (
                  <option key={p.name} value={p.name}>{p.displayName || p.name}{p.isHealthy===false?' (unhealthy)':''}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="muted text-xs">Processing Method</label>
              <select className="input mt-1" value={processingMethod} onChange={(e)=>setProcessingMethod(e.target.value as ProcessingMethod)}>
                <option value="direct">direct</option>
                <option value="external_link">external_link</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={isPrimary} onChange={(e)=>setIsPrimary(e.target.checked)} /> Primary</label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={enableBiometric} onChange={(e)=>setEnableBiometric(e.target.checked)} /> Biometric</label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={enableMRZ} onChange={(e)=>setEnableMRZ(e.target.checked)} /> MRZ</label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={enableRFID} onChange={(e)=>setEnableRFID(e.target.checked)} /> RFID</label>
            </div>
            <div>
              <label className="muted text-xs">Max Daily Verifications</label>
              <input className="input mt-1" inputMode="numeric" pattern="[0-9]*" placeholder="1000" value={maxDailyVerifications} onChange={(e)=>setMaxDailyVerifications(e.target.value)} />
            </div>
            <div>
              <label className="muted text-xs">Supported Document Types</label>
              <input className="input mt-1" placeholder="passport, drivers_license" value={supportedDocumentTypes} onChange={(e)=>setSupportedDocumentTypes(e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <label className="muted text-xs">Webhook URL</label>
              <input className="input mt-1" placeholder="https://example.com/webhook" value={webhookUrl} onChange={(e)=>setWebhookUrl(e.target.value)} />
            </div>
            {assignError && <div className="text-sm text-red-400 md:col-span-2">{assignError}</div>}
            <div className="md:col-span-2 flex justify-end">
              <button className="btn btn-primary" disabled={!canAssign} onClick={doAssign}>{assignLoading?'Assigning…':'Assign Provider'}</button>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="text-lg font-semibold mb-2">Assignments</div>
        {assignments.length === 0 ? (
          <div className="muted text-sm">No providers assigned</div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-white/5">
                <tr>
                  <th className="text-left p-3">Provider</th>
                  <th className="text-left p-3">Primary</th>
                  <th className="text-left p-3">Method</th>
                  <th className="text-left p-3">Created</th>
                  <th className="text-left p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {assignments.map(a => (
                  <tr key={a.id} className="border-t border-white/5 hover:bg-white/5">
                    <td className="p-3">{a.providerName}</td>
                    <td className="p-3">{a.isPrimary ? <span className="px-2 py-1 text-xs rounded bg-emerald-500/20 text-emerald-300">primary</span> : '—'}</td>
                    <td className="p-3">{a.config?.processingMethod ?? '—'}</td>
                    <td className="p-3">{a.createdAt ? new Date(a.createdAt).toLocaleString() : '—'}</td>
                    <td className="p-3">
                      <div className="flex gap-2">
                        {!a.isPrimary && (
                          <button className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5" onClick={() => setPrimary(a.id)}>Make Primary</button>
                        )}
                        <button className="px-2 py-1 text-xs rounded-md border border-white/10 hover:bg-white/5" onClick={() => removeAssignment(a.id)}>Remove</button>
                      </div>
                    </td>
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


