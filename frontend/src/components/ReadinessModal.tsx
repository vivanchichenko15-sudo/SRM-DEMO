import { useEffect, useMemo, useState } from 'react'
import { Modal, ErrorBox, LoadingBlock, inputCls, btnSecondary } from './ui'
import { api, getErrorMessage } from '../services/api'
import { formatDateTime } from '../services/labels'

interface ReadinessItem {
  key: string
  decimalNumber: string
  revision: string
  name: string
  itemType?: string | null
  quantityPerModel: number
  requiredQuantity: number
  orderedQuantity: number
  receivedQuantity: number
  awaitingQuantity: number
  deficitQuantity: number
  uncoveredQuantity: number
  status: 'ready' | 'ordered' | 'deficit'
  expectedDeliveryDate?: string | null
  expectedLastDeliveryDate?: string | null
  orders: {
    orderNumber: string
    supplierName?: string | null
    quantity: number
    expectedDeliveryDate?: string | null
    isOverdue?: boolean
  }[]
  waves: { waveNumber: number; instancesCount: number; isSupplementary: boolean; requiredQuantity: number }[]
}

interface ReadinessData {
  model: { id: string; fullCode?: string; name: string; totalInstances: number }
  generatedAt: string
  summary: {
    itemsTotal: number
    itemsReady: number
    itemsWithDeficit: number
    itemsAwaiting: number
    itemsUncovered: number
    totalDeficit: number
    totalUncovered: number
    expectedCompletionDate?: string | null
    overdueOrdersCount: number
  }
  items: ReadinessItem[]
  overdueOrders: {
    id: string
    orderNumber: string
    supplierName?: string | null
    status: string
    expectedDeliveryDate?: string | null
    overdueDays: number
  }[]
}

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  ready: { label: 'Готово', cls: 'bg-green-100 text-green-700' },
  ordered: { label: 'Ожидается поставка', cls: 'bg-blue-100 text-blue-700' },
  deficit: { label: 'Дефицит', cls: 'bg-red-100 text-red-700' },
}

const fmt = (value: number) => (Number.isInteger(value) ? String(value) : value.toLocaleString('ru-RU', { maximumFractionDigits: 2 }))

