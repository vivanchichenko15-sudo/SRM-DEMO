import { FormEvent, Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Trash2,
  Pencil,
  Search,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Truck,
  Save,
  Clock,
  ArrowLeft,
  ExternalLink,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  RotateCcw,
  History,
  Lock,
  Check,
  X,
  Info,
} from 'lucide-react'
import Layout from '../components/Layout'
import DocumentVersionsModal from '../components/DocumentVersionsModal'
import ColumnFilterMenu, {
  ColumnFilter,
  ColumnSort,
  compareTableValues,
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
import { useAuthStore } from '../store/authStore'
import {
  PROCUREMENT_STATUSES,
  PAYMENT_STATUSES,
  EXTERNAL_CS_STATUSES,
  CONTRACT_STATUSES,
  PRODUCTION_STATUSES,
  LOGISTICS_STATUSES,
  ACCEPTANCE_STATUSES,
  BATCH_STATUSES,
  BATCH_ITEM_STATUSES,
  statusOf,
  formatDate,
  formatDateTime,
  formatMoney,
  formatWeight,
  toOptions,
} from '../services/labels'
import type { Agent, PurchaseOrder, Quotation, Supplier, Wave } from '../types'

type OrderColumnKey =
  | 'orderNumber'
  | 'orderDate'
  | 'project'
  | 'model'
  | 'version'
  | 'customer'
  | 'team'
  | 'notes'
  | 'wave'
  | 'partList'
  | 'procurementId'
  | 'procedureNumber'
  | 'supplier'
  | 'quotation'
  | 'agent'
  | 'procurementStatus'
  | 'externalCsStatus'
  | 'contractStatus'
  | 'productionStatus'
  | 'logisticsStatus'
  | 'acceptanceStatus'
  | 'slaStatus'
  | 'paymentStatus'
  | 'deliveryTerm'
  | 'planDeliveryDate'
  | 'itemsCount'
  | 'batchesCount'
  | 'totalAmount'

interface OrderColumnDef {
  key: OrderColumnKey
  label: string
  numeric?: boolean
}

const ORDER_COLUMNS: OrderColumnDef[] = [
  { key: 'orderNumber', label: 'Номер' },
  { key: 'orderDate', label: 'Дата' },
  { key: 'project', label: 'Проект' },
  { key: 'model', label: 'Модель' },
  { key: 'version', label: 'Версия' },
  { key: 'customer', label: 'Заказчик' },
  { key: 'team', label: 'Команда' },
  { key: 'notes', label: 'Заметки' },
  { key: 'wave', label: 'Волна' },
  { key: 'partList', label: 'Part List' },
  { key: 'procurementId', label: 'ID закупки' },
  { key: 'procedureNumber', label: '№ процедуры' },
  { key: 'supplier', label: 'Производитель' },
  { key: 'quotation', label: 'КП' },
  { key: 'agent', label: 'Агент' },
  { key: 'procurementStatus', label: 'Статус закупки' },
  { key: 'externalCsStatus', label: 'Внешний статус ЦС' },
  { key: 'contractStatus', label: 'Договор' },
  { key: 'productionStatus', label: 'Производство' },
  { key: 'logisticsStatus', label: 'Логистика' },
  { key: 'acceptanceStatus', label: 'Приёмка' },
  { key: 'slaStatus', label: 'Сроки (SLA)' },
  { key: 'paymentStatus', label: 'Оплата' },
  { key: 'deliveryTerm', label: 'Срок доставки' },
  { key: 'planDeliveryDate', label: 'План поставки' },
  { key: 'itemsCount', label: 'Позиций', numeric: true },
  { key: 'batchesCount', label: 'Частей (поставок)', numeric: true },
  { key: 'totalAmount', label: 'Сумма', numeric: true },
]

const orderProject = (o: PurchaseOrder) => o.partList?.project || o.wave?.model?.project
const orderModel = (o: PurchaseOrder) => o.partList?.model || o.wave?.model || null

const orderModelLabel = (o: PurchaseOrder) => {
  const model = orderModel(o)
  return model?.generation?.code || ''
}

const orderVersionLabel = (o: PurchaseOrder) => {
  const model = orderModel(o)
  return model?.code || ''
}

function OrderCurrencyConversion({
  order,
  amount,
  justify = 'end',
}: {
  order: PurchaseOrder
  amount: number | string | null | undefined
  justify?: 'start' | 'end'
}) {
  if (amount === null || amount === undefined) return null
  const currency = (order.currency || order.quotation?.currency || 'RUB').trim().toUpperCase()
  if (currency === 'RUB') return null
  const rate = Number(order.currencyRate ?? order.quotation?.currencyRate)
  if (!Number.isFinite(rate) || rate <= 0) {
    return (
      <p className={`mt-0.5 text-[11px] text-gray-400 ${justify === 'start' ? 'text-left' : 'text-right'}`}>
        курс не указан
      </p>
    )
  }
  const rub = Number(amount) * rate
  const rateLabel = rate.toLocaleString('ru-RU', { maximumFractionDigits: 4 })
  const tooltip = `1 ${currency} = ${rateLabel} ₽ на момент формирования заказа`
  return (
    <p
      className={`mt-0.5 flex items-center ${
        justify === 'start' ? 'justify-start' : 'justify-end'
      } gap-1 whitespace-nowrap text-[11px] font-normal text-gray-500`}
    >
      ≈ {formatMoney(rub, 'RUB')}
      <span
        title={tooltip}
        aria-label={tooltip}
        className="inline-flex cursor-help items-center text-gray-400 hover:text-gray-600"
      >
        <Info className="h-3.5 w-3.5" />
      </span>
    </p>
  )
}

function orderCellText(o: PurchaseOrder, key: OrderColumnKey): string {
  switch (key) {
    case 'orderNumber':
      return o.orderNumber || ''
    case 'orderDate':
      return o.orderDate ? formatDate(o.orderDate) : ''
    case 'project': {
      const project = orderProject(o)
      return project ? `${project.code} — ${project.name}` : ''
    }
    case 'model':
      return orderModelLabel(o)
    case 'version':
      return orderVersionLabel(o)
    case 'customer':
      return o.customer || orderProject(o)?.customer || ''
    case 'team':
      return o.team || orderProject(o)?.team || ''
    case 'notes':
      return o.notes || ''
    case 'wave':
      return o.wave ? `№${o.wave.waveNumber}${o.wave.model ? ` · ${modelCode(o.wave.model)}` : ''}` : ''
    case 'partList':
      return o.partList?.number || ''
    case 'procurementId':
      return o.procurementId || ''
    case 'procedureNumber':
      return o.procedureNumber || ''
    case 'supplier':
      return o.supplier?.name || o.quotation?.supplier?.name || ''
    case 'quotation':
      return o.quotation?.quotationNumber || ''
    case 'agent':
      return o.agent?.name || ''
    case 'procurementStatus':
      return statusOf(PROCUREMENT_STATUSES, o.procurementStatus).label
    case 'externalCsStatus':
      return statusOf(EXTERNAL_CS_STATUSES, o.externalCsStatus).label
    case 'contractStatus':
      return statusOf(CONTRACT_STATUSES, o.contractStatus).label
    case 'productionStatus':
      return statusOf(PRODUCTION_STATUSES, o.productionStatus).label
    case 'logisticsStatus':
      return statusOf(LOGISTICS_STATUSES, o.logisticsStatus).label
    case 'acceptanceStatus':
      return statusOf(ACCEPTANCE_STATUSES, o.acceptanceStatus).label
    case 'slaStatus': {
      const active = (o.sla || []).filter((row) => row.status !== 'not_applicable')
      if (active.some((row) => row.status === 'overdue')) return 'Просрочено'
      if (active.some((row) => row.status === 'approaching')) return 'Срок близко'
      if (active.some((row) => row.status === 'pending')) return 'Ожидается'
      return active.length ? 'В срок' : '—'
    }
    case 'paymentStatus':
      return statusOf(PAYMENT_STATUSES, o.paymentStatus).label
    case 'deliveryTerm':
      return o.deliveryTerm || ''
    case 'planDeliveryDate':
      return o.planDeliveryDate ? formatDate(o.planDeliveryDate) : ''
    case 'itemsCount':
      return String(o.items?.length ?? 0)
    case 'batchesCount':
      return String(o.batches?.length ?? 0)
    case 'totalAmount':
      return o.totalAmount !== null && o.totalAmount !== undefined ? String(o.totalAmount) : ''
    default:
      return ''
  }
}

const today = () => new Date().toISOString().slice(0, 10)

const emptyForm = {
  orderNumber: '',
  orderDate: today(),
  waveId: '',
  quotationId: '',
  supplierId: '',
  procurementStatus: 'initiative',
  paymentStatus: 'not_paid',
  planDeliveryDate: '',
  factDeliveryDate: '',
  trackingNumber: '',
  procurementId: '',
  procedureNumber: '',
  agentId: '',
  deliveryTerm: '',
  customer: '',
  team: '',
  notes: '',
  externalCsStatus: 'not_started',
  contractStatus: 'not_started',
  productionStatus: 'not_started',
  logisticsStatus: 'awaiting_shipment',
  acceptanceStatus: 'not_arrived',
  pauseReason: '',
  initiationDate: '',
  plannedContractDate: '',
  resultsDate: '',
  protocolDate: '',
  eisProtocolDate: '',
  eisContractDate: '',
  contractDate: '',
  productionStartDate: '',
  productionEndDate: '',
  paymentDueDate: '',
  paymentDate: '',
  acceptanceDate: '',
}

const ORDER_ITEM_STATUS: Record<string, string> = {
  ordered: 'Заказано',
  partial: 'Частично',
  received: 'Получено',
  missing: 'Недостача',
}

export default function PurchaseOrdersPage() {
  const qc = useQueryClient()
  const { user } = useAuthStore()
  const [searchParams, setSearchParams] = useSearchParams()
  const waveIdFilter = searchParams.get('waveId') || ''
  const orderIdParam = searchParams.get('orderId') || ''
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<PurchaseOrder | null>(null)
  const [versionsOrder, setVersionsOrder] = useState<PurchaseOrder | null>(null)
  const [form, setForm] = useState(emptyForm)
  const editingLocked = Boolean((editing as (PurchaseOrder & { locked?: boolean }) | null)?.locked)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(orderIdParam || null)
  const [statusDrafts, setStatusDrafts] = useState<Record<string, { status: string; comment: string }>>({})
  const [columns, setColumns] = useState<Array<OrderColumnDef & { visible: boolean }>>(
    ORDER_COLUMNS.map((col) => ({ ...col, visible: true })),
  )
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilter>>({})
  const [orderSort, setOrderSort] = useState<ColumnSort | null>(null)
  const [tableFullscreen, setTableFullscreen] = useState(false)
  const [amountEditOpen, setAmountEditOpen] = useState(false)
  const [amountValue, setAmountValue] = useState('')

  const { data: orders = [], isLoading, error: loadError } = useQuery({
    queryKey: ['purchase-orders', waveIdFilter],
    queryFn: async () => (
      await api.get<PurchaseOrder[]>('/api/purchase-orders', {
        params: waveIdFilter ? { waveId: waveIdFilter } : undefined,
      })
    ).data,
  })
  const { data: waves = [] } = useQuery({
    queryKey: ['waves'],
    queryFn: async () => (await api.get<Wave[]>('/api/waves')).data,
  })
  const { data: quotations = [] } = useQuery({
    queryKey: ['quotations'],
    queryFn: async () => (await api.get<Quotation[]>('/api/quotations')).data,
  })
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => (await api.get<Supplier[]>('/api/suppliers')).data,
  })
  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => (await api.get<Agent[]>('/api/agents')).data,
  })
  const { data: savedColumns } = useQuery({
    queryKey: ['purchase-order-table-columns'],
    queryFn: async () => (
      await api.get<{ role: string; columns: { key: string; visible: boolean }[] | null }>('/api/purchase-orders/table-columns')
    ).data,
    staleTime: 30_000,
  })

  useEffect(() => {
    const saved = savedColumns?.columns
    if (!Array.isArray(saved)) return
    setColumns(
      ORDER_COLUMNS.map((def) => {
        const item = saved.find((c) => c.key === def.key)
        return { ...def, visible: item ? item.visible !== false : true }
      }),
    )
  }, [savedColumns])

  const saveColumnsMutation = useMutation({
    mutationFn: async (next: Array<OrderColumnDef & { visible: boolean }>) => {
      const columnsPayload = next.map(({ key, visible }) => ({ key, visible }))
      return (
        await api.put<{ role: string; columns: { key: string; visible: boolean }[] }>(
          '/api/purchase-orders/table-columns',
          { columns: columnsPayload },
        )
      ).data
    },
    onSuccess: (data) => {
      qc.setQueryData(['purchase-order-table-columns'], data)
      setError(null)
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const updateColumns = (next: Array<OrderColumnDef & { visible: boolean }>) => {
    setColumns(next)
    saveColumnsMutation.mutate(next)
  }

  const toggleColumn = (key: OrderColumnKey) => {
    const next = columns.map((col) => (col.key === key ? { ...col, visible: !col.visible } : col))
    if (!next.some((col) => col.visible)) return
    updateColumns(next)
  }

  const resetColumns = () => {
    updateColumns(ORDER_COLUMNS.map((col) => ({ ...col, visible: true })))
  }

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['purchase-orders'] })
    qc.invalidateQueries({ queryKey: ['part-lists'] })
    qc.invalidateQueries({ queryKey: ['part-list'] })
    qc.invalidateQueries({ queryKey: ['part-list-workflow'] })
    qc.invalidateQueries({ queryKey: ['contracts'] })
    qc.invalidateQueries({ queryKey: ['delivery-batches'] })
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const progress = {
        procurementStatus: form.procurementStatus,
        paymentStatus: form.paymentStatus,
        externalCsStatus: form.externalCsStatus,
        contractStatus: form.contractStatus,
        productionStatus: form.productionStatus,
        logisticsStatus: form.logisticsStatus,
        acceptanceStatus: form.acceptanceStatus,
        pauseReason: form.pauseReason.trim() || undefined,
        initiationDate: form.initiationDate || undefined,
        plannedContractDate: form.plannedContractDate || undefined,
        resultsDate: form.resultsDate || undefined,
        protocolDate: form.protocolDate || undefined,
        eisProtocolDate: form.eisProtocolDate || undefined,
        eisContractDate: form.eisContractDate || undefined,
        contractDate: form.contractDate || undefined,
        productionStartDate: form.productionStartDate || undefined,
        productionEndDate: form.productionEndDate || undefined,
        paymentDueDate: form.paymentDueDate || undefined,
        paymentDate: form.paymentDate || undefined,
        acceptanceDate: form.acceptanceDate || undefined,
        planDeliveryDate: form.planDeliveryDate || undefined,
        factDeliveryDate: form.factDeliveryDate || undefined,
        trackingNumber: form.trackingNumber.trim() || undefined,
      }
      if (editing && editingLocked) {
        return api.put(`/api/purchase-orders/${editing.id}`, {
          ...progress,
          procurementId: form.procurementId.trim() || null,
          procedureNumber: form.procedureNumber.trim() || null,
        })
      }
      const payload = {
        ...progress,
        orderNumber: form.orderNumber.trim(),
        orderDate: form.orderDate,
        waveId: form.waveId || undefined,
        quotationId: form.quotationId || undefined,
        supplierId: form.supplierId || undefined,
        procurementId: form.procurementId.trim() || null,
        procedureNumber: form.procedureNumber.trim() || null,
        agentId: form.agentId || null,
        deliveryTerm: form.deliveryTerm.trim() || null,
        customer: form.customer.trim() || null,
        team: form.team.trim() || null,
        notes: form.notes.trim() || undefined,
      }
      if (editing) return api.put(`/api/purchase-orders/${editing.id}`, payload)
      return api.post('/api/purchase-orders', payload)
    },
    onSuccess: () => { setModalOpen(false); setEditing(null); setForm(emptyForm); setAmountEditOpen(false); setError(null); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/purchase-orders/${id}`),
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const quotationTotalMutation = useMutation({
    mutationFn: async ({ order, mode }: { order: PurchaseOrder; mode: 'accept' | 'dismiss' }) => {
      const quotationTotal = order.quotation?.totalAmount
      if (mode === 'accept') {
        if (quotationTotal === null || quotationTotal === undefined) {
          throw new Error('В КП не указана общая сумма')
        }
        return api.put(`/api/purchase-orders/${order.id}`, {
          totalAmount: Number(quotationTotal),
          quotationTotalDismissed: false,
        })
      }
      return api.put(`/api/purchase-orders/${order.id}`, { quotationTotalDismissed: true })
    },
    onSuccess: () => {
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const amountMutation = useMutation({
    mutationFn: async () => {
      if (!editing) throw new Error('Заказ не выбран')
      const raw = amountValue.replace(',', '.').trim()
      if (raw === '') throw new Error('Укажите сумму заказа')
      const value = Number(raw)
      if (!Number.isFinite(value) || value < 0) {
        throw new Error('Сумма должна быть неотрицательным числом')
      }
      return (await api.put<PurchaseOrder>(`/api/purchase-orders/${editing.id}`, { totalAmount: value })).data
    },
    onSuccess: (updated) => {
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              totalAmount: updated.totalAmount,
              quotationTotalDismissed: updated.quotationTotalDismissed ?? false,
            }
          : prev,
      )
      setAmountEditOpen(false)
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const quickStatusMutation = useMutation({
    mutationFn: async (orderId: string) => {
      const draft = statusDrafts[orderId]
      if (!draft) return
      await api.put(`/api/purchase-orders/${orderId}`, {
        procurementStatus: draft.status,
        statusComment: draft.comment.trim() || undefined,
      })
    },
    onSuccess: (_, orderId) => {
      setStatusDrafts((prev) => ({ ...prev, [orderId]: { status: prev[orderId]?.status || '', comment: '' } }))
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const openCreate = () => {
    setEditing(null)
    setForm({ ...emptyForm, orderNumber: `PO-${new Date().getFullYear()}-${String(orders.length + 1).padStart(3, '0')}` })
    setAmountEditOpen(false)
    setAmountValue('')
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (o: PurchaseOrder) => {
    setEditing(o)
    setAmountEditOpen(false)
    setAmountValue(o.totalAmount !== null && o.totalAmount !== undefined ? String(o.totalAmount) : '')
    setError(null)
    setForm({
      orderNumber: o.orderNumber,
      orderDate: o.orderDate.slice(0, 10),
      waveId: o.waveId || '',
      quotationId: o.quotationId || '',
      supplierId: o.supplierId || o.supplier?.id || o.quotation?.supplier?.id || '',
      procurementStatus: o.procurementStatus,
      paymentStatus: o.paymentStatus,
      planDeliveryDate: o.planDeliveryDate ? o.planDeliveryDate.slice(0, 10) : '',
      factDeliveryDate: o.factDeliveryDate ? o.factDeliveryDate.slice(0, 10) : '',
      trackingNumber: o.trackingNumber || '',
      procurementId: o.procurementId || '',
      procedureNumber: o.procedureNumber || '',
      agentId: o.agentId || o.agent?.id || '',
      deliveryTerm: o.deliveryTerm || '',
      customer: o.customer || '',
      team: o.team || '',
      notes: o.notes || '',
      externalCsStatus: o.externalCsStatus || 'not_started',
      contractStatus: o.contract?.status || o.contractStatus || 'not_started',
      productionStatus: o.productionStatus || 'not_started',
      logisticsStatus: o.logisticsStatus || 'awaiting_shipment',
      acceptanceStatus: o.acceptanceStatus || 'not_arrived',
      pauseReason: o.pauseReason || '',
      initiationDate: o.initiationDate ? String(o.initiationDate).slice(0, 10) : '',
      plannedContractDate: o.plannedContractDate ? String(o.plannedContractDate).slice(0, 10) : '',
      resultsDate: o.resultsDate ? String(o.resultsDate).slice(0, 10) : '',
      protocolDate: o.protocolDate ? String(o.protocolDate).slice(0, 10) : '',
      eisProtocolDate: o.eisProtocolDate ? String(o.eisProtocolDate).slice(0, 10) : '',
      eisContractDate: o.eisContractDate ? String(o.eisContractDate).slice(0, 10) : '',
      contractDate: o.contractDate ? String(o.contractDate).slice(0, 10) : '',
      productionStartDate: o.productionStartDate ? String(o.productionStartDate).slice(0, 10) : '',
      productionEndDate: o.productionEndDate ? String(o.productionEndDate).slice(0, 10) : '',
      paymentDueDate: o.paymentDueDate ? String(o.paymentDueDate).slice(0, 10) : '',
      paymentDate: o.paymentDate ? String(o.paymentDate).slice(0, 10) : '',
      acceptanceDate: o.acceptanceDate ? String(o.acceptanceDate).slice(0, 10) : '',
    })
    setModalOpen(true)
  }

  const handleQuotationChange = (quotationId: string) => {
    const quotation = quotations.find((q) => q.id === quotationId)
    setForm((prev) => ({
      ...prev,
      quotationId,
      supplierId: quotation?.supplierId || prev.supplierId,
      waveId: quotation?.waveId || prev.waveId,
    }))
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!form.orderNumber.trim() || !form.orderDate) { setError('Укажите номер и дату заказа'); return }
    saveMutation.mutate()
  }

  useEffect(() => {
    if (expandedId) {
      const order = orders.find((o) => o.id === expandedId)
      if (order) {
        setStatusDrafts((prev) => (prev[order.id] ? prev : { ...prev, [order.id]: { status: order.procurementStatus, comment: '' } }))
      }
    }
  }, [expandedId, orders])

  useEffect(() => {
    if (!orderIdParam) return
    setExpandedId(orderIdParam)
  }, [orderIdParam])

  useEffect(() => {
    if (!orderIdParam || isLoading) return
    if (!orders.some((o) => o.id === orderIdParam)) return
    const timer = setTimeout(() => {
      document.getElementById(`order-row-${orderIdParam}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 200)
    return () => clearTimeout(timer)
  }, [orderIdParam, isLoading, orders])

  const filteredWave = waveIdFilter ? waves.find((w) => w.id === waveIdFilter) : undefined
  const todayDate = new Date()
  todayDate.setHours(0, 0, 0, 0)

  const isOverdue = (o: PurchaseOrder) =>
    !!o.planDeliveryDate &&
    new Date(o.planDeliveryDate) < todayDate &&
    !['arrived', 'in_stock', 'cancelled'].includes(o.procurementStatus)

  const visibleColumns = useMemo(() => columns.filter((col) => col.visible), [columns])

  const columnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of ORDER_COLUMNS) {
      map[col.key] = Array.from(new Set(orders.map((o) => orderCellText(o, col.key))))
    }
    return map
  }, [orders])

  const activeColumnFilterCount = Object.keys(columnFilters).length

  const filtered = useMemo(() => {
    const rows = orders.filter((o) => {
      const text = [
        o.orderNumber,
        o.partList?.number || '',
        o.partList?.project?.code || '',
        o.partList?.project?.name || '',
        o.customer || '',
        o.team || '',
        o.partList?.project?.customer || '',
        o.partList?.project?.team || '',
        o.wave?.model?.project?.code || '',
        o.wave?.model?.project?.name || '',
        o.wave?.model?.project?.customer || '',
        o.wave?.model?.project?.team || '',
        orderModelLabel(o),
        orderVersionLabel(o),
        o.notes || '',
        modelCode(o.wave?.model),
        o.wave?.model?.name || '',
        o.supplier?.name || '',
        o.quotation?.supplier?.name || '',
        o.trackingNumber || '',
        o.procurementId || '',
        o.procedureNumber || '',
        o.agent?.name || '',
        o.deliveryTerm || '',
      ].join(' ').toLowerCase()
      const okSearch = text.includes(search.toLowerCase())
      const okStatus = !statusFilter || o.procurementStatus === statusFilter
      const okWave = !waveIdFilter || o.waveId === waveIdFilter
      const okColumns = Object.entries(columnFilters).every(([key, filter]) =>
        matchesColumnFilter(orderCellText(o, key as OrderColumnKey), filter),
      )
      return okSearch && okStatus && okWave && okColumns
    })
    if (!orderSort) return rows
    const sortKey = orderSort.key as OrderColumnKey
    return [...rows].sort((a, b) => {
      const cmp = compareTableValues(orderCellText(a, sortKey), orderCellText(b, sortKey))
      return orderSort.direction === 'asc' ? cmp : -cmp
    })
  }, [orders, search, statusFilter, waveIdFilter, columnFilters, orderSort])

  const hasActiveFilters = Boolean(search || statusFilter || activeColumnFilterCount || orderSort)
  const clearAllFilters = () => {
    setSearch('')
    setStatusFilter('')
    setColumnFilters({})
    setOrderSort(null)
  }

  const columnAlign = (key: OrderColumnKey) =>
    key === 'totalAmount' ? 'text-right' : key === 'itemsCount' || key === 'batchesCount' ? 'text-center' : 'text-left'

  const renderCellContent = (o: PurchaseOrder, key: OrderColumnKey) => {
    const st = statusOf(PROCUREMENT_STATUSES, o.procurementStatus)
    const pay = statusOf(PAYMENT_STATUSES, o.paymentStatus)
    const overdue = isOverdue(o)
    switch (key) {
      case 'orderNumber':
        return <span className="font-medium text-gray-900">{o.orderNumber}</span>
      case 'orderDate':
        return <span className="text-gray-600 whitespace-nowrap">{formatDate(o.orderDate)}</span>
      case 'project': {
        const project = orderProject(o)
        return <span className="text-gray-800">{project ? `${project.code} — ${project.name}` : '—'}</span>
      }
      case 'model':
        return <span className="text-gray-700">{orderModelLabel(o) || '—'}</span>
      case 'version':
        return <span className="text-gray-700">{orderVersionLabel(o) || '—'}</span>
      case 'customer':
        return <span className="text-gray-700">{o.customer || orderProject(o)?.customer || '—'}</span>
      case 'team':
        return <span className="text-gray-700">{o.team || orderProject(o)?.team || '—'}</span>
      case 'notes':
        return (
          <span className="text-gray-600 block max-w-[220px] truncate" title={o.notes || ''}>
            {o.notes || '—'}
          </span>
        )
      case 'wave':
        return (
          <span className="text-gray-600 whitespace-nowrap">
            {o.wave ? `№${o.wave.waveNumber}${o.wave.model ? ` · ${modelCode(o.wave.model)}` : ''}` : '—'}
          </span>
        )
      case 'partList':
        return <span className="text-gray-700 whitespace-nowrap">{o.partList?.number || '—'}</span>
      case 'procurementId':
        return <span className="font-mono text-gray-800 whitespace-nowrap">{o.procurementId || '—'}</span>
      case 'procedureNumber':
        return <span className="text-gray-600 whitespace-nowrap">{o.procedureNumber || '—'}</span>
      case 'supplier':
        return <span className="text-gray-700">{o.supplier?.name || o.quotation?.supplier?.name || '—'}</span>
      case 'quotation':
        return o.quotation ? (
          <Link to={`/quotations/${o.quotation.id}`} className="text-blue-700 hover:underline whitespace-nowrap">
            {o.quotation.quotationNumber}
          </Link>
        ) : (
          <span className="text-gray-400">—</span>
        )
      case 'agent':
        return <span className="text-gray-700">{o.agent?.name || '—'}</span>
      case 'procurementStatus':
        return <StatusBadge label={st.label} className={st.className} />
      case 'externalCsStatus': {
        const cfg = statusOf(EXTERNAL_CS_STATUSES, o.externalCsStatus)
        return <StatusBadge label={cfg.label} className={cfg.className} />
      }
      case 'contractStatus': {
        const cfg = statusOf(CONTRACT_STATUSES, o.contractStatus)
        return <StatusBadge label={cfg.label} className={cfg.className} />
      }
      case 'productionStatus': {
        const cfg = statusOf(PRODUCTION_STATUSES, o.productionStatus)
        return <StatusBadge label={cfg.label} className={cfg.className} />
      }
      case 'logisticsStatus': {
        const cfg = statusOf(LOGISTICS_STATUSES, o.logisticsStatus)
        return <StatusBadge label={cfg.label} className={cfg.className} />
      }
      case 'acceptanceStatus': {
        const cfg = statusOf(ACCEPTANCE_STATUSES, o.acceptanceStatus)
        return <StatusBadge label={cfg.label} className={cfg.className} />
      }
      case 'slaStatus': {
        const active = (o.sla || []).filter((row) => row.status !== 'not_applicable')
        const overdue = active.some((row) => row.status === 'overdue')
        const approaching = active.some((row) => row.status === 'approaching')
        const label = overdue ? 'Просрочено' : approaching ? 'Срок близко' : active.some((row) => row.status === 'pending') ? 'Ожидается' : active.length ? 'В срок' : '—'
        return <StatusBadge label={label} className={overdue ? 'bg-red-100 text-red-700' : approaching ? 'bg-amber-100 text-amber-700' : active.length ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'} />
      }
      case 'paymentStatus':
        return <StatusBadge label={pay.label} className={pay.className} />
      case 'deliveryTerm':
        return <span className="text-gray-600">{o.deliveryTerm || '—'}</span>
      case 'planDeliveryDate':
        return (
          <span className={overdue ? 'text-red-600 font-medium inline-flex items-center gap-1 whitespace-nowrap' : 'text-gray-600 whitespace-nowrap'}>
            {overdue && <AlertTriangle className="w-3.5 h-3.5" />}
            {formatDate(o.planDeliveryDate)}
          </span>
        )
      case 'itemsCount':
        return <span className="text-gray-600">{o.items?.length ?? 0}</span>
      case 'batchesCount':
        return (
          <span className="inline-flex items-center gap-1 text-gray-600">
            <Truck className="w-3.5 h-3.5 text-gray-400" /> {o.batches?.length ?? 0}
          </span>
        )
      case 'totalAmount': {
        if (o.totalAmount !== null && o.totalAmount !== undefined) {
          return (
            <div className="text-right whitespace-nowrap">
              <span className="text-gray-800">{formatMoney(o.totalAmount, o.currency || 'RUB')}</span>
              <OrderCurrencyConversion order={o} amount={o.totalAmount} />
            </div>
          )
        }
        const suggested = o.quotation?.totalAmount
        if (suggested !== null && suggested !== undefined && !o.quotationTotalDismissed) {
          return (
            <div className="flex flex-col items-end whitespace-nowrap">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="text-gray-400 opacity-40 italic"
                  title="Сумма, указанная во всём КП: цены по позициям не заполнены"
                >
                  {formatMoney(suggested, o.currency || o.quotation?.currency || 'RUB')}
                </span>
                <button
                  type="button"
                  className="p-1 text-emerald-600 hover:bg-emerald-50 rounded disabled:opacity-40"
                  title={o.locked ? 'Заказ заблокирован' : 'Принять сумму КП'}
                  disabled={quotationTotalMutation.isPending || Boolean(o.locked)}
                  onClick={(e) => {
                    e.stopPropagation()
                    quotationTotalMutation.mutate({ order: o, mode: 'accept' })
                  }}
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="p-1 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded disabled:opacity-40"
                  title="Отменить предложенное значение"
                  disabled={quotationTotalMutation.isPending}
                  onClick={(e) => {
                    e.stopPropagation()
                    quotationTotalMutation.mutate({ order: o, mode: 'dismiss' })
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
              <OrderCurrencyConversion order={o} amount={suggested} />
            </div>
          )
        }
        return <span className="text-gray-400 whitespace-nowrap">—</span>
      }
      default:
        return null
    }
  }

  return (
    <Layout>
      <PageHeader
        title="Заказы на закупку"
        subtitle="Заказы по производителям, статусы согласования КП, части заказа и состав поставок до элемента"
        actions={<button className={btnPrimary} onClick={openCreate}><Plus className="w-4 h-4" /> Создать заказ</button>}
      />

      {(loadError || error) && <ErrorBox message={error || getErrorMessage(loadError)} />}

      {waveIdFilter && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">
              Показаны заказы волны{' '}
              {filteredWave
                ? `№${filteredWave.waveNumber}${filteredWave.model ? ` · ${modelCode(filteredWave.model)} — ${filteredWave.model.name}` : ''}`
                : ''}
            </p>
            <p className="text-xs text-blue-700/80 mt-0.5">
              {filteredWave?.model?.project ? `Проект: ${filteredWave.model.project.code} — ${filteredWave.model.project.name} · ` : ''}
              Найдено заказов: {orders.length}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/waves" className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" /> К волнам
            </Link>
            <button
              type="button"
              onClick={() => { setSearchParams({}); setExpandedId(null) }}
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white text-blue-700 hover:bg-blue-50"
            >
              Показать все заказы <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className={tableFullscreen ? 'fixed inset-0 z-[100] bg-gray-50 p-4 sm:p-6 flex flex-col overflow-hidden' : ''}>
        {tableFullscreen && (
          <div className="flex items-center justify-between gap-3 mb-3 shrink-0">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Заказы на закупку</h2>
              <p className="text-xs text-gray-500">Показано {filtered.length} из {orders.length}</p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-4 flex flex-col xl:flex-row xl:items-center gap-3 shrink-0">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input className={`${inputCls} pl-9`} placeholder="Поиск: номер, проект, волна, Part List, производитель..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className={`${inputCls} xl:w-56`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Все статусы</option>
            {toOptions(PROCUREMENT_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>

          <div className="relative">
            <button
              type="button"
              className={btnSecondary}
              onClick={() => setColumnsOpen((v) => !v)}
              title="Выбрать видимые столбцы"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Столбцы
              <span className="text-xs font-normal text-gray-400">({visibleColumns.length}/{columns.length})</span>
            </button>
            {columnsOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setColumnsOpen(false)} />
                <div className="absolute left-0 xl:left-auto xl:right-0 mt-2 z-40 w-72 max-w-[85vw] bg-white rounded-lg shadow-xl border border-gray-200 p-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-sm font-semibold text-gray-900">Видимые столбцы</p>
                    <button
                      type="button"
                      onClick={resetColumns}
                      className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                    >
                      <RotateCcw className="w-3 h-3" /> Показать все
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto space-y-0.5">
                    {ORDER_COLUMNS.map((def) => {
                      const col = columns.find((c) => c.key === def.key)
                      if (!col) return null
                      return (
                        <label key={def.key} className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-gray-50 cursor-pointer text-sm text-gray-700">
                          <input
                            type="checkbox"
                            checked={col.visible}
                            onChange={() => toggleColumn(col.key)}
                            className="rounded border-gray-300 accent-blue-600"
                          />
                          <span>{def.label}</span>
                        </label>
                      )
                    })}
                  </div>
                  <p className="mt-2 pt-2 border-t border-gray-100 text-[11px] leading-snug text-gray-400">
                    Видимость столбцов сохраняется для вашей роли и не меняет вид таблицы у других пользователей.
                  </p>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            className={btnSecondary}
            onClick={() => setTableFullscreen((v) => !v)}
            title={tableFullscreen ? 'Свернуть таблицу' : 'Развернуть таблицу на всё окно'}
          >
            {tableFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            {tableFullscreen ? 'Свернуть таблицу' : 'Развернуть таблицу'}
          </button>

          <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
            {hasActiveFilters && (
              <button type="button" className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline" onClick={clearAllFilters}>
                <RotateCcw className="w-3.5 h-3.5" /> Сбросить фильтры
                {activeColumnFilterCount > 0 ? ` (${activeColumnFilterCount})` : ''}
              </button>
            )}
            <span className="text-xs text-gray-500 whitespace-nowrap">Показано {filtered.length} из {orders.length}</span>
          </div>
        </div>

        <div className={`bg-white rounded-xl shadow-sm border border-gray-200 ${tableFullscreen ? 'flex-1 min-h-0 overflow-auto' : 'overflow-x-auto'}`}>
          {isLoading ? (
            <LoadingBlock />
          ) : filtered.length === 0 ? (
            <EmptyState
              title={orders.length === 0 ? (waveIdFilter ? 'У волны пока нет заказов' : 'Заказов пока нет') : 'Нет заказов по заданным фильтрам'}
              description={orders.length === 0
                ? (waveIdFilter
                  ? 'Снимите фильтр волны или сформируйте заказ из Part List в разделе «Закупки (Part List)»'
                  : 'Создайте заказ вручную или сформируйте его из Part List во вкладке «КП и сравнение»')
                : 'Измените условия фильтрации или сбросьте фильтры.'}
            />
          ) : (
            <table className="w-full text-sm" style={{ minWidth: `${Math.max(1000, visibleColumns.length * 145 + 200)}px` }}>
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="w-8 px-3 py-3"></th>
                  {visibleColumns.map((col) => {
                    const align = columnAlign(col.key)
                    return (
                      <th key={col.key} className={`px-3 py-3 whitespace-nowrap ${align}`}>
                        <div className={`flex items-center gap-1 ${align === 'text-right' ? 'justify-end' : align === 'text-center' ? 'justify-center' : ''}`}>
                          <span>{col.label}</span>
                          <ColumnFilterMenu
                            label={col.label}
                            values={columnValues[col.key] || []}
                            filter={columnFilters[col.key]}
                            numeric={col.numeric}
                            sortDirection={orderSort?.key === col.key ? orderSort.direction : null}
                            onSort={(direction) => setOrderSort({ key: col.key, direction })}
                            onChange={(filter) =>
                              setColumnFilters((prev) => {
                                const next = { ...prev }
                                if (filter) next[col.key] = filter
                                else delete next[col.key]
                                return next
                              })
                            }
                          />
                        </div>
                      </th>
                    )
                  })}
                  <th className="px-5 py-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((o) => {
                  const open = expandedId === o.id
                  const draft = statusDrafts[o.id] || { status: o.procurementStatus, comment: '' }
                  return (
                    <Fragment key={o.id}>
                      <tr id={`order-row-${o.id}`} className={open ? 'bg-blue-50/30' : 'hover:bg-gray-50'}>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => setExpandedId(open ? null : o.id)}
                            className="p-1 text-gray-400 hover:text-gray-700 rounded"
                            title={open ? 'Свернуть' : 'Раскрыть позиции и поставки'}
                          >
                            {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </button>
                        </td>
                        {visibleColumns.map((col) => (
                          <td key={col.key} className={`px-3 py-3 ${columnAlign(col.key)}`}>
                            {renderCellContent(o, col.key)}
                          </td>
                        ))}
                        <td className="px-5 py-3">
                          <div className="flex justify-end gap-1">
                            <button onClick={() => setVersionsOrder(o)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Версии заказа"><History className="w-4 h-4" /></button>
                            <button onClick={() => openEdit(o)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Редактировать"><Pencil className="w-4 h-4" /></button>
                            {(!(o as PurchaseOrder & { locked?: boolean }).locked || user?.role === 'admin') && (
                              <button
                                onClick={() => { if (window.confirm(`Удалить заказ ${o.orderNumber}?`)) deleteMutation.mutate(o.id) }}
                                className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                                title="Удалить"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    {open && (
                      <tr>
                        <td colSpan={visibleColumns.length + 2} className="bg-gray-50/70 px-5 py-4">
                          {(o.sla || []).length > 0 && (
                            <div className="mb-3 bg-white border border-gray-200 rounded-lg p-3">
                              <p className="text-xs font-semibold uppercase text-gray-500 mb-2">Контрольные сроки</p>
                              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                                {(o.sla || []).map((row) => (
                                  <div key={row.code} className={`rounded border px-2 py-1.5 text-[11px] ${
                                    row.status === 'overdue' ? 'border-red-200 bg-red-50 text-red-800' :
                                    row.status === 'approaching' ? 'border-amber-200 bg-amber-50 text-amber-800' :
                                    row.status === 'ok' ? 'border-green-200 bg-green-50 text-green-800' :
                                    'border-gray-200 bg-gray-50 text-gray-600'
                                  }`}>
                                    <p className="font-medium">{row.label}</p>
                                    <p>План: {row.plannedDate ? new Date(row.plannedDate).toLocaleDateString('ru-RU') : '—'} · Факт: {row.actualDate ? new Date(row.actualDate).toLocaleDateString('ru-RU') : '—'}</p>
                                    <p>Статус: {row.status === 'overdue' ? 'просрочено' : row.status === 'approaching' ? 'срок близко' : row.status === 'ok' ? 'в срок' : row.status === 'not_applicable' ? 'н/д' : 'ожидается'}{row.deviationDays != null ? ` · отклонение ${row.deviationDays} дн.` : ''}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                            <div className="xl:col-span-2 space-y-4">
                              <div className="bg-white border border-gray-200 rounded-lg p-3">
                                <p className="text-xs font-semibold uppercase text-gray-500 mb-2">Позиции заказа</p>
                                {(o.items || []).length === 0 ? (
                                  <p className="text-xs text-gray-500">Позиции не указаны</p>
                                ) : (
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-xs min-w-[560px]">
                                      <thead className="text-gray-400">
                                        <tr>
                                          <th className="text-left py-1">ID элемента</th>
                                          <th className="text-left py-1">Наименование</th>
                                          <th className="text-right py-1">Заказано</th>
                                          <th className="text-right py-1">Получено</th>
                                          <th className="text-right py-1">Цена</th>
                                          <th className="text-left py-1 pl-2">Статус</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {(o.items || []).map((it) => (
                                          <tr key={it.id} className="border-t border-gray-100">
                                            <td className="py-1.5 font-mono text-gray-700">{it.decimalNumber || it.item?.decimalNumber || '—'}</td>
                                            <td className="py-1.5 text-gray-800">{it.name || it.item?.name || '—'}</td>
                                            <td className="py-1.5 text-right">{it.quantityOrdered}</td>
                                            <td className="py-1.5 text-right">{it.quantityReceived}</td>
                                            <td className="py-1.5 text-right">{it.unitPrice != null ? formatMoney(it.unitPrice, o.currency || 'RUB') : '—'}</td>
                                            <td className="py-1.5 pl-2 text-gray-500">{ORDER_ITEM_STATUS[it.status] || it.status}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>

                              <div className="bg-white border border-gray-200 rounded-lg p-3">
                                <p className="text-xs font-semibold uppercase text-gray-500 mb-2">Поставки (части заказа)</p>
                                {(o.batches || []).length === 0 ? (
                                  <p className="text-xs text-gray-500">Поставки ещё не созданы. Создайте партию в разделе «Поставки» и добавьте в неё элементы.</p>
                                ) : (
                                  <div className="space-y-3">
                                    {(o.batches || []).map((b) => {
                                      const bst = statusOf(BATCH_STATUSES, b.status)
                                      return (
                                        <div key={b.id} className="border border-gray-200 rounded-lg p-3">
                                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                            <div className="flex items-center gap-2 text-sm font-medium text-gray-800">
                                              <Truck className="w-4 h-4 text-gray-400" /> Партия №{b.batchNumber}
                                              {b.batchDate && <span className="text-xs font-normal text-gray-500">от {formatDate(b.batchDate)}</span>}
                                              {b.trackingNumber && <span className="text-xs font-normal text-gray-500">трек: {b.trackingNumber}</span>}
                                              <span className="text-xs font-normal text-gray-500">
                                                вес: {formatWeight(b.weight)}
                                                {b.weightOverridden ? ' (вручную)' : ''}
                                                {b.weightComplete === false && b.weight != null ? ' *' : ''}
                                              </span>
                                            </div>
                                            <StatusBadge label={bst.label} className={bst.className} />
                                          </div>
                                          {(b.items || []).length === 0 ? (
                                            <p className="text-xs text-gray-500">Состав поставки не заполнен</p>
                                          ) : (
                                            <div className="overflow-x-auto">
                                              <table className="w-full text-xs min-w-[520px]">
                                                <thead className="text-gray-400">
                                                  <tr>
                                                    <th className="text-left py-1">ID элемента</th>
                                                    <th className="text-left py-1">Наименование</th>
                                                    <th className="text-right py-1">Ожидается</th>
                                                    <th className="text-right py-1">Получено</th>
                                                    <th className="text-left py-1 pl-2">Статус</th>
                                                  </tr>
                                                </thead>
                                                <tbody>
                                                  {(b.items || []).map((bi) => {
                                                    const bist = statusOf(BATCH_ITEM_STATUSES, bi.status)
                                                    return (
                                                      <tr key={bi.id} className="border-t border-gray-100">
                                                        <td className="py-1 font-mono text-gray-700">{bi.decimalNumber || bi.item?.decimalNumber || bi.purchaseOrderItem?.decimalNumber || '—'}</td>
                                                        <td className="py-1 text-gray-700">{bi.name || bi.item?.name || bi.purchaseOrderItem?.name || '—'}</td>
                                                        <td className="py-1 text-right">{bi.quantityExpected}</td>
                                                        <td className="py-1 text-right">{bi.quantityReceived}</td>
                                                        <td className="py-1 pl-2"><span className={`px-1.5 py-0.5 rounded ${bist.className}`}>{bist.label}</span></td>
                                                      </tr>
                                                    )
                                                  })}
                                                </tbody>
                                              </table>
                                            </div>
                                          )}
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="space-y-4">
                              <div className="bg-white border border-gray-200 rounded-lg p-3">
                                <p className="text-xs font-semibold uppercase text-gray-500 mb-2">Статус заказа</p>
                                <div className="space-y-2">
                                  <select
                                    className={inputCls}
                                    value={draft.status}
                                    onChange={(e) => setStatusDrafts((prev) => ({ ...prev, [o.id]: { ...draft, status: e.target.value } }))}
                                  >
                                    {toOptions(PROCUREMENT_STATUSES).map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                                  </select>
                                  <input
                                    className={inputCls}
                                    placeholder="Комментарий к статусу (необязательно)"
                                    value={draft.comment}
                                    onChange={(e) => setStatusDrafts((prev) => ({ ...prev, [o.id]: { ...draft, comment: e.target.value } }))}
                                  />
                                  <button
                                    type="button"
                                    className={`${btnPrimary} w-full`}
                                    onClick={() => quickStatusMutation.mutate(o.id)}
                                    disabled={quickStatusMutation.isPending || (draft.status === o.procurementStatus && !draft.comment.trim())}
                                  >
                                    <Save className="w-4 h-4" /> Сохранить статус
                                  </button>
                                </div>
                              </div>

                              <div className="bg-white border border-gray-200 rounded-lg p-3">
                                <p className="text-xs font-semibold uppercase text-gray-500 mb-2 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> История статусов</p>
                                {(o.statusHistory || []).length === 0 ? (
                                  <p className="text-xs text-gray-500">История пуста</p>
                                ) : (
                                  <div className="space-y-2 max-h-60 overflow-y-auto">
                                    {(o.statusHistory || []).map((h) => {
                                      const hst = statusOf(PROCUREMENT_STATUSES, h.status)
                                      return (
                                        <div key={h.id} className="text-xs border-l-2 border-gray-200 pl-2">
                                          <p className="text-gray-500">{formatDateTime(h.createdAt)}</p>
                                          <p className="font-medium text-gray-800">{hst.label}</p>
                                          {h.comment && <p className="text-gray-600">{h.comment}</p>}
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        )}
        </div>
      </div>

      <Modal open={modalOpen} title={editing ? 'Редактировать заказ' : 'Новый заказ на закупку'} onClose={() => setModalOpen(false)} wide>
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBox message={error} />
          {editingLocked && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" /> Заказ заблокирован после запуска в закупку. Доступны статусы, даты, ID закупки и номер закупочной процедуры; остальные реквизиты и состав зафиксированы в версии.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Номер заказа" required>
              <input className={inputCls} value={form.orderNumber} disabled={editingLocked} onChange={(e) => setForm({ ...form, orderNumber: e.target.value })} />
            </FormField>
            <FormField label="Дата заказа" required>
              <input type="date" className={inputCls} value={form.orderDate} disabled={editingLocked} onChange={(e) => setForm({ ...form, orderDate: e.target.value })} />
            </FormField>
            <FormField label="Волна закупки">
              <select className={inputCls} value={form.waveId} disabled={editingLocked} onChange={(e) => setForm({ ...form, waveId: e.target.value })}>
                <option value="">Без привязки</option>
                {waves.map((w) => (
                  <option key={w.id} value={w.id}>№{w.waveNumber} · {w.model ? `${modelCode(w.model)} ${w.model.name || ''}` : ''}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Коммерческое предложение">
              <select className={inputCls} value={form.quotationId} disabled={editingLocked} onChange={(e) => handleQuotationChange(e.target.value)}>
                <option value="">Без привязки</option>
                {quotations.map((q) => (
                  <option key={q.id} value={q.id}>{q.quotationNumber} · {q.supplier?.name || ''}</option>
                ))}
              </select>
            </FormField>
            {editing && (
              <div className="sm:col-span-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-gray-500 mb-1">Сумма заказа</p>
                    {amountEditOpen ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            className={`${inputCls} w-52`}
                            value={amountValue}
                            autoFocus
                            onChange={(e) => setAmountValue(e.target.value)}
                          />
                          <span className="text-xs font-medium text-gray-500">{editing.currency || 'RUB'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className={`${btnPrimary} px-3 py-1.5 text-xs`}
                            onClick={() => amountMutation.mutate()}
                            disabled={amountMutation.isPending}
                          >
                            {amountMutation.isPending ? 'Сохранение...' : 'Сохранить'}
                          </button>
                          <button
                            type="button"
                            className={`${btnSecondary} px-3 py-1.5 text-xs`}
                            onClick={() => {
                              setAmountEditOpen(false)
                              setAmountValue(
                                editing.totalAmount !== null && editing.totalAmount !== undefined
                                  ? String(editing.totalAmount)
                                  : '',
                              )
                              setError(null)
                            }}
                            disabled={amountMutation.isPending}
                          >
                            Отмена
                          </button>
                        </div>
                      </div>
                    ) : editing.totalAmount !== null && editing.totalAmount !== undefined ? (
                      <div>
                        <p className="text-base font-semibold text-gray-900">
                          {formatMoney(editing.totalAmount, editing.currency || 'RUB')}
                        </p>
                        <OrderCurrencyConversion order={editing} amount={editing.totalAmount} justify="start" />
                      </div>
                    ) : (
                      <p className="text-sm text-gray-500">—</p>
                    )}
                  </div>
                  {!amountEditOpen && (
                    <button
                      type="button"
                      className={`${btnSecondary} px-3 py-1.5 text-xs whitespace-nowrap`}
                      onClick={() => {
                        setAmountValue(
                          editing.totalAmount !== null && editing.totalAmount !== undefined
                            ? String(editing.totalAmount)
                            : '',
                        )
                        setAmountEditOpen(true)
                        setError(null)
                      }}
                      disabled={editingLocked}
                      title={editingLocked ? 'Заказ заблокирован' : undefined}
                    >
                      <Pencil className="h-3.5 w-3.5" /> Редактировать сумму заказа
                    </button>
                  )}
                </div>
              </div>
            )}
            <FormField label="Заказчик">
              <input
                className={inputCls}
                value={form.customer}
                disabled={editingLocked}
                placeholder="Введите заказчика"
                onChange={(e) => setForm({ ...form, customer: e.target.value })}
              />
            </FormField>
            <FormField label="Команда">
              <input
                className={inputCls}
                value={form.team}
                disabled={editingLocked}
                placeholder="Введите команду"
                onChange={(e) => setForm({ ...form, team: e.target.value })}
              />
            </FormField>
            <FormField label="Производитель">
              <select className={inputCls} value={form.supplierId} disabled={editingLocked} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
                <option value="">Определить по КП</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </FormField>
            <FormField label="ID закупки">
              <input className={inputCls} value={form.procurementId} onChange={(e) => setForm({ ...form, procurementId: e.target.value })} placeholder="Например, ЗК-2026-001" />
            </FormField>
            <FormField label="Номер закупочной процедуры">
              <input className={inputCls} value={form.procedureNumber} onChange={(e) => setForm({ ...form, procedureNumber: e.target.value })} placeholder="Например, ЭА-123/2026" />
            </FormField>
            <FormField label="Агент">
              <select className={inputCls} value={form.agentId} disabled={editingLocked} onChange={(e) => setForm({ ...form, agentId: e.target.value })}>
                <option value="">Без агента</option>
                {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </FormField>
            <FormField label="Срок доставки">
              <input className={inputCls} value={form.deliveryTerm} disabled={editingLocked} onChange={(e) => setForm({ ...form, deliveryTerm: e.target.value })} placeholder="Например, 30 дней или до 15.01.2027" />
            </FormField>
            <FormField label="Статус закупки">
              <select className={inputCls} value={form.procurementStatus} onChange={(e) => setForm({ ...form, procurementStatus: e.target.value })}>
                {toOptions(PROCUREMENT_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Статус оплаты">
              <select className={inputCls} value={form.paymentStatus} disabled={editingLocked} onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}>
                {toOptions(PAYMENT_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Плановая дата поставки">
              <input type="date" className={inputCls} value={form.planDeliveryDate} disabled={editingLocked} onChange={(e) => setForm({ ...form, planDeliveryDate: e.target.value })} />
            </FormField>
            <FormField label="Фактическая дата поставки">
              <input type="date" className={inputCls} value={form.factDeliveryDate} disabled={editingLocked} onChange={(e) => setForm({ ...form, factDeliveryDate: e.target.value })} />
            </FormField>
            <FormField label="Трек-номер">
              <input className={inputCls} value={form.trackingNumber} disabled={editingLocked} onChange={(e) => setForm({ ...form, trackingNumber: e.target.value })} />
            </FormField>
            <FormField label="Внешний статус ЦС">
              <select className={inputCls} value={form.externalCsStatus} onChange={(e) => setForm({ ...form, externalCsStatus: e.target.value })}>
                {toOptions(EXTERNAL_CS_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Статус договора">
              <select className={inputCls} value={form.contractStatus} onChange={(e) => setForm({ ...form, contractStatus: e.target.value })}>
                {toOptions(CONTRACT_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {editing?.contract && (
                <p className="text-xs text-gray-500 mt-1">
                  Синхронизируется с договором{editing.contract.number ? ` ${editing.contract.number}` : ''} в блоке «Договор»
                </p>
              )}
            </FormField>
            <FormField label="Статус производства">
              <select className={inputCls} value={form.productionStatus} onChange={(e) => setForm({ ...form, productionStatus: e.target.value })}>
                {toOptions(PRODUCTION_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Статус логистики">
              <select className={inputCls} value={form.logisticsStatus} onChange={(e) => setForm({ ...form, logisticsStatus: e.target.value })}>
                {toOptions(LOGISTICS_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Статус приёмки">
              <select className={inputCls} value={form.acceptanceStatus} onChange={(e) => setForm({ ...form, acceptanceStatus: e.target.value })}>
                {toOptions(ACCEPTANCE_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Дата инициации">
              <input type="date" className={inputCls} value={form.initiationDate} onChange={(e) => setForm({ ...form, initiationDate: e.target.value })} />
            </FormField>
            <FormField label="Плановая дата договора">
              <input type="date" className={inputCls} value={form.plannedContractDate} onChange={(e) => setForm({ ...form, plannedContractDate: e.target.value })} />
            </FormField>
            <FormField label="Дата итогов">
              <input type="date" className={inputCls} value={form.resultsDate} onChange={(e) => setForm({ ...form, resultsDate: e.target.value })} />
            </FormField>
            <FormField label="Дата протокола">
              <input type="date" className={inputCls} value={form.protocolDate} onChange={(e) => setForm({ ...form, protocolDate: e.target.value })} />
            </FormField>
            <FormField label="Протокол в ЕИС">
              <input type="date" className={inputCls} value={form.eisProtocolDate} onChange={(e) => setForm({ ...form, eisProtocolDate: e.target.value })} />
            </FormField>
            <FormField label="Договор в ЕИС">
              <input type="date" className={inputCls} value={form.eisContractDate} onChange={(e) => setForm({ ...form, eisContractDate: e.target.value })} />
            </FormField>
            <FormField label="Дата договора">
              <input type="date" className={inputCls} value={form.contractDate} onChange={(e) => setForm({ ...form, contractDate: e.target.value })} />
            </FormField>
            <FormField label="Начало производства">
              <input type="date" className={inputCls} value={form.productionStartDate} onChange={(e) => setForm({ ...form, productionStartDate: e.target.value })} />
            </FormField>
            <FormField label="Окончание производства">
              <input type="date" className={inputCls} value={form.productionEndDate} onChange={(e) => setForm({ ...form, productionEndDate: e.target.value })} />
            </FormField>
            <FormField label="Срок оплаты">
              <input type="date" className={inputCls} value={form.paymentDueDate} onChange={(e) => setForm({ ...form, paymentDueDate: e.target.value })} />
            </FormField>
            <FormField label="Дата оплаты">
              <input type="date" className={inputCls} value={form.paymentDate} onChange={(e) => setForm({ ...form, paymentDate: e.target.value })} />
            </FormField>
            <FormField label="Дата приёмки">
              <input type="date" className={inputCls} value={form.acceptanceDate} onChange={(e) => setForm({ ...form, acceptanceDate: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Заметки">
            <textarea className={inputCls} rows={2} value={form.notes} disabled={editingLocked} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setModalOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>

      <DocumentVersionsModal
        title={`Версии заказа ${versionsOrder?.orderNumber || ''}`}
        url={versionsOrder ? `/api/purchase-orders/${versionsOrder.id}/versions` : ''}
        open={!!versionsOrder}
        onClose={() => setVersionsOrder(null)}
      />
    </Layout>
  )
}