import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuthStore } from './store/authStore'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import ProjectsPage from './pages/ProjectsPage'
import ProjectDetailPage from './pages/ProjectDetailPage'
import SuppliersPage from './pages/SuppliersPage'
import AgentsPage from './pages/AgentsPage'
import ProcurementPage from './pages/ProcurementPage'
import PartListDetailPage from './pages/PartListDetailPage'
import WavesPage from './pages/WavesPage'
import QuotationsPage from './pages/QuotationsPage'
import QuotationDetailPage from './pages/QuotationDetailPage'
import ContractsPage from './pages/ContractsPage'
import PurchaseOrdersPage from './pages/PurchaseOrdersPage'
import DeliveriesPage from './pages/DeliveriesPage'
import ImportPage from './pages/ImportPage'
import TableSettingsPage from './pages/TableSettingsPage'
import ModelCoveragePage from './pages/ModelCoveragePage'
import NotificationsPage from './pages/NotificationsPage'
import AgentBatchesPage from './pages/AgentBatchesPage'
import UsersManagementPage from './pages/admin/UsersManagementPage'
import RolesManagementPage from './pages/admin/RolesManagementPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuthStore()

  if (isLoading) {
    return <div className="flex items-center justify-center h-screen">Загрузка...</div>
  }

  if (!user) {
    return <Navigate to="/login" />
  }

  return <>{children}</>
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuthStore()

  if (isLoading) {
    return <div className="flex items-center justify-center h-screen">Загрузка...</div>
  }

  if (!user) {
    return <Navigate to="/login" />
  }

  if (user.role !== 'admin') {
    return <Navigate to="/" />
  }

  return <>{children}</>
}

function App() {
  const { checkAuth, isLoading } = useAuthStore()

  useEffect(() => {
    checkAuth()
  }, [checkAuth])

  if (isLoading) {
    return <div className="flex items-center justify-center h-screen">Загрузка...</div>
  }

  const wrap = (el: React.ReactNode) => <PrivateRoute>{el}</PrivateRoute>

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={wrap(<DashboardPage />)} />
          <Route path="/projects" element={wrap(<ProjectsPage />)} />
          <Route path="/projects/:id" element={wrap(<ProjectDetailPage />)} />
          <Route path="/settings/projects" element={wrap(<TableSettingsPage />)} />
          <Route path="/coverage/:modelId" element={wrap(<ModelCoveragePage />)} />
        <Route path="/procurement" element={wrap(<ProcurementPage />)} />
          <Route path="/procurement/:id" element={wrap(<PartListDetailPage />)} />
          <Route path="/suppliers" element={wrap(<SuppliersPage />)} />
          <Route path="/agents" element={wrap(<AgentsPage />)} />
          <Route path="/waves" element={wrap(<WavesPage />)} />
          <Route path="/quotations" element={wrap(<QuotationsPage />)} />
          <Route path="/quotations/:id" element={wrap(<QuotationDetailPage />)} />
          <Route path="/contracts" element={wrap(<ContractsPage />)} />
          <Route path="/purchase-orders" element={wrap(<PurchaseOrdersPage />)} />
        <Route path="/agent-batches" element={wrap(<AgentBatchesPage />)} />
          <Route path="/deliveries" element={wrap(<DeliveriesPage />)} />
          <Route path="/import" element={wrap(<ImportPage />)} />
        <Route path="/notifications" element={wrap(<NotificationsPage />)} />

          <Route path="/admin/users" element={<AdminRoute><UsersManagementPage /></AdminRoute>} />
          <Route path="/admin/roles" element={<AdminRoute><RolesManagementPage /></AdminRoute>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App