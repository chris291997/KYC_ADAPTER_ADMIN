import axios from 'axios'

const api = axios.create({
  baseURL: (import.meta as unknown as { env?: Record<string, string | undefined> })?.env?.VITE_API_BASE_URL || '/api/v1',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken')
  if (token) {
    config.headers = config.headers ?? {}
    // Support Admin/Tenant API keys and JWTs per docs
    if (token.startsWith('kya_admin_')) {
      // Admin API key
      config.headers.Authorization = `Bearer ${token}`
      ;(config.headers as Record<string, string>)['X-Admin-API-Key'] = token
    } else if (token.startsWith('kya_')) {
      // Tenant API key
      config.headers.Authorization = `Bearer ${token}`
      ;(config.headers as Record<string, string>)['x-api-key'] = token
    } else {
      // JWT
      config.headers.Authorization = `Bearer ${token}`
    }
  }
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err?.response?.status === 401) {
      localStorage.removeItem('accessToken')
      // Let upper layers handle showing login
    }
    return Promise.reject(err)
  }
)

export default api
