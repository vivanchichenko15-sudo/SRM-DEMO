import { FormEvent, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Truck, CheckCircle2 } from 'lucide-react'
import Layout from '../components/Layout'
import { PageHeader, StatusBadge, Modal, FormField, ErrorBox, LoadingBlock, inputCls, btnPrimary, btnSecondary } from '../components/ui'
import { api, getErrorMessage } from '../services/api'
import { AGENT_BATCH_STATUSES, BATCH_STATUSES, statusOf, toOptions, formatDate, formatWeight } from '../services/labels'
import type { DeliveryBatch } from '../types'

interface AgentBatch {
  id: string
  agentId: string
  number: string
  status: string
  shipDate?: string | null
  etaDate?: string | null
  arrivalDate?: string | null
  trackingNumber?: string | null
  manualWeight?: number | string | null
  calculatedWeight?: number | string | null
  weight?: number | string | null
  weightOverridden?: boolean
  weightComplete?: boolean
  notes?: string | null
  agent?: { id: string; name: string } | null
  orders?: { id: string; purchaseOrderId: string; purchaseOrder?: { id: string; orderNumber: string; procurementStatus: string; supplier?: { name: string } | null } }[]
  deliveryBatches?: DeliveryBatch[]
  items?: {
    id: string
    purchaseOrderItemId: string
    quantity: number
    purchaseOrderItem?: { id: string; decimalNumber?: string | null; name?: string | null; purchaseOrderId?: string } | null
  }[]
}

const emptyForm = { agentId: '', number: '', status: 'forming', shipDate: '', etaDate: '', arrivalDate: '', trackingNumber: '', manualWeight: '', notes: '' }
const toDateInput = (value?: string | null) => (value ? String(value).slice(0, 10) : '')

