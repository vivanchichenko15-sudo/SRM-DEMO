import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, Check, RefreshCw, Trash2 } from 'lucide-react'
import Layout from '../components/Layout'
import { PageHeader, btnPrimary, btnSecondary, ErrorBox, LoadingBlock } from '../components/ui'
import { api, getErrorMessage } from '../services/api'
import { formatDateTime } from '../services/labels'

interface NotificationItem {
  id: string
  type: string
  priority: string
  title: string
  message: string
  entityType?: string | null
  entityId?: string | null
  isRead: boolean
  createdAt: string
}

const TYPE_LABEL: Record<string, string> = {
  spec_changed: 'Изменение спецификации',
  order_overdue: 'Просрочка заказа',
  rfq_response_overdue: 'Нет ответа производителя',
}

export default function NotificationsPage() {
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const queryKey = ['notifications']

  const { data = [], isLoading, error: loadError } = useQuery({
    queryKey,
    queryFn: async () => (await api.get<NotificationItem[]>('/api/notifications')).data,
  })

  const refreshMutation = useMutation({
    mutationFn: async () => (await api.post<NotificationItem[]>('/api/notifications/refresh')).data,
    onSuccess: (list) => {
      qc.setQueryData(queryKey, list)
      setError(null)
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const readMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/api/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const removeMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/notifications/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const markAll = async () => {
    const unread = data.filter((item) => !item.isRead)
    for (const item of unread) await api.post(`/api/notifications/${item.id}/read`)
    qc.invalidateQueries({ queryKey })
  }

  return (
    <Layout>
      <PageHeader
        title="Уведомления"
        subtitle="Просрочки заказов, долгие ответы производителей и изменения спецификации."
        actions={
          <>
            <button className={btnSecondary} onClick={() => refreshMutation.mutate()} disabled={refreshMutation.isPending}>
              <RefreshCw className={`w-4 h-4 ${refreshMutation.isPending ? 'animate-spin' : ''}`} /> Пересчитать
            </button>
            <button className={btnPrimary} onClick={markAll} disabled={!data.some((item) => !item.isRead)}>
              <Check className="w-4 h-4" /> Прочитать все
            </button>
          </>
        }
      />
      {(error || loadError) && <ErrorBox message={error || getErrorMessage(loadError)} />}
      {isLoading ? (
        <LoadingBlock />
      ) : data.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          <Bell className="w-8 h-8 mx-auto mb-2 text-gray-300" />
          Уведомлений нет
        </div>
      ) : (
        <div className="space-y-2">
          {data.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-4 flex flex-wrap items-start justify-between gap-3 ${
                item.isRead ? 'bg-white border-gray-200' : 'bg-blue-50/50 border-blue-200'
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{TYPE_LABEL[item.type] || item.type}</span>
                  {item.priority === 'high' && <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700">Важно</span>}
                  <span>{formatDateTime(item.createdAt)}</span>
                </div>
                <p className="font-semibold text-gray-900 mt-1">{item.title}</p>
                <p className="text-sm text-gray-600 mt-0.5">{item.message}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!item.isRead && (
                  <button
                    type="button"
                    className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                    title="Отметить прочитанным"
                    onClick={() => readMutation.mutate(item.id)}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                  title="Удалить"
                  onClick={() => removeMutation.mutate(item.id)}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Layout>
  )
}
