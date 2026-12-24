import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api } from '../services/api'

interface User {
  id: string
  email: string
  firstName: string
  lastName: string
  role: string
  isApproved: boolean
}

interface AuthState {
  user: User | null
  token: string | null
  isLoading: boolean
  setAuth: (user: User, token: string) => void
  logout: () => void
  checkAuth: () => Promise<void>
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isLoading: true,

      setAuth: (user, token) => {
        set({ user, token, isLoading: false })
        api.defaults.headers.common['Authorization'] = `Bearer ${token}`
      },

      logout: () => {
        set({ user: null, token: null, isLoading: false })
        delete api.defaults.headers.common['Authorization']
        localStorage.removeItem('auth-storage')
        window.location.href = '/login'
      },

      checkAuth: async () => {
        try {
          const stored = localStorage.getItem('auth-storage')
          if (stored) {
            const parsed = JSON.parse(stored)
            if (parsed.state.token) {
              api.defaults.headers.common['Authorization'] = `Bearer ${parsed.state.token}`
              const response = await api.get('/api/auth/me')
              set({ user: response.data, isLoading: false })
            } else {
              set({ isLoading: false })
            }
          } else {
            set({ isLoading: false })
          }
        } catch (error) {
          set({ user: null, token: null, isLoading: false })
          localStorage.removeItem('auth-storage')
        }
      },
    }),
    {
      name: 'auth-storage',
    }
  )
)