export default function AgentBatchesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const qc = useQueryClient()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AgentBatch | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [linkDeliveryId, setLinkDeliveryId] = useState('')
  const [selectedDeliveryIds, setSelectedDeliveryIds] = useState<string[]>([])
  const [weightEdit, setWeightEdit] = useState<{
    batchId: string
    label: string
    calculatedWeight?: number | string | null
    manualWeight: string
  } | null>(null)

  const { data: batches = [], isLoading, error: loadError } = useQuery({
    queryKey: ['agent-batches'],
    queryFn: async () => (await api.get<AgentBatch[]>('/api/agent-batches')).data,
  })
  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/api/agents')).data,
  })
  const { data: deliveries = [] } = useQuery({
    queryKey: ['delivery-batches'],
    queryFn: async () => (await api.get<DeliveryBatch[]>('/api/delivery-batches')).data,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['agent-batches'] })
    qc.invalidateQueries({ queryKey: ['delivery-batches'] })
    qc.invalidateQueries({ queryKey: ['purchase-orders'] })
  }

  const parseWeightInput = (value: string): number | null => {
    const raw = value.replace(',', '.').trim()
    if (raw === '') return null
    const parsed = Number(raw)
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error('Вес должен быть неотрицательным числом')
    return parsed
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        agentId: form.agentId,
        number: form.number.trim() || undefined,
        status: form.status,
        shipDate: form.shipDate || undefined,
        etaDate: form.etaDate || undefined,
        arrivalDate: form.arrivalDate || undefined,
        trackingNumber: form.trackingNumber.trim() || undefined,
        manualWeight: parseWeightInput(form.manualWeight),
        notes: form.notes.trim() || undefined,
        ...( !editing && selectedDeliveryIds.length ? { deliveryBatchIds: selectedDeliveryIds } : {} ),
      }
      if (editing) return api.put(`/api/agent-batches/${editing.id}`, payload)
      return api.post('/api/agent-batches', payload)
    },
    onSuccess: () => {
      setModalOpen(false)
      setEditing(null)
      setForm(emptyForm)
      setSelectedDeliveryIds([])
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/agent-batches/${id}`),
    onSuccess: invalidate,
    onError: (err) => setError(getErrorMessage(err)),
  })

  const linkMutation = useMutation({
    mutationFn: async (batch: AgentBatch) => {
      if (!linkDeliveryId) throw new Error('Выберите поставку')
      await api.post(`/api/agent-batches/${batch.id}/deliveries`, { deliveryBatchIds: [linkDeliveryId] })
    },
    onSuccess: () => { setLinkDeliveryId(''); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const removeDeliveryMutation = useMutation({
    mutationFn: async ({ batchId, deliveryBatchId }: { batchId: string; deliveryBatchId: string }) => {
      await api.delete(`/api/agent-batches/${batchId}/deliveries/${deliveryBatchId}`)
    },
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const arriveDeliveryMutation = useMutation({
    mutationFn: async ({ batchId, deliveryBatchId }: { batchId: string; deliveryBatchId: string }) => {
      await api.post(`/api/agent-batches/${batchId}/deliveries/${deliveryBatchId}/arrive`)
    },
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const updateBatchWeightMutation = useMutation({
    mutationFn: async () => {
      if (!weightEdit) throw new Error('Партия не выбрана')
      const manualWeight = parseWeightInput(weightEdit.manualWeight)
      return api.put(`/api/delivery-batches/${weightEdit.batchId}`, { manualWeight })
    },
    onSuccess: () => {
      setWeightEdit(null)
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const openCreate = () => {
    setEditing(null)
    setForm({ ...emptyForm, agentId: agents[0]?.id || '' })
    setSelectedDeliveryIds([])
    setError(null)
    setModalOpen(true)
  }
  const openEdit = (batch: AgentBatch) => {
    setEditing(batch)
    setForm({
      agentId: batch.agentId,
      number: batch.number,
      status: batch.status,
      shipDate: toDateInput(batch.shipDate),
      etaDate: toDateInput(batch.etaDate),
      arrivalDate: toDateInput(batch.arrivalDate),
      trackingNumber: batch.trackingNumber || '',
      manualWeight: batch.manualWeight !== null && batch.manualWeight !== undefined ? String(batch.manualWeight) : '',
      notes: batch.notes || '',
    })
    setError(null)
    setModalOpen(true)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!form.agentId) { setError('Выберите агента'); return }
    saveMutation.mutate()
  }

  const content = (
    <>
      {(error || loadError) && <ErrorBox message={error || getErrorMessage(loadError)} />}
      {isLoading ? <LoadingBlock /> : (
        <div className="space-y-4">
          {batches.length === 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-500">
              Партий агента пока нет. Создайте партию и добавьте в неё поставки.
            </div>
          )}
          {batches.map((batch) => {
            const st = statusOf(AGENT_BATCH_STATUSES, batch.status)
            const deliveryList = batch.deliveryBatches || []
            const arrivedCount = deliveryList.filter((delivery) => delivery.status === 'received').length
            const allArrived = deliveryList.length > 0 && arrivedCount === deliveryList.length
            return (
              <div key={batch.id} className="bg-white rounded-xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Truck className="w-4 h-4 text-blue-600" />
                      <span className="font-mono text-xs bg-gray-100 px-2 py-1 rounded">{batch.number}</span>
                      <StatusBadge label={st.label} className={st.className} />
                    </div>
                    <p className="text-sm text-gray-700 mt-1">Агент: <b>{batch.agent?.name || '—'}</b></p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Отправка: {formatDate(batch.shipDate)} · ETA: {formatDate(batch.etaDate)} · Прибытие: {formatDate(batch.arrivalDate)}
                      {batch.trackingNumber ? ` · трек: ${batch.trackingNumber}` : ''}
                    </p>
                    {deliveryList.length > 0 && (
                      <p className={`text-xs mt-1 font-medium ${allArrived ? 'text-emerald-700' : 'text-gray-600'}`}>
                        Поставок прибыло: {arrivedCount} из {deliveryList.length}
                        {allArrived ? ' · доставлено в офис' : ''}
                      </p>
                    )}
                    <p className="text-xs text-gray-600 mt-1">
                      Общий вес поставки: <b className="text-gray-900">{formatWeight(batch.weight)}</b>
                      {batch.weightOverridden ? ' (вручную)' : ''}
                      {batch.weightComplete === false && batch.weight != null ? ' *' : ''}
                      {batch.weightOverridden && batch.calculatedWeight != null && (
                        <span className="ml-1 text-gray-400">(расчётный: {formatWeight(batch.calculatedWeight)})</span>
                      )}
                    </p>
                    {batch.notes && <p className="text-xs text-gray-600 mt-1">{batch.notes}</p>}
                  </div>
                  <div className="flex gap-1">
                    <button className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Редактировать" onClick={() => openEdit(batch)}><Pencil className="w-4 h-4" /></button>
                    <button
                      className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                      title="Удалить"
                      onClick={() => { if (window.confirm(`Удалить партию ${batch.number}?`)) deleteMutation.mutate(batch.id) }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-600 mb-2">Поставки в партии ({deliveryList.length})</p>
                  {deliveryList.length === 0 ? (
                    <p className="text-xs text-gray-400">Поставки не добавлены</p>
                  ) : (
                    <div className="space-y-2">
                      {deliveryList.map((delivery) => {
                        const deliveryStatus = statusOf(BATCH_STATUSES, delivery.status)
                        const deliveryItems = delivery.items || []
                        const isArrived = delivery.status === 'received'
                        return (
                          <div
                            key={delivery.id}
                            className={`rounded-lg border p-3 ${
                              isArrived ? 'border-emerald-300 bg-emerald-50/40' : 'border-gray-200 bg-gray-50/50'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-xs font-semibold text-gray-800">
                                  {delivery.purchaseOrder?.orderNumber || '—'} · Поставка №{delivery.batchNumber}
                                  {delivery.purchaseOrder?.supplier?.name ? ` · ${delivery.purchaseOrder.supplier.name}` : ''}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  <StatusBadge label={deliveryStatus.label} className={deliveryStatus.className} />
                                  <span className="text-[11px] text-gray-500">
                                    Дата: {formatDate(delivery.batchDate)} · позиций: {deliveryItems.length} · вес: {formatWeight(delivery.weight)}
                                    {delivery.weightOverridden ? ' (вручную)' : ''}
                                    {delivery.weightComplete === false && delivery.weight != null ? ' *' : ''}
                                    {delivery.trackingNumber ? ` · трек: ${delivery.trackingNumber}` : ''}
                                  </span>
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline"
                                    title="Изменить вес партии вручную"
                                    onClick={() =>
                                      setWeightEdit({
                                        batchId: delivery.id,
                                        label: `${delivery.purchaseOrder?.orderNumber || '—'} · поставка №${delivery.batchNumber}`,
                                        calculatedWeight: delivery.calculatedWeight,
                                        manualWeight:
                                          delivery.manualWeight !== null && delivery.manualWeight !== undefined
                                            ? String(delivery.manualWeight)
                                            : '',
                                      })
                                    }
                                  >
                                    <Pencil className="w-3 h-3" /> вес
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {!isArrived && (
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-700 border border-emerald-300 bg-emerald-50 rounded hover:bg-emerald-100 disabled:opacity-50"
                                    title="Отметить поставку прибывшей в офис"
                                    disabled={arriveDeliveryMutation.isPending}
                                    onClick={() => arriveDeliveryMutation.mutate({ batchId: batch.id, deliveryBatchId: delivery.id })}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Пришла
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="p-1 text-gray-400 hover:text-red-600"
                                  title="Убрать поставку из партии"
                                  onClick={() => {
                                    if (window.confirm(`Убрать поставку №${delivery.batchNumber} из партии ${batch.number}?`)) {
                                      removeDeliveryMutation.mutate({ batchId: batch.id, deliveryBatchId: delivery.id })
                                    }
                                  }}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            {deliveryItems.length > 0 && (
                              <div className="mt-2 border-t border-gray-200 pt-2 space-y-1">
                                {deliveryItems.map((item) => (
                                  <p key={item.id} className="text-[11px] text-gray-600">
                                    {item.decimalNumber || item.item?.decimalNumber || item.purchaseOrderItem?.decimalNumber || '—'} — {item.name || item.item?.name || item.purchaseOrderItem?.name || '—'} · ожидается {item.quantityExpected} шт.
                                    {item.quantityReceived ? ` · получено ${item.quantityReceived} шт.` : ''}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2 items-center">
                    <select className={`${inputCls} max-w-md text-xs py-1.5`} value={linkDeliveryId} onChange={(e) => setLinkDeliveryId(e.target.value)}>
                      <option value="">Добавить поставку в партию...</option>
                      {deliveries
                        .filter((delivery) => !delivery.agentBatchId && (!delivery.agentId || delivery.agentId === batch.agentId))
                        .map((delivery) => (
                          <option key={delivery.id} value={delivery.id}>
                            {delivery.purchaseOrder?.orderNumber || '—'} · поставка №{delivery.batchNumber} · {delivery.items?.length || 0} поз.
                            {delivery.purchaseOrder?.supplier?.name ? ` · ${delivery.purchaseOrder.supplier.name}` : ''}
                          </option>
                        ))}
                    </select>
                    <button className={`${btnSecondary} px-3 py-1.5 text-xs`} disabled={!linkDeliveryId || linkMutation.isPending} onClick={() => linkMutation.mutate(batch)}>
                      Добавить
                    </button>
                  </div>
                  {deliveries.filter((delivery) => !delivery.agentBatchId && (!delivery.agentId || delivery.agentId === batch.agentId)).length === 0 && (
                    <p className="text-[11px] text-gray-400 mt-1">
                      Нет доступных поставок этого агента. Создайте поставку в разделе «Поставки» или выберите агента в поставке.
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Редактировать партию агента' : 'Новая партия агента'} onClose={() => setModalOpen(false)} wide>
        <form onSubmit={submit} className="space-y-4">
          <ErrorBox message={error} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Агент" required>
              <select
                className={inputCls}
                value={form.agentId}
                disabled={!!editing}
                onChange={(e) => {
                  const nextAgentId = e.target.value
                  setForm({ ...form, agentId: nextAgentId })
                  setSelectedDeliveryIds((prev) =>
                    prev.filter((id) => {
                      const delivery = deliveries.find((item) => item.id === id)
                      return delivery ? !delivery.agentId || delivery.agentId === nextAgentId : false
                    }),
                  )
                }}
              >
                <option value="">— выберите —</option>
                {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
              </select>
            </FormField>
            <FormField label="Номер партии">
              <input className={inputCls} value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} placeholder="Автоматически" />
            </FormField>
            <FormField label="Статус">
              <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {toOptions(AGENT_BATCH_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Трек-номер">
              <input className={inputCls} value={form.trackingNumber} onChange={(e) => setForm({ ...form, trackingNumber: e.target.value })} />
            </FormField>
            <FormField label="Дата отправки">
              <input type="date" className={inputCls} value={form.shipDate} onChange={(e) => setForm({ ...form, shipDate: e.target.value })} />
            </FormField>
            <FormField label="Ожидаемая дата прибытия">
              <input type="date" className={inputCls} value={form.etaDate} onChange={(e) => setForm({ ...form, etaDate: e.target.value })} />
            </FormField>
            <FormField label="Дата прибытия в офис">
              <input type="date" className={inputCls} value={form.arrivalDate} onChange={(e) => setForm({ ...form, arrivalDate: e.target.value })} />
            </FormField>
            <FormField label="Общий вес партии агента, кг">
              <input
                type="number"
                min={0}
                step="any"
                className={inputCls}
                value={form.manualWeight}
                placeholder={`Автоматически${editing?.calculatedWeight != null ? `: ${formatWeight(editing.calculatedWeight)}` : ''}`}
                onChange={(e) => setForm({ ...form, manualWeight: e.target.value })}
              />
              <p className="text-xs text-gray-500 mt-1">
                Пусто — сумма весов партий поставок. Укажите значение, чтобы переопределить общий вес вручную.
              </p>
            </FormField>
          </div>
          {!editing && (
            <FormField label="Поставки в партию">
              {(() => {
                if (!form.agentId) {
                  return <p className="text-xs text-gray-500">Сначала выберите агента партии.</p>
                }
                const availableDeliveries = deliveries.filter(
                  (delivery) => !delivery.agentBatchId && (!delivery.agentId || delivery.agentId === form.agentId),
                )
                if (availableDeliveries.length === 0) {
                  return (
                    <p className="text-xs text-gray-500">
                      Нет доступных поставок для выбранного агента. Создайте поставки в разделе «Поставки».
                    </p>
                  )
                }
                return (
                  <div className="border border-gray-200 rounded-lg max-h-60 overflow-y-auto divide-y divide-gray-100">
                    {availableDeliveries.map((delivery) => {
                      const checked = selectedDeliveryIds.includes(delivery.id)
                      const deliveryStatus = statusOf(BATCH_STATUSES, delivery.status)
                      return (
                        <label key={delivery.id} className="flex items-start gap-2 px-3 py-2 text-xs cursor-pointer hover:bg-gray-50">
                          <input
                            type="checkbox"
                            className="mt-0.5 accent-blue-600"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedDeliveryIds((prev) =>
                                e.target.checked
                                  ? [...prev, delivery.id]
                                  : prev.filter((id) => id !== delivery.id),
                              )
                            }
                          />
                          <span className="min-w-0 flex-1">
                            <span className="font-medium text-gray-800">
                              {delivery.purchaseOrder?.orderNumber || '—'} · Поставка №{delivery.batchNumber}
                            </span>
                            <span className="ml-2 inline-flex">
                              <StatusBadge label={deliveryStatus.label} className={deliveryStatus.className} />
                            </span>
                            <span className="block text-[11px] text-gray-500 mt-0.5">
                              Позиций: {delivery.items?.length || 0}
                              {delivery.purchaseOrder?.supplier?.name ? ` · ${delivery.purchaseOrder.supplier.name}` : ''}
                              {delivery.agent?.name ? ` · агент: ${delivery.agent.name}` : ''}
                            </span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )
              })()}
            </FormField>
          )}
          <FormField label="Комментарий">
            <textarea className={inputCls} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => setModalOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(weightEdit)}
        title={`Вес партии: ${weightEdit?.label || ''}`}
        onClose={() => setWeightEdit(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            updateBatchWeightMutation.mutate()
          }}
          className="space-y-4"
        >
          {error && <ErrorBox message={error} />}
          <p className="text-xs text-gray-500">
            Расчётный вес по спецификации: <b className="text-gray-800">{formatWeight(weightEdit?.calculatedWeight)}</b>
          </p>
          <FormField label="Вес партии вручную, кг">
            <input
              type="number"
              min={0}
              step="any"
              className={inputCls}
              value={weightEdit?.manualWeight || ''}
              placeholder="Автоматически"
              onChange={(e) =>
                setWeightEdit((prev) => (prev ? { ...prev, manualWeight: e.target.value } : prev))
              }
            />
            <p className="text-xs text-gray-500 mt-1">Оставьте пустым, чтобы вернуть расчётный вес.</p>
          </FormField>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => setWeightEdit(null)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={updateBatchWeightMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>
    </>
  )

  if (embedded) {
    return (
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <p className="text-sm text-gray-500">Консолидированные отправки поставок через агента</p>
          <button className={btnPrimary} onClick={openCreate}>
            <Plus className="w-4 h-4" /> Сформировать партию поставки
          </button>
        </div>
        {content}
      </div>
    )
  }

  return (
    <Layout>
      <PageHeader
        title="Партии агента"
        subtitle="Консолидированные отправки поставок через агента"
        actions={
          <button className={btnPrimary} onClick={openCreate}>
            <Plus className="w-4 h-4" /> Сформировать партию поставки
          </button>
        }
      />
      {content}
    </Layout>
  )
}
