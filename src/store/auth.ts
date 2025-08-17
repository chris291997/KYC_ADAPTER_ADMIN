import { create } from 'zustand'
import api from '../lib/api'

export type Role = 'admin' | 'tenant'

interface AuthState {
  role: Role | null
  userEmail: string | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  error: string | null
  login: (role: Role, email: string, password: string) => Promise<boolean>
  logout: () => void
}

export const useAuth = create<AuthState>((set) => ({
  role: null,
  userEmail: null,
  token: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  async login(role, email, password) {
    set({ isLoading: true, error: null })
    try {
      const endpoint = role === 'admin' ? '/auth/login' : '/tenant/auth/login'
      const resp = await api.post(endpoint, { email, password })
      type LoginResponse = { accessToken?: string; data?: { accessToken?: string } }
      const raw = resp.data as LoginResponse
      const accessToken = raw?.accessToken ?? raw?.data?.accessToken
      if (!accessToken) throw new Error('No access token in response')
      localStorage.setItem('accessToken', accessToken)
      set({ role, userEmail: email, token: accessToken, isAuthenticated: true, isLoading: false })
      return true
    } catch (e: unknown) {
      const error = e as { response?: { status?: number; data?: { message?: string } }; message?: string }
      const status = error?.response?.status
      const message = error?.response?.data?.message || error?.message || 'Login failed'
      set({ error: `${message}${status ? ` (HTTP ${status})` : ''}`, isLoading: false })
      return false
    }
  },

  logout() {
    localStorage.removeItem('accessToken')
    set({ role: null, userEmail: null, token: null, isAuthenticated: false })
  }
}))
