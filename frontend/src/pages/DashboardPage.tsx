import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'
import {
  FolderKanban,
  ShoppingCart,
  AlertTriangle,
  FileText,
  Truck,
  Waves as WavesIcon,
  Users,
  Settings,
  Plus,
} from 'lucide-react'
import Layout from '../components/Layout'
import { LoadingBlock, ErrorBox, StatusBadge, EmptyState } from '../components/ui'
import { api, getErrorMessage } from '../services/api'
import {
  PROCUREMENT_STATUSES,
  BATCH_STATUSES,
  statusOf,
  formatDate,
  formatMoney,
} from '../services/labels'
import { useAuthStore } from '../store/authStore'
import type { Project, PurchaseOrder, DeliveryBatch, Quotation, Supplier, Wave, Notification } from '../types'

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#64748b']

function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
}: {
  title: string
  value: string | number
  subtitle?: string
  icon: React.ElementType
  color: string
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500 font-medium">{title}</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
          {subtitle && <p className="text-xs text-gray-400 mt-1">{subtitle}</p>}
        </div>
        <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${color}`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { user } = useAuthStore()
  const navigate = useNavigate()

  const projectsQ = useQuery({ queryKey: ['projects'], queryFn: async () => (await api.get<Project[]>('/api/projects')).data })
  const ordersQ = useQuery({ queryKey: ['purchase-orders'], queryFn: async () => (await api.get<PurchaseOrder[]>('/api/purchase-orders')).data })
  const quotationsQ = useQuery({ queryKey: ['quotations'], queryFn: async () => (await api.get<Quotation[]>('/api/quotations')).data })
  const suppliersQ = useQuery({ queryKey: ['suppliers'], queryFn: async () => (await api.get<Supplier[]>('/api/suppliers')).data })
  const wavesQ = useQuery({ queryKey: ['waves'], queryFn: async () => (await api.get<Wave[]>('/api/waves')).data })
  const batchesQ = useQuery({ queryKey: ['delivery-batches'], queryFn: async () => (await api.get<DeliveryBatch[]>('/api/delivery-batches')).data })
  const notificationsQ = useQuery({ queryKey: ['notifications'], queryFn: async () => (await api.get<Notification[]>('/api/notifications')).data })

  const loading = projectsQ.isLoading || ordersQ.isLoading
  const firstError = projectsQ.error || ordersQ.error

  const projects = projectsQ.data || []
  const orders = ordersQ.data || []
  const quotations = quotationsQ.data || []
  const suppliers = suppliersQ.data || []
  const waves = wavesQ.data || []
  const batches = batchesQ.data || []
  const notifications = notificationsQ.data || []

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const activeProjects = projects.filter((p) => p.status === 'active').length
  const openOrders = orders.filter((o) => !['arrived', 'in_stock', 'cancelled'].includes(o.procurementStatus)).length
  const overdueOrders = orders.filter(
    (o) =>
      o.planDeliveryDate &&
      new Date(o.planDeliveryDate) < today &&
      !['arrived', 'in_stock', 'cancelled'].includes(o.procurementStatus)
  )
  const acceptedAmount = quotations
    .filter((q) => q.status === 'accepted')
    .reduce((sum, q) => sum + Number(q.totalAmount || 0), 0)
  const inTransit = batches.filter((b) => b.status === 'in_transit').length
  const unread = notifications.filter((n) => !n.isRead).length

  const byStatus = Object.keys(PROCUREMENT_STATUSES)
    .map((status) => ({
      status,
      label: PROCUREMENT_STATUSES[status].label,
      count: orders.filter((o) => o.procurementStatus === status).length,
    }))
    .filter((row) => row.count > 0)

  const pieData = byStatus.map((row) => ({ name: row.label, value: row.count }))

  const upcoming = [...batches]
    .filter((b) => b.status === 'not_shipped' || b.status === 'in_transit')
    .sort((a, b) => {
      const da = a.batchDate ? new Date(a.batchDate).getTime() : Number.MAX_SAFE_INTEGER
      const db = b.batchDate ? new Date(b.batchDate).getTime() : Number.MAX_SAFE_INTEGER
      return da - db
    })
    .slice(0, 5)

  const recentOrders = [...orders]
    .sort((a, b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime())
    .slice(0, 5)

  return (
    <Layout>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Дашборд закупок</h2>
          <p className="text-gray-500 text-sm mt-1">
            Сводка по проектам, волнам, заказам и поставкам
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/purchase-orders" className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium">
            <Plus className="w-4 h-4" /> Заказ на закупку
          </Link>
        </div>
      </div>

      {firstError && <ErrorBox message={getErrorMessage(firstError)} />}
      {loading && <LoadingBlock />}

      {!loading && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-6">
            <KpiCard title="Активные проекты" value={activeProjects} subtitle={`Всего проектов: ${projects.length}`} icon={FolderKanban} color="bg-blue-500" />
            <KpiCard title="Заказы в работе" value={openOrders} subtitle={`Всего заказов: ${orders.length}`} icon={ShoppingCart} color="bg-indigo-500" />
            <KpiCard title="Просроченные заказы" value={overdueOrders.length} subtitle="Плановая дата поставки прошла" icon={AlertTriangle} color="bg-red-500" />
            <KpiCard title="Принятые КП" value={quotations.filter((q) => q.status === 'accepted').length} subtitle={`Сумма: ${formatMoney(acceptedAmount)}`} icon={FileText} color="bg-emerald-500" />
            <KpiCard title="Волны закупок" value={waves.length} subtitle={`Производителей: ${suppliers.length}`} icon={WavesIcon} color="bg-cyan-500" />
            <KpiCard title="Поставки в пути" value={inTransit} subtitle={`Непрочитанных уведомлений: ${unread}`} icon={Truck} color="bg-amber-500" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900 mb-4">Заказы по статусам закупки</h3>
              {byStatus.length === 0 ? (
                <EmptyState title="Заказов пока нет" description="Создайте первый заказ на закупку" />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byStatus} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={60} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" name="Заказов" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900 mb-4">Доли статусов</h3>
              {pieData.length === 0 ? (
                <EmptyState title="Нет данных для диаграммы" />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pieData} dataKey="value" nameKey="name" outerRadius={85} label>
                        {pieData.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200">
              <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
                <h3 className="font-semibold text-gray-900">Последние заказы</h3>
                <Link to="/purchase-orders" className="text-sm text-blue-600 hover:underline">Все заказы</Link>
              </div>
              {recentOrders.length === 0 ? (
                <EmptyState title="Заказов пока нет" />
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                    <tr>
                      <th className="px-5 py-2 text-left">Номер</th>
                      <th className="px-3 py-2 text-left">Дата</th>
                      <th className="px-3 py-2 text-left">Статус</th>
                      <th className="px-5 py-2 text-right">План поставки</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {recentOrders.map((o) => {
                      const st = statusOf(PROCUREMENT_STATUSES, o.procurementStatus)
                      return (
                        <tr key={o.id}>
                          <td className="px-5 py-3 font-medium text-gray-900">{o.orderNumber}</td>
                          <td className="px-3 py-3 text-gray-600">{formatDate(o.orderDate)}</td>
                          <td className="px-3 py-3"><StatusBadge label={st.label} className={st.className} /></td>
                          <td className="px-5 py-3 text-right text-gray-600">{formatDate(o.planDeliveryDate)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200">
              <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
                <h3 className="font-semibold text-gray-900">Поставки в пути и ожидаемые</h3>
                <Link to="/deliveries" className="text-sm text-blue-600 hover:underline">Все поставки</Link>
              </div>
              {upcoming.length === 0 ? (
                <EmptyState title="Ожидаемых поставок нет" />
              ) : (
                <ul className="divide-y divide-gray-100">
                  {upcoming.map((b) => {
                    const st = statusOf(BATCH_STATUSES, b.status)
                    return (
                      <li key={b.id} className="px-5 py-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-gray-900">
                            Партия №{b.batchNumber} · {b.purchaseOrder?.orderNumber || '—'}
                          </p>
                          <p className="text-xs text-gray-500">{formatDate(b.batchDate)}</p>
                        </div>
                        <StatusBadge label={st.label} className={st.className} />
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>

          {overdueOrders.length > 0 && (
            <div className="mt-6 bg-red-50 border border-red-200 rounded-xl p-5">
              <h3 className="font-semibold text-red-800 mb-2 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" /> Просроченные заказы
              </h3>
              <ul className="space-y-1 text-sm text-red-700">
                {overdueOrders.slice(0, 5).map((o) => (
                  <li key={o.id}>
                    {o.orderNumber} — плановая дата {formatDate(o.planDeliveryDate)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {user?.role === 'admin' && (
            <div className="mt-8 bg-blue-50 border border-blue-200 rounded-xl p-5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-medium text-blue-900">Администрирование:</span>
                <button
                  onClick={() => navigate('/admin/users')}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-sm bg-white text-blue-700 rounded-lg hover:bg-blue-100 border border-blue-200"
                >
                  <Users className="w-4 h-4" /> Пользователи
                </button>
                <button
                  onClick={() => navigate('/admin/roles')}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-sm bg-white text-blue-700 rounded-lg hover:bg-blue-100 border border-blue-200"
                >
                  <Settings className="w-4 h-4" /> Роли и права
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Layout>
  )
}