import { FormEvent, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Trash2,
  Pencil,
  Truck,
  ChevronDown,
  ChevronRight,
  PackagePlus,
  Scissors,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react'
import Layout from '../components/Layout'
import AgentBatchesPage from './AgentBatchesPage'
import ColumnFilterMenu, {
  ColumnFilter,
  matchesColumnFilter,
} from '../components/ColumnFilterMenu'
import {
  PageHeader,
  StatusBadge,
  Modal,
  FormField,
  ErrorBox,
  LoadingBlock,
  EmptyState,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../components/ui'
import { api, getErrorMessage } from '../services/api'
import { modelCode } from '../services/modelCode'
import {
  BATCH_STATUSES,
  BATCH_ITEM_STATUSES,
  statusOf,
  formatDate,
  formatWeight,
  toOptions,
} from '../services/labels'
import type { BatchItem, Delivery, DeliveryBatch, PurchaseOrder } from '../types'

const today = () => new Date().toISOString().slice(0, 10)

const emptyDeliveryForm = {
  purchaseOrderId: '',
  agentId: '',
  notes: '',
}

const emptyItemForm = {
  purchaseOrderItemId: '',
  decimalNumber: '',
  name: '',
  quantityExpected: 1,
  quantityReceived: 0,
  status: 'pending',
  receivedDate: '',
  notes: '',
}

const ADD_ITEM_COLUMNS = [
  { key: 'decimalNumber', label: 'ID элемента', numeric: false },
  { key: 'name', label: 'Наименование', numeric: false },
  { key: 'ordered', label: 'Заказано', numeric: true },
  { key: 'otherQty', label: 'В других партиях', numeric: true },
  { key: 'currentQty', label: 'В этой партии', numeric: true },
  { key: 'available', label: 'Свободный остаток', numeric: true },
] as const

type TabKey = 'orders' | 'agents' | 'agent-batches'

function aggregateDeliveryStatus(batches?: DeliveryBatch[]) {
  const statuses = (batches || []).map((batch) => batch.status)
  if (!statuses.length) return 'not_shipped'
  if (statuses.every((status) => status === 'received')) return 'received'
  if (statuses.some((status) => status === 'in_transit')) return 'in_transit'
  if (statuses.some((status) => status === 'partial')) return 'partial'
  return 'not_shipped'
}

export default function DeliveriesPage() {
  const qc = useQueryClient()
  const [tab, setTab] = useState<TabKey>('orders')
  const [expandedDeliveryId, setExpandedDeliveryId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false)
  const [editingDelivery, setEditingDelivery] = useState<Delivery | null>(null)
  const [deliveryForm, setDeliveryForm] = useState(emptyDeliveryForm)

  const [batchEditOpen, setBatchEditOpen] = useState(false)
  const [editingBatch, setEditingBatch] = useState<DeliveryBatch | null>(null)
  const [batchForm, setBatchForm] = useState({
    batchDate: today(),
    status: 'not_shipped',
    trackingNumber: '',
    manualWeight: '',
    notes: '',
  })

  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [itemBatch, setItemBatch] = useState<DeliveryBatch | null>(null)
  const [editingItem, setEditingItem] = useState<BatchItem | null>(null)
  const [itemForm, setItemForm] = useState(emptyItemForm)
  const [addItemsFullscreen, setAddItemsFullscreen] = useState(false)
  const [addItemFilters, setAddItemFilters] = useState<Record<string, ColumnFilter>>({})
  const [addQuantities, setAddQuantities] = useState<Record<string, number>>({})

  const [splitBatch, setSplitBatch] = useState<DeliveryBatch | null>(null)
  const [splitQuantities, setSplitQuantities] = useState<Record<string, number>>({})

  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([])
  const [agentBatchModalOpen, setAgentBatchModalOpen] = useState(false)
  const [agentBatchForm, setAgentBatchForm] = useState({
    agentId: '',
    number: '',
    shipDate: today(),
    notes: '',
  })

  const {
    data: deliveries = [],
    isLoading,
    error: loadError,
  } = useQuery({
    queryKey: ['deliveries'],
    queryFn: async () => (await api.get<Delivery[]>('/api/deliveries')).data,
  })
  const { data: orders = [] } = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: async () => (await api.get<PurchaseOrder[]>('/api/purchase-orders')).data,
  })
  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/api/agents')).data,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['deliveries'] })
    qc.invalidateQueries({ queryKey: ['delivery-batches'] })
    qc.invalidateQueries({ queryKey: ['purchase-orders'] })
    qc.invalidateQueries({ queryKey: ['part-lists'] })
    qc.invalidateQueries({ queryKey: ['part-list'] })
    qc.invalidateQueries({ queryKey: ['agent-batches'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const deliveryMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        agentId: deliveryForm.agentId || undefined,
        notes: deliveryForm.notes.trim() || undefined,
      }
      if (editingDelivery) {
        return api.put(`/api/deliveries/${editingDelivery.id}`, payload)
      }
      return api.post('/api/deliveries', {
        ...payload,
        purchaseOrderId: deliveryForm.purchaseOrderId,
      })
    },
    onSuccess: () => {
      setDeliveryModalOpen(false)
      setEditingDelivery(null)
      setDeliveryForm(emptyDeliveryForm)
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteDeliveryMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/deliveries/${id}`),
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const createBatchMutation = useMutation({
    mutationFn: async (delivery: Delivery) => {
      const sameOrder = deliveries.filter((item) => item.purchaseOrderId === delivery.purchaseOrderId)
      const maxBatchNumber = sameOrder
        .flatMap((item) => item.batches || [])
        .reduce((max, batch) => Math.max(max, batch.batchNumber), 0)
      return api.post('/api/delivery-batches', {
        purchaseOrderId: delivery.purchaseOrderId,
        deliveryId: delivery.id,
        agentId: delivery.agentId || undefined,
        batchNumber: maxBatchNumber + 1,
        status: 'not_shipped',
      })
    },
    onSuccess: () => {
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const batchMutation = useMutation({
    mutationFn: async () => {
      if (!editingBatch) throw new Error('Партия не выбрана')
      const manualRaw = batchForm.manualWeight.replace(',', '.').trim()
      const manualWeight = manualRaw === '' ? null : Number(manualRaw)
      if (manualWeight !== null && (!Number.isFinite(manualWeight) || manualWeight < 0)) {
        throw new Error('Вес должен быть неотрицательным числом')
      }
      return api.put(`/api/delivery-batches/${editingBatch.id}`, {
        batchDate: batchForm.batchDate || undefined,
        status: batchForm.status,
        trackingNumber: batchForm.trackingNumber.trim() || undefined,
        manualWeight,
        notes: batchForm.notes.trim() || undefined,
      })
    },
    onSuccess: () => {
      setBatchEditOpen(false)
      setEditingBatch(null)
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const saveItemMutation = useMutation({
    mutationFn: async () => {
      if (!itemBatch) throw new Error('Партия не выбрана')
      if (editingItem) {
        return (
          await api.put(`/api/delivery-batches/items/${editingItem.id}`, {
            quantityExpected: Number(itemForm.quantityExpected),
            quantityReceived: Number(itemForm.quantityReceived),
            status: itemForm.status,
            receivedDate: itemForm.receivedDate || undefined,
            notes: itemForm.notes,
          })
        ).data
      }
      return (
        await api.post(`/api/delivery-batches/${itemBatch.id}/items`, {
          purchaseOrderItemId: itemForm.purchaseOrderItemId || undefined,
          decimalNumber: itemForm.decimalNumber.trim() || undefined,
          name: itemForm.name.trim() || undefined,
          quantityExpected: Number(itemForm.quantityExpected),
          quantityReceived: Number(itemForm.quantityReceived),
          status: itemForm.status,
          receivedDate: itemForm.receivedDate || undefined,
          notes: itemForm.notes.trim() || undefined,
        })
      ).data
    },
    onSuccess: () => {
      setItemModalOpen(false)
      setEditingItem(null)
      setItemBatch(null)
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteItemMutation = useMutation({
    mutationFn: async (itemId: string) => api.delete(`/api/delivery-batches/items/${itemId}`),
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const addOrderItemsMutation = useMutation({
    mutationFn: async () => {
      if (!itemBatch) throw new Error('Партия не выбрана')
      const items = (itemBatch.purchaseOrder?.items || [])
        .map((item) => ({
          purchaseOrderItemId: item.id,
          quantityExpected: Number(addQuantities[item.id] || 0),
        }))
        .filter((item) => item.quantityExpected > 0)
      if (!items.length) throw new Error('Укажите количество хотя бы для одной позиции')
      return api.post(`/api/delivery-batches/${itemBatch.id}/items/bulk`, { items })
    },
    onSuccess: () => {
      closeItemModal()
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const createAgentBatchMutation = useMutation({
    mutationFn: async () => {
      if (!agentBatchForm.agentId) throw new Error('Выберите агента')
      if (!agentBatchForm.shipDate) throw new Error('Укажите дату отправки')
      return api.post('/api/agent-batches', {
        agentId: agentBatchForm.agentId,
        number: agentBatchForm.number.trim() || undefined,
        shipDate: agentBatchForm.shipDate,
        notes: agentBatchForm.notes.trim() || undefined,
        deliveryBatchIds: selectedBatchIds,
      })
    },
    onSuccess: () => {
      setAgentBatchModalOpen(false)
      setSelectedBatchIds([])
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const splitMutation = useMutation({
    mutationFn: async () => {
      if (!splitBatch) throw new Error('Партия не выбрана')
      const items = (splitBatch.items || [])
        .map((item) => ({ batchItemId: item.id, quantity: Number(splitQuantities[item.id] || 0) }))
        .filter((item) => item.quantity > 0)
      if (!items.length) throw new Error('Укажите количество для переноса в новую партию')
      return api.post(`/api/delivery-batches/${splitBatch.id}/split`, { items })
    },
    onSuccess: () => {
      setSplitBatch(null)
      setSplitQuantities({})
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const selectableBatchIds = useMemo(
    () =>
      deliveries.flatMap((delivery) =>
        (delivery.batches || []).filter((batch) => !batch.agentBatchId).map((batch) => batch.id),
      ),
    [deliveries],
  )

  const toggleBatchSelection = (batchId: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId],
    )
  }

  const openAgentBatchModal = () => {
    if (!selectedBatchIds.length) {
      setError('Выберите хотя бы одну партию поставки')
      return
    }
    const selectedEntries = deliveries.flatMap((delivery) =>
      (delivery.batches || [])
        .filter((batch) => selectedBatchIds.includes(batch.id))
        .map((batch) => ({ delivery, batch })),
    )
    const first = selectedEntries[0]
    const order = first?.delivery.purchaseOrder
    const defaultAgentId =
      first?.delivery.agentId ||
      first?.delivery.agent?.id ||
      order?.agent?.id ||
      order?.agentId ||
      agents[0]?.id ||
      ''
    setAgentBatchForm({
      agentId: defaultAgentId,
      number: '',
      shipDate: today(),
      notes: '',
    })
    setError(null)
    setAgentBatchModalOpen(true)
  }

  const itemsCount = useMemo(
    () =>
      deliveries.reduce(
        (sum, delivery) =>
          sum + (delivery.batches || []).reduce((batchSum, batch) => batchSum + (batch.items?.length || 0), 0),
        0,
      ),
    [deliveries],
  )

  const deliveriesByAgent = useMemo(() => {
    const map = new Map<string, { id: string; name: string; items: Delivery[] }>()
    for (const delivery of deliveries) {
      const key = delivery.agentId || delivery.agent?.id || 'none'
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          name: delivery.agent?.name || 'Без агента',
          items: [],
        })
      }
      map.get(key)!.items.push(delivery)
    }
    return Array.from(map.values())
  }, [deliveries])

  const orderItemRows = useMemo(() => {
    const batchId = itemBatch?.id || ''
    const orderItems = itemBatch?.purchaseOrder?.items || []
    return orderItems.map((item) => {
      const allocations = item.batchItems || []
      const currentQty = allocations
        .filter((row) => row.batchId === batchId)
        .reduce((sum, row) => sum + row.quantityExpected, 0)
      const otherQty = allocations
        .filter((row) => row.batchId !== batchId)
        .reduce((sum, row) => sum + row.quantityExpected, 0)
      const ordered = item.quantityOrdered || 0
      const available = Math.max(0, ordered - otherQty - currentQty)
      return {
        item,
        decimalNumber: item.decimalNumber || item.item?.decimalNumber || '',
        name: item.name || item.item?.name || '',
        ordered,
        otherQty,
        currentQty,
        available,
      }
    })
  }, [itemBatch])

  const addColumnValues = useMemo(() => {
    const result: Record<string, string[]> = {}
    for (const col of ADD_ITEM_COLUMNS) {
      result[col.key] = Array.from(
        new Set(orderItemRows.map((row) => String((row as Record<string, unknown>)[col.key] ?? ''))),
      )
    }
    return result
  }, [orderItemRows])

  const filteredOrderItemRows = useMemo(
    () =>
      orderItemRows.filter((row) =>
        ADD_ITEM_COLUMNS.every((col) => {
          const filter = addItemFilters[col.key]
          if (!filter) return true
          return matchesColumnFilter(
            String((row as Record<string, unknown>)[col.key] ?? ''),
            filter,
          )
        }),
      ),
    [orderItemRows, addItemFilters],
  )

  const totalToAdd = orderItemRows.reduce(
    (sum, row) => sum + Math.min(row.available, Math.max(0, Number(addQuantities[row.item.id] || 0))),
    0,
  )
  const selectedItemCount = orderItemRows.filter(
    (row) => Number(addQuantities[row.item.id] || 0) > 0,
  ).length

  const openCreateDelivery = () => {
    const firstOrder = orders[0]
    setEditingDelivery(null)
    setDeliveryForm({
      purchaseOrderId: firstOrder?.id || '',
      agentId: firstOrder?.agent?.id || firstOrder?.agentId || '',
      notes: '',
    })
    setError(null)
    setDeliveryModalOpen(true)
  }

  const openEditDelivery = (delivery: Delivery) => {
    setEditingDelivery(delivery)
    setDeliveryForm({
      purchaseOrderId: delivery.purchaseOrderId,
      agentId: delivery.agentId || delivery.agent?.id || '',
      notes: delivery.notes || '',
    })
    setError(null)
    setDeliveryModalOpen(true)
  }

  const handleDeliveryOrderChange = (orderId: string) => {
    const order = orders.find((item) => item.id === orderId)
    setDeliveryForm((prev) => ({
      ...prev,
      purchaseOrderId: orderId,
      agentId: order?.agent?.id || order?.agentId || prev.agentId,
    }))
  }

  const openEditBatch = (batch: DeliveryBatch) => {
    setEditingBatch(batch)
    setBatchForm({
      batchDate: batch.batchDate ? String(batch.batchDate).slice(0, 10) : '',
      status: batch.status,
      trackingNumber: batch.trackingNumber || '',
      manualWeight: batch.manualWeight !== null && batch.manualWeight !== undefined ? String(batch.manualWeight) : '',
      notes: batch.notes || '',
    })
    setError(null)
    setBatchEditOpen(true)
  }

  const closeItemModal = () => {
    setItemModalOpen(false)
    setEditingItem(null)
    setItemBatch(null)
    setAddItemsFullscreen(false)
    setAddItemFilters({})
    setAddQuantities({})
    setError(null)
  }

  const openAddItem = (delivery: Delivery, batch: DeliveryBatch) => {
    setItemBatch({ ...batch, purchaseOrder: delivery.purchaseOrder })
    setEditingItem(null)
    setItemForm(emptyItemForm)
    setAddItemsFullscreen(false)
    setAddItemFilters({})
    setAddQuantities({})
    setError(null)
    setItemModalOpen(true)
  }

  const openEditItem = (delivery: Delivery, batch: DeliveryBatch, item: BatchItem) => {
    setItemBatch({ ...batch, purchaseOrder: delivery.purchaseOrder })
    setEditingItem(item)
    setItemForm({
      purchaseOrderItemId: item.purchaseOrderItemId || '',
      decimalNumber: item.decimalNumber || item.item?.decimalNumber || item.purchaseOrderItem?.decimalNumber || '',
      name: item.name || item.item?.name || item.purchaseOrderItem?.name || '',
      quantityExpected: item.quantityExpected,
      quantityReceived: item.quantityReceived,
      status: item.status,
      receivedDate: item.receivedDate ? item.receivedDate.slice(0, 10) : '',
      notes: item.notes || '',
    })
    setAddItemsFullscreen(false)
    setError(null)
    setItemModalOpen(true)
  }

  const openSplit = (batch: DeliveryBatch) => {
    setSplitBatch(batch)
    setSplitQuantities({})
    setError(null)
  }

  const submitDelivery = (e: FormEvent) => {
    e.preventDefault()
    if (!deliveryForm.purchaseOrderId) {
      setError('Выберите заказ')
      return
    }
    deliveryMutation.mutate()
  }

  const submitItem = (e: FormEvent) => {
    e.preventDefault()
    if (Number(itemForm.quantityExpected) < 1) {
      setError('Количество должно быть больше 0')
      return
    }
    saveItemMutation.mutate()
  }

  const renderBatch = (delivery: Delivery, batch: DeliveryBatch) => {
    const batchStatus = statusOf(BATCH_STATUSES, batch.status)
    const items = batch.items || []
    return (
      <div key={batch.id} className="rounded-lg border border-gray-200 bg-white p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <input
              type="checkbox"
              className="mt-1 accent-blue-600"
              checked={selectedBatchIds.includes(batch.id)}
              disabled={Boolean(batch.agentBatchId)}
              title={
                batch.agentBatchId
                  ? `Партия уже включена в партию агента ${batch.agentBatch?.number || ''}`
                  : 'Выбрать партию для формирования партии поставки'
              }
              onChange={() => toggleBatchSelection(batch.id)}
            />
            <div>
              <p className="text-sm font-semibold text-gray-800">
                Партия №{batch.batchNumber}
                {batch.agentBatch ? ` · партия агента ${batch.agentBatch.number}` : ''}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <StatusBadge label={batchStatus.label} className={batchStatus.className} />
                <span className="text-xs text-gray-500">
                  Дата: {formatDate(batch.batchDate)} · позиций: {items.length} · вес: {formatWeight(batch.weight)}
                  {batch.weightOverridden ? ' (вручную)' : ''}
                  {batch.weightComplete === false && batch.weight != null ? ' *' : ''}
                  {batch.trackingNumber ? ` · трек: ${batch.trackingNumber}` : ''}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {items.length > 0 && (
              <button
                type="button"
                className={`${btnSecondary} px-2.5 py-1 text-xs`}
                onClick={() => openSplit(batch)}
              >
                <Scissors className="w-3.5 h-3.5" /> Раздробить
              </button>
            )}
            <button type="button" className={`${btnSecondary} px-2.5 py-1 text-xs`} onClick={() => openAddItem(delivery, batch)}>
              <PackagePlus className="w-3.5 h-3.5" /> Элемент
            </button>
            <button
              type="button"
              className="p-1.5 text-gray-500 hover:text-blue-600"
              title="Редактировать партию"
              onClick={() => openEditBatch(batch)}
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="p-1.5 text-gray-500 hover:text-red-600"
              title="Удалить партию"
              onClick={() => {
                if (window.confirm(`Удалить партию №${batch.batchNumber}?`)) {
                  api.delete(`/api/delivery-batches/${batch.id}`).then(() => invalidate())
                }
              }}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
        {items.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs min-w-[760px]">
              <thead className="bg-gray-50 text-gray-500 uppercase">
                <tr>
                  <th className="px-2 py-2 text-left">ID элемента</th>
                  <th className="px-2 py-2 text-left">Наименование</th>
                  <th className="px-2 py-2 text-right">Ожидается</th>
                  <th className="px-2 py-2 text-right">Получено</th>
                  <th className="px-2 py-2 text-left">Статус</th>
                  <th className="px-2 py-2 text-left">Дата получения</th>
                  <th className="px-2 py-2 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item) => {
                  const itemStatus = statusOf(BATCH_ITEM_STATUSES, item.status)
                  return (
                    <tr key={item.id} className="hover:bg-gray-50 align-top">
                      <td className="px-2 py-2 font-mono text-gray-700">
                        {item.decimalNumber || item.item?.decimalNumber || item.purchaseOrderItem?.decimalNumber || '—'}
                      </td>
                      <td className="px-2 py-2 text-gray-800">
                        {item.name || item.item?.name || item.purchaseOrderItem?.name || '—'}
                      </td>
                      <td className="px-2 py-2 text-right text-gray-700">{item.quantityExpected}</td>
                      <td className="px-2 py-2 text-right text-gray-700">{item.quantityReceived}</td>
                      <td className="px-2 py-2">
                        <StatusBadge label={itemStatus.label} className={itemStatus.className} />
                      </td>
                      <td className="px-2 py-2 text-gray-500">{formatDate(item.receivedDate)}</td>
                      <td className="px-2 py-2">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            className="p-1 text-gray-500 hover:text-blue-600"
                            title="Редактировать элемент"
                            onClick={() => openEditItem(delivery, batch, item)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            className="p-1 text-gray-500 hover:text-red-600"
                            title="Удалить элемент"
                            onClick={() => {
                              if (window.confirm('Удалить элемент из партии?')) {
                                deleteItemMutation.mutate(item.id)
                              }
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    )
  }

  return (
    <Layout>
      <PageHeader
        title="Поставки"
        subtitle={`Поставки заказов и партии поставки. Поставок: ${deliveries.length}, позиций: ${itemsCount}`}
        actions={
          <button className={btnPrimary} onClick={openCreateDelivery} disabled={orders.length === 0}>
            <Plus className="w-4 h-4" /> Добавить поставку
          </button>
        }
      />

      {(loadError || error) && <ErrorBox message={error || getErrorMessage(loadError)} />}

      <div className="flex flex-wrap gap-2 mb-4">
        {(
          [
            { key: 'orders', label: 'Все заказы' },
            { key: 'agents', label: 'По агентам' },
            { key: 'agent-batches', label: 'Партии агента' },
          ] as { key: TabKey; label: string }[]
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
              tab === item.key
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            }`}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'orders' && (
        <div className="bg-white rounded-xl border border-gray-200 px-4 py-3 mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-gray-600">
            Выбрано партий: <b>{selectedBatchIds.length}</b>
            {selectedBatchIds.length > 0 && (
              <button
                type="button"
                className="ml-3 text-xs text-blue-600 hover:underline"
                onClick={() => setSelectedBatchIds([])}
              >
                Сбросить
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectableBatchIds.length > 0 && (
              <button
                type="button"
                className={`${btnSecondary} px-3 py-1.5 text-xs`}
                onClick={() => setSelectedBatchIds(selectableBatchIds)}
              >
                Выбрать все партии
              </button>
            )}
            <button
              type="button"
              className={btnPrimary}
              disabled={!selectedBatchIds.length}
              onClick={openAgentBatchModal}
            >
              <PackagePlus className="w-4 h-4" /> Сформировать партию поставки
            </button>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-3">
          {isLoading ? (
            <div className="bg-white rounded-xl border border-gray-200"><LoadingBlock /></div>
          ) : deliveries.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200">
              <EmptyState
                title="Поставок пока нет"
                description="Поставка создаётся автоматически при создании заказа на закупку."
              />
            </div>
          ) : (
            deliveries.map((delivery) => {
              const open = expandedDeliveryId === delivery.id
              const order = delivery.purchaseOrder
              const project = order?.partList?.project || order?.wave?.model?.project
              const deliveryStatus = statusOf(BATCH_STATUSES, aggregateDeliveryStatus(delivery.batches))
              const batches = delivery.batches || []
              const positions = batches.reduce((sum, batch) => sum + (batch.items?.length || 0), 0)
              return (
                <div key={delivery.id} className="bg-white rounded-xl shadow-sm border border-gray-200">
                  <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <button
                      type="button"
                      className="p-1 text-gray-400 hover:text-gray-700 rounded"
                      onClick={() => setExpandedDeliveryId(open ? null : delivery.id)}
                      title={open ? 'Свернуть поставку' : 'Раскрыть поставку'}
                    >
                      {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                    <div className="min-w-[140px]">
                      <p className="inline-flex items-center gap-2 text-sm font-semibold text-gray-900">
                        <Truck className="w-4 h-4 text-gray-400" />
                        {order?.orderNumber || '—'}
                      </p>
                      <p className="text-xs text-gray-500">Поставка №{delivery.deliveryNumber}</p>
                    </div>
                    <div className="min-w-[180px] flex-1 text-xs text-gray-600">
                      {project ? `${project.code} — ${project.name}` : '—'}
                      {order?.wave && (
                        <p className="text-gray-500">
                          Волна №{order.wave.waveNumber} · {modelCode(order.wave.model)}
                        </p>
                      )}
                    </div>
                    <div className="text-xs text-gray-600 min-w-[140px]">
                      <p>Производитель: <span className="text-gray-800">{order?.supplier?.name || '—'}</span></p>
                      <p>Агент: <span className="text-gray-800">{delivery.agent?.name || '—'}</span></p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge label={deliveryStatus.label} className={deliveryStatus.className} />
                      <span className="text-xs text-gray-500">
                        партий: {batches.length} · позиций: {positions}
                      </span>
                    </div>
                    <div className="ml-auto flex items-center gap-1">
                      <button
                        type="button"
                        className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                        title="Редактировать поставку"
                        onClick={() => openEditDelivery(delivery)}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                        title="Удалить поставку"
                        onClick={() => {
                          if (window.confirm(`Удалить поставку №${delivery.deliveryNumber} по заказу ${order?.orderNumber || ''}?`)) {
                            deleteDeliveryMutation.mutate(delivery.id)
                          }
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {open && (
                    <div className="border-t border-gray-100 bg-gray-50/60 px-4 py-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                          Партии поставки ({batches.length})
                        </p>
                        <button
                          type="button"
                          className={`${btnSecondary} px-3 py-1.5 text-xs`}
                          onClick={() => createBatchMutation.mutate(delivery)}
                          disabled={createBatchMutation.isPending}
                        >
                          <Plus className="w-3.5 h-3.5" /> Добавить партию
                        </button>
                      </div>
                      {batches.length === 0 ? (
                        <p className="text-xs text-gray-500">
                          Партий пока нет. Добавьте партию и заполните состав или раздробьте существующую.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {batches.map((batch) => renderBatch(delivery, batch))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {tab === 'agents' && (
        <div className="space-y-4">
          {isLoading ? (
            <div className="bg-white rounded-xl border border-gray-200"><LoadingBlock /></div>
          ) : deliveriesByAgent.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200">
              <EmptyState title="Нет поставок" description="Данные по агентам появятся после создания поставок." />
            </div>
          ) : (
            deliveriesByAgent.map((group) => (
              <div key={group.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">Агент: {group.name}</h3>
                    <p className="text-xs text-gray-500">
                      Поставок: {group.items.length} · заказов:{' '}
                      {new Set(group.items.map((item) => item.purchaseOrderId)).size}
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {group.items.map((delivery) => {
                    const deliveryStatus = statusOf(BATCH_STATUSES, aggregateDeliveryStatus(delivery.batches))
                    const batches = delivery.batches || []
                    const positions = batches.reduce((sum, batch) => sum + (batch.items?.length || 0), 0)
                    return (
                      <div
                        key={delivery.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-gray-800">
                            {delivery.purchaseOrder?.orderNumber || '—'} · Поставка №{delivery.deliveryNumber}
                          </p>
                          <p className="text-gray-500">
                            {delivery.purchaseOrder?.supplier?.name || 'производитель не указан'} · партий: {batches.length} · позиций: {positions}
                          </p>
                        </div>
                        <StatusBadge label={deliveryStatus.label} className={deliveryStatus.className} />
                      </div>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'agent-batches' && <AgentBatchesPage embedded />}

      <Modal
        open={deliveryModalOpen}
        title={editingDelivery ? 'Редактировать поставку' : 'Новая поставка'}
        onClose={() => setDeliveryModalOpen(false)}
      >
        <form onSubmit={submitDelivery} className="space-y-4">
          {error && <ErrorBox message={error} />}
          {!editingDelivery ? (
            <FormField label="Заказ на закупку" required>
              <select
                className={inputCls}
                value={deliveryForm.purchaseOrderId}
                onChange={(e) => handleDeliveryOrderChange(e.target.value)}
              >
                <option value="">— выберите заказ —</option>
                {orders.map((order) => (
                  <option key={order.id} value={order.id}>
                    {order.orderNumber} · {order.supplier?.name || order.quotation?.supplier?.name || '—'}
                  </option>
                ))}
              </select>
            </FormField>
          ) : (
            <p className="text-sm text-gray-500">
              Заказ: <span className="font-medium text-gray-800">{editingDelivery.purchaseOrder?.orderNumber || '—'}</span>
            </p>
          )}
          <FormField label="Агент поставки">
            <select
              className={inputCls}
              value={deliveryForm.agentId}
              onChange={(e) => setDeliveryForm({ ...deliveryForm, agentId: e.target.value })}
            >
              <option value="">— не выбран —</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>{agent.name}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Комментарий">
            <textarea
              className={inputCls}
              rows={2}
              value={deliveryForm.notes}
              onChange={(e) => setDeliveryForm({ ...deliveryForm, notes: e.target.value })}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => setDeliveryModalOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={deliveryMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={batchEditOpen}
        title={`Редактировать партию №${editingBatch?.batchNumber ?? ''}`}
        onClose={() => setBatchEditOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            batchMutation.mutate()
          }}
          className="space-y-4"
        >
          {error && <ErrorBox message={error} />}
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Дата партии">
              <input
                type="date"
                className={inputCls}
                value={batchForm.batchDate}
                onChange={(e) => setBatchForm({ ...batchForm, batchDate: e.target.value })}
              />
            </FormField>
            <FormField label="Статус">
              <select
                className={inputCls}
                value={batchForm.status}
                onChange={(e) => setBatchForm({ ...batchForm, status: e.target.value })}
              >
                {toOptions(BATCH_STATUSES).map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField label="Трек-номер">
            <input
              className={inputCls}
              value={batchForm.trackingNumber}
              onChange={(e) => setBatchForm({ ...batchForm, trackingNumber: e.target.value })}
            />
          </FormField>
          <FormField label="Общий вес партии, кг">
            <input
              type="number"
              min={0}
              step="any"
              className={inputCls}
              value={batchForm.manualWeight}
              placeholder={`Автоматически${editingBatch?.calculatedWeight != null ? `: ${formatWeight(editingBatch.calculatedWeight)}` : ''}`}
              onChange={(e) => setBatchForm({ ...batchForm, manualWeight: e.target.value })}
            />
            <p className="text-xs text-gray-500 mt-1">
              Пусто — расчёт по весу единицы из спецификации. Укажите значение, чтобы переопределить вес вручную.
              {batchForm.manualWeight !== '' && (
                <button
                  type="button"
                  className="ml-2 text-blue-600 hover:underline"
                  onClick={() => setBatchForm({ ...batchForm, manualWeight: '' })}
                >
                  Сбросить
                </button>
              )}
            </p>
          </FormField>
          <FormField label="Заметки">
            <textarea
              className={inputCls}
              rows={2}
              value={batchForm.notes}
              onChange={(e) => setBatchForm({ ...batchForm, notes: e.target.value })}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => setBatchEditOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={batchMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={itemModalOpen}
        title={editingItem ? 'Редактировать элемент партии' : 'Добавить элементы в партию'}
        onClose={closeItemModal}
        wide={!addItemsFullscreen}
      >
        {editingItem ? (
          <form onSubmit={submitItem} className="space-y-4">
            {error && <ErrorBox message={error} />}
            {itemBatch && (
              <p className="text-sm text-gray-500">
                Партия: <span className="font-medium text-gray-800">№{itemBatch.batchNumber}</span> · заказ {itemBatch.purchaseOrder?.orderNumber}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="ID элемента">
                <input className={inputCls} value={itemForm.decimalNumber} onChange={(e) => setItemForm({ ...itemForm, decimalNumber: e.target.value })} />
              </FormField>
              <FormField label="Наименование">
                <input className={inputCls} value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} />
              </FormField>
              <FormField label="Ожидается, шт." required>
                <input type="number" min={1} className={inputCls} value={itemForm.quantityExpected} onChange={(e) => setItemForm({ ...itemForm, quantityExpected: Number(e.target.value) })} />
              </FormField>
              <FormField label="Получено, шт.">
                <input type="number" min={0} className={inputCls} value={itemForm.quantityReceived} onChange={(e) => setItemForm({ ...itemForm, quantityReceived: Number(e.target.value) })} />
              </FormField>
              <FormField label="Статус">
                <select className={inputCls} value={itemForm.status} onChange={(e) => setItemForm({ ...itemForm, status: e.target.value })}>
                  {toOptions(BATCH_ITEM_STATUSES).map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </FormField>
              <FormField label="Дата получения">
                <input type="date" className={inputCls} value={itemForm.receivedDate} onChange={(e) => setItemForm({ ...itemForm, receivedDate: e.target.value })} />
              </FormField>
            </div>
            <FormField label="Заметки">
              <textarea className={inputCls} rows={2} value={itemForm.notes} onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })} />
            </FormField>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={closeItemModal}>Отмена</button>
              <button type="submit" className={btnPrimary} disabled={saveItemMutation.isPending}>Сохранить</button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (totalToAdd <= 0) {
                setError('Укажите количество хотя бы для одной позиции')
                return
              }
              addOrderItemsMutation.mutate()
            }}
            className={
              addItemsFullscreen
                ? 'fixed inset-0 z-[120] bg-white p-4 sm:p-6 flex flex-col gap-4 overflow-hidden'
                : 'space-y-4'
            }
          >
            {addItemsFullscreen && (
              <div className="flex items-center justify-between gap-3 shrink-0">
                <h2 className="text-lg font-semibold text-gray-900">Добавить элементы в партию</h2>
                <button
                  type="button"
                  className={`${btnSecondary} px-3 py-1.5 text-xs`}
                  onClick={() => setAddItemsFullscreen(false)}
                >
                  <Minimize2 className="w-3.5 h-3.5" /> Свернуть таблицу
                </button>
              </div>
            )}
            {error && <ErrorBox message={error} />}
            {itemBatch && (
              <p className="text-sm text-gray-500 shrink-0">
                Партия: <span className="font-medium text-gray-800">№{itemBatch.batchNumber}</span> · заказ {itemBatch.purchaseOrder?.orderNumber}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <p className="text-xs text-gray-500">
                Показано позиций: {filteredOrderItemRows.length} из {orderItemRows.length}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {Object.keys(addItemFilters).length > 0 && (
                  <button
                    type="button"
                    className={`${btnSecondary} px-3 py-1.5 text-xs`}
                    onClick={() => setAddItemFilters({})}
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Сбросить фильтры
                  </button>
                )}
                {!addItemsFullscreen && (
                  <button
                    type="button"
                    className={`${btnSecondary} px-3 py-1.5 text-xs`}
                    onClick={() => setAddItemsFullscreen(true)}
                  >
                    <Maximize2 className="w-3.5 h-3.5" /> Развернуть на весь экран
                  </button>
                )}
              </div>
            </div>
            <div className={`border border-gray-200 rounded-lg overflow-auto ${addItemsFullscreen ? 'flex-1 min-h-0' : 'max-h-[55vh]'}`}>
              <table className="w-full text-xs min-w-[980px]">
                <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                  <tr>
                    {ADD_ITEM_COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        className={`px-2 py-2 whitespace-nowrap ${col.numeric ? 'text-right' : 'text-left'}`}
                      >
                        <div className={`flex items-center gap-1 ${col.numeric ? 'justify-end' : ''}`}>
                          <span>{col.label}</span>
                          <ColumnFilterMenu
                            label={col.label}
                            values={addColumnValues[col.key] || []}
                            filter={addItemFilters[col.key]}
                            numeric={col.numeric}
                            onSort={() => {}}
                            onChange={(filter) =>
                              setAddItemFilters((prev) => {
                                const next = { ...prev }
                                if (filter) next[col.key] = filter
                                else delete next[col.key]
                                return next
                              })
                            }
                          />
                        </div>
                      </th>
                    ))}
                    <th className="px-2 py-2 text-right whitespace-nowrap">Добавить, шт.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredOrderItemRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-gray-500">
                        Нет позиций по заданным фильтрам
                      </td>
                    </tr>
                  ) : (
                    filteredOrderItemRows.map((row) => {
                      const qty = addQuantities[row.item.id] || 0
                      return (
                        <tr key={row.item.id} className={row.available <= 0 ? 'bg-gray-50 text-gray-400' : 'hover:bg-gray-50'}>
                          <td className="px-2 py-2 font-mono">{row.decimalNumber || '—'}</td>
                          <td className="px-2 py-2">{row.name || '—'}</td>
                          <td className="px-2 py-2 text-right">{row.ordered}</td>
                          <td className="px-2 py-2 text-right">{row.otherQty}</td>
                          <td className="px-2 py-2 text-right">{row.currentQty}</td>
                          <td className={`px-2 py-2 text-right font-medium ${row.available > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>
                            {row.available}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              max={row.available}
                              disabled={row.available <= 0}
                              className={`${inputCls} w-24 text-right py-1`}
                              value={row.available <= 0 ? 0 : qty}
                              onChange={(e) => {
                                const raw = Number(e.target.value) || 0
                                const next = Math.min(row.available, Math.max(0, raw))
                                setAddQuantities((prev) => ({ ...prev, [row.item.id]: next }))
                              }}
                            />
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <p className="text-xs text-gray-500">
                Выбрано позиций: {selectedItemCount} · к добавлению: {totalToAdd} шт.
              </p>
              <div className="flex gap-2">
                <button type="button" className={btnSecondary} onClick={closeItemModal}>Отмена</button>
                <button
                  type="submit"
                  className={btnPrimary}
                  disabled={addOrderItemsMutation.isPending || totalToAdd <= 0}
                >
                  Добавить в партию
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={agentBatchModalOpen}
        title="Формирование партии поставки"
        onClose={() => setAgentBatchModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            createAgentBatchMutation.mutate()
          }}
          className="space-y-4"
        >
          {error && <ErrorBox message={error} />}
          <p className="text-xs text-gray-500">
            Выбрано партий поставки: <b>{selectedBatchIds.length}</b>
          </p>
          <FormField label="Агент" required>
            <select
              className={inputCls}
              value={agentBatchForm.agentId}
              onChange={(e) => setAgentBatchForm({ ...agentBatchForm, agentId: e.target.value })}
            >
              <option value="">— выберите —</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>{agent.name}</option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Номер партии">
              <input
                className={inputCls}
                value={agentBatchForm.number}
                onChange={(e) => setAgentBatchForm({ ...agentBatchForm, number: e.target.value })}
                placeholder="Автоматически"
              />
            </FormField>
            <FormField label="Дата отправки" required>
              <input
                type="date"
                className={inputCls}
                value={agentBatchForm.shipDate}
                onChange={(e) => setAgentBatchForm({ ...agentBatchForm, shipDate: e.target.value })}
              />
            </FormField>
          </div>
          <FormField label="Комментарий">
            <textarea
              className={inputCls}
              rows={2}
              value={agentBatchForm.notes}
              onChange={(e) => setAgentBatchForm({ ...agentBatchForm, notes: e.target.value })}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => setAgentBatchModalOpen(false)}>
              Отмена
            </button>
            <button type="submit" className={btnPrimary} disabled={createAgentBatchMutation.isPending}>
              Сформировать
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(splitBatch)}
        title={`Раздробить партию №${splitBatch?.batchNumber ?? ''}`}
        onClose={() => {
          setSplitBatch(null)
          setSplitQuantities({})
        }}
        wide
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            splitMutation.mutate()
          }}
          className="space-y-4"
        >
          {error && <ErrorBox message={error} />}
          <p className="text-xs text-gray-500">
            Укажите, сколько штук каждой позиции перенести в новую партию. Остаток останется в текущей партии №{splitBatch?.batchNumber}.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[620px]">
              <thead className="bg-gray-50 text-gray-500 uppercase">
                <tr>
                  <th className="px-2 py-2 text-left">ID элемента</th>
                  <th className="px-2 py-2 text-left">Наименование</th>
                  <th className="px-2 py-2 text-right">В партии</th>
                  <th className="px-2 py-2 text-right">В новую партию</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(splitBatch?.items || []).map((item) => (
                  <tr key={item.id}>
                    <td className="px-2 py-2 font-mono text-gray-700">
                      {item.decimalNumber || item.item?.decimalNumber || item.purchaseOrderItem?.decimalNumber || '—'}
                    </td>
                    <td className="px-2 py-2 text-gray-800">
                      {item.name || item.item?.name || item.purchaseOrderItem?.name || '—'}
                    </td>
                    <td className="px-2 py-2 text-right">{item.quantityExpected}</td>
                    <td className="px-2 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        max={item.quantityExpected}
                        className={`${inputCls} w-24 text-right`}
                        value={splitQuantities[item.id] ?? 0}
                        onChange={(e) =>
                          setSplitQuantities((prev) => ({
                            ...prev,
                            [item.id]: Math.min(item.quantityExpected, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={btnSecondary}
              onClick={() => {
                setSplitBatch(null)
                setSplitQuantities({})
              }}
            >
              Отмена
            </button>
            <button type="submit" className={btnPrimary} disabled={splitMutation.isPending}>
              Раздробить
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  )
}