export default function ReadinessModal({
  modelId,
  open,
  onClose,
}: {
  modelId: string
  open: boolean
  onClose: () => void
}) {
  const [data, setData] = useState<ReadinessData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get<ReadinessData>(`/api/models/${modelId}/assembly-readiness`)
      setData(res.data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) load()
  }, [open, modelId])

  const items = useMemo(() => {
    if (!data) return []
    const query = search.trim().toLowerCase()
    return data.items.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false
      if (!query) return true
      return `${item.decimalNumber} ${item.name}`.toLowerCase().includes(query)
    })
  }, [data, search, statusFilter])

  return (
    <Modal open={open} title="Дефицит и готовность к сборке" onClose={onClose} xwide>
      {error && <ErrorBox message={error} />}
      {loading && !data ? (
        <LoadingBlock />
      ) : !data ? (
        <p className="text-sm text-gray-500">Нет данных</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-gray-900">
                {data.model.fullCode || data.model.name} · экземпляров: {data.model.totalInstances}
              </p>
              <p className="text-xs text-gray-500">Расчёт на {formatDateTime(data.generatedAt)}</p>
            </div>
            <button className={btnSecondary} onClick={load} disabled={loading}>
              {loading ? 'Обновляю...' : 'Обновить расчёт'}
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-lg border border-green-200 bg-green-50 p-3">
              <p className="text-[11px] uppercase text-green-700">Готово позиций</p>
              <p className="text-xl font-bold text-green-700">{data.summary.itemsReady}</p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="text-[11px] uppercase text-red-700">С дефицитом</p>
              <p className="text-xl font-bold text-red-700">{data.summary.itemsWithDeficit}</p>
              <p className="text-[11px] text-red-600">не покрыто заказами: {data.summary.itemsUncovered}</p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-[11px] uppercase text-amber-700">Общий дефицит, шт.</p>
              <p className="text-xl font-bold text-amber-700">{fmt(data.summary.totalDeficit)}</p>
              <p className="text-[11px] text-amber-600">из них не заказано: {fmt(data.summary.totalUncovered)}</p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-3">
              <p className="text-[11px] uppercase text-gray-500">Ожидаемое закрытие</p>
              <p className="text-sm font-bold text-gray-900 mt-1">
                {data.summary.expectedCompletionDate ? formatDateTime(data.summary.expectedCompletionDate) : '—'}
              </p>
              <p className="text-[11px] text-gray-500">просрочено заказов: {data.summary.overdueOrdersCount}</p>
            </div>
          </div>

          {data.overdueOrders.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs">
              <p className="font-semibold text-red-800 mb-1">Просроченные заказы</p>
              {data.overdueOrders.map((order) => (
                <p key={order.id} className="text-red-700">
                  {order.orderNumber} · {order.supplierName || 'производитель не указан'} · ожидалось {order.expectedDeliveryDate ? formatDateTime(order.expectedDeliveryDate) : '—'} · просрочка {order.overdueDays} дн.
                </p>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <input
              className={`${inputCls} max-w-xs`}
              placeholder="Поиск по ID или наименованию"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select className={`${inputCls} max-w-[220px]`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Все статусы</option>
              <option value="deficit">Дефицит</option>
              <option value="ordered">Ожидается поставка</option>
              <option value="ready">Готово</option>
            </select>
            <span className="text-xs text-gray-500 self-center">Показано {items.length} из {data.items.length}</span>
          </div>

          <div className="overflow-auto max-h-[55vh] border border-gray-200 rounded-lg">
            <table className="min-w-full text-xs">
              <thead className="bg-gray-50 sticky top-0 z-10">
                <tr className="text-left text-gray-600">
                  <th className="px-3 py-2">Статус</th>
                  <th className="px-3 py-2">ID / наименование</th>
                  <th className="px-3 py-2 text-right">На 1 экз.</th>
                  <th className="px-3 py-2 text-right">Требуется</th>
                  <th className="px-3 py-2 text-right">Получено</th>
                  <th className="px-3 py-2 text-right">Заказано</th>
                  <th className="px-3 py-2 text-right">Дефицит</th>
                  <th className="px-3 py-2 text-right">Не заказано</th>
                  <th className="px-3 py-2">Ожидается</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item) => {
                  const meta = STATUS_LABEL[item.status] || STATUS_LABEL.deficit
                  return (
                    <tr key={item.key} className="align-top">
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${meta.cls}`}>{meta.label}</span>
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-mono text-gray-700">{item.decimalNumber} · рев. {item.revision}</p>
                        <p className="font-medium text-gray-900">{item.name}</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Волны: {item.waves.length ? item.waves.map((wave) => `№${wave.waveNumber}${wave.isSupplementary ? 'доп.' : ''} (${wave.instancesCount} экз.) — ${fmt(wave.requiredQuantity)} шт.`).join('; ') : 'нет волн'}
                        </p>
                        {item.orders.length > 0 && (
                          <p className="text-[11px] text-gray-500">
                            Заказы: {item.orders.map((order) => `${order.orderNumber} (${fmt(order.quantity)} шт.${order.expectedDeliveryDate ? `, ожидается ${new Date(order.expectedDeliveryDate).toLocaleDateString('ru-RU')}` : ''}${order.isOverdue ? ', просрочен' : ''})`).join('; ')}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">{fmt(item.quantityPerModel)}</td>
                      <td className="px-3 py-2 text-right">{fmt(item.requiredQuantity)}</td>
                      <td className="px-3 py-2 text-right">{fmt(item.receivedQuantity)}</td>
                      <td className="px-3 py-2 text-right">{fmt(item.orderedQuantity)}</td>
                      <td className={`px-3 py-2 text-right font-semibold ${item.deficitQuantity > 0 ? 'text-red-700' : 'text-green-700'}`}>{fmt(item.deficitQuantity)}</td>
                      <td className={`px-3 py-2 text-right ${item.uncoveredQuantity > 0 ? 'text-red-700 font-semibold' : 'text-gray-500'}`}>{fmt(item.uncoveredQuantity)}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {item.expectedDeliveryDate ? formatDateTime(item.expectedDeliveryDate) : '—'}
                      </td>
                    </tr>
                  )
                })}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-3 py-6 text-center text-gray-500">Нет позиций по выбранным условиям</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  )
}
