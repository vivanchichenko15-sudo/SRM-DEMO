import { FormEvent, Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Trash2,
  ExternalLink,
  Boxes,
  Truck,
  Link2,
} from 'lucide-react'
import Layout from '../components/Layout'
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
import { modelCode, modelLabel } from '../services/modelCode'
import {
  PART_LIST_STATUSES,
  PROCUREMENT_STATUSES,
  BATCH_STATUSES,
  BATCH_ITEM_STATUSES,
  statusOf,
  formatDate,
  formatMoney,
  formatWeight,
} from '../services/labels'
import type { Model, PartListSummary, Project, PurchaseOrder, Wave } from '../types'

const emptyForm = {
  projectId: '',
  modelId: '',
  waveChoice: '__new__',
  waveNumber: 1,
  batchSize: 1,
  deadline: '',
  notes: '',
}

export default function ProcurementPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const initialProject = params.get('projectId') || ''
  const [projectFilter, setProjectFilter] = useState(initialProject)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'list' | 'chain'>('list')
  const [createOpen, setCreateOpen] = useState(false)
  const [coverageOpen, setCoverageOpen] = useState(false)
  const [coverageProjectId, setCoverageProjectId] = useState('')
  const [coverageModelId, setCoverageModelId] = useState('')
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null)

  const { data: partLists = [], isLoading, error: loadError } = useQuery({
    queryKey: ['part-lists', projectFilter],
    queryFn: async () =>
      (await api.get<PartListSummary[]>('/api/part-lists', { params: projectFilter ? { projectId: projectFilter } : undefined })).data,
  })
  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => (await api.get<Project[]>('/api/projects')).data,
  })
  const { data: models = [] } = useQuery({
    queryKey: ['models', form.projectId],
    queryFn: async () => (await api.get<Model[]>('/api/models', { params: { projectId: form.projectId } })).data,
    enabled: createOpen && !!form.projectId,
  })
  const { data: coverageModels = [] } = useQuery({
    queryKey: ['models', 'coverage', coverageProjectId],
    queryFn: async () => (await api.get<Model[]>('/api/models', { params: { projectId: coverageProjectId } })).data,
    enabled: coverageOpen && !!coverageProjectId,
  })
  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ['purchase-orders', 'chain', projectFilter],
    queryFn: async () =>
      (await api.get<PurchaseOrder[]>('/api/purchase-orders', { params: projectFilter ? { projectId: projectFilter } : undefined })).data,
    enabled: tab === 'chain',
  })

  const selectedModel = models.find((m) => m.id === form.modelId)
  const modelWaves: Wave[] = selectedModel?.waves || []

  useEffect(() => {
    if (!createOpen) return
    if (!form.projectId) {
      const pid = projectFilter || projects[0]?.id || ''
      if (pid) setForm((prev) => ({ ...prev, projectId: pid }))
      return
    }
    if (models.length && !models.some((m) => m.id === form.modelId)) {
      const first = models[0]
      setForm((prev) => ({
        ...prev,
        modelId: first.id,
        waveChoice: '__new__',
        waveNumber: (first.waves?.length || 0) + 1,
      }))
    }
  }, [createOpen, form.projectId, form.modelId, models, projects, projectFilter])

  const createMutation = useMutation({
    mutationFn: async () => {
      let waveId = form.waveChoice
      if (waveId === '__new__') {
        const waveRes = await api.post('/api/waves', {
          modelId: form.modelId,
          waveNumber: Number(form.waveNumber),
          instancesCount: Number(form.batchSize),
          status: 'planned',
        })
        waveId = waveRes.data.id
      }
      const res = await api.post('/api/part-lists', {
        projectId: form.projectId,
        modelId: form.modelId,
        waveId: waveId || undefined,
        batchSize: Number(form.batchSize),
        deadline: form.deadline || undefined,
        notes: form.notes.trim() || undefined,
      })
      return res.data
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['part-lists'] })
      qc.invalidateQueries({ queryKey: ['waves'] })
      setCreateOpen(false)
      setForm(emptyForm)
      setError(null)
      navigate(`/procurement/${data.id}`)
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/part-lists/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['part-lists'] }),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const openCreate = () => {
    setError(null)
    const pid = projectFilter || projects[0]?.id || ''
    setForm({ ...emptyForm, projectId: pid })
    setCreateOpen(true)
  }

  const openCoverage = () => {
    setError(null)
    const pid = projectFilter || projects[0]?.id || ''
    setCoverageProjectId(pid)
    setCoverageModelId('')
    setCoverageOpen(true)
  }

  useEffect(() => {
    if (!coverageOpen) return
    if (!coverageProjectId) {
      const pid = projectFilter || projects[0]?.id || ''
      if (pid) setCoverageProjectId(pid)
      return
    }
    if (coverageModels.length && !coverageModels.some((m) => m.id === coverageModelId)) {
      setCoverageModelId(coverageModels[0].id)
    }
  }, [coverageOpen, coverageProjectId, coverageModels, coverageModelId, projectFilter, projects])

  const handleProjectChange = (projectId: string) => {
    setForm((prev) => ({ ...prev, projectId, modelId: '', waveChoice: '__new__', waveNumber: 1, batchSize: 1 }))
  }

  const handleModelChange = (modelId: string) => {
    const model = models.find((m) => m.id === modelId)
    setForm((prev) => ({
      ...prev,
      modelId,
      waveChoice: '__new__',
      waveNumber: (model?.waves?.length || 0) + 1,
      batchSize: 1,
    }))
  }

  const handleWaveChange = (value: string) => {
    if (value === '__new__') {
      setForm((prev) => ({ ...prev, waveChoice: value, waveNumber: (modelWaves.length || 0) + 1 }))
      return
    }
    const wave = modelWaves.find((w) => w.id === value)
    setForm((prev) => ({ ...prev, waveChoice: value, batchSize: wave?.instancesCount || prev.batchSize }))
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!form.projectId || !form.modelId) {
      setError('Выберите проект и модель')
      return
    }
    if (Number(form.batchSize) < 1) {
      setError('Размер партии должен быть больше 0')
      return
    }
    if (form.waveChoice === '__new__' && Number(form.waveNumber) < 1) {
      setError('Укажите номер волны')
      return
    }
    createMutation.mutate()
  }

  const filtered = useMemo(
    () =>
      partLists.filter((pl) => {
        const okStatus = !statusFilter || pl.status === statusFilter
        const text = `${pl.number} ${pl.project?.code || ''} ${pl.project?.name || ''} ${pl.model ? modelCode(pl.model, pl.project?.code) : ''} ${pl.model?.name || ''}`.toLowerCase()
        const okSearch = !search.trim() || text.includes(search.trim().toLowerCase())
        return okStatus && okSearch
      }),
    [partLists, statusFilter, search],
  )

  const totalWeight = useMemo(() => {
    let sum = 0
    let hasWeight = false
    let incomplete = false
    for (const pl of filtered) {
      if (pl.totalWeight !== null && pl.totalWeight !== undefined) {
        sum += Number(pl.totalWeight)
        hasWeight = true
      }
      if (pl.weightComplete === false) incomplete = true
    }
    return { value: hasWeight ? Math.round(sum * 1e6) / 1e6 : null, incomplete }
  }, [filtered])

  const statusOptions = Object.entries(PART_LIST_STATUSES).map(([value, cfg]) => ({ value, label: cfg.label }))

  return (
    <Layout>
      <PageHeader
        title="Формирование запроса"
        subtitle="Формирование закупочных листов из спецификации, рассылка исполнителям, КП, заказы по производителям и поставки"
        actions={
          <div className="flex flex-wrap gap-2">
            <button className={btnSecondary} onClick={openCreate}>
              <Plus className="w-4 h-4" /> Пустой Part List
            </button>
            <button className={btnPrimary} onClick={openCoverage} disabled={projects.length === 0}>
              <ClipboardList className="w-4 h-4" /> Сформировать из покрытия
            </button>
          </div>
        }
      />

      {(loadError || error) && <ErrorBox message={error || getErrorMessage(loadError)} />}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-5 flex flex-wrap items-end gap-3">
        <div className="flex rounded-lg border border-gray-200 overflow-hidden">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`px-3 py-2 text-sm font-medium ${tab === 'list' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            <ClipboardList className="w-4 h-4 inline mr-1.5" /> Part List
          </button>
          <button
            type="button"
            onClick={() => setTab('chain')}
            className={`px-3 py-2 text-sm font-medium ${tab === 'chain' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            <Link2 className="w-4 h-4 inline mr-1.5" /> Цепочка закупки
          </button>
        </div>
        <div className="min-w-[220px]">
          <label className="block text-xs text-gray-500 mb-1">Проект</label>
          <select className={inputCls} value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
            <option value="">Все проекты</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
            ))}
          </select>
        </div>
        {tab === 'list' && (
          <>
            <div className="min-w-[180px]">
              <label className="block text-xs text-gray-500 mb-1">Статус</label>
              <select className={inputCls} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">Все статусы</option>
                {statusOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="flex-1 min-w-[220px]">
              <label className="block text-xs text-gray-500 mb-1">Поиск</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  className={`${inputCls} pl-9`}
                  placeholder="Номер Part List, проект, модель..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {tab === 'list' ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
          {!isLoading && filtered.length > 0 && (
            <div className="px-5 py-3 border-b border-gray-100 flex flex-wrap items-center gap-3 text-xs text-gray-600">
              <span>
                Общий вес: <b className="text-gray-900">{formatWeight(totalWeight.value)}</b>
              </span>
              {totalWeight.incomplete && (
                <span className="text-amber-600">часть позиций без веса в спецификации</span>
              )}
            </div>
          )}
          {isLoading ? (
            <LoadingBlock />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="Part List ещё нет"
              description="Выберите проект, сформируйте состав закупки из актуальной спецификации, отправьте исполнителям и сравните КП"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <button className={btnSecondary} onClick={openCreate}><Plus className="w-4 h-4" /> Пустой Part List</button>
                  <button className={btnPrimary} onClick={openCoverage}><ClipboardList className="w-4 h-4" /> Сформировать из покрытия</button>
                </div>
              }
            />
          ) : (
            <table className="w-full text-sm min-w-[1180px]">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 text-left">Part List</th>
                  <th className="px-3 py-3 text-left">Проект / модель</th>
                  <th className="px-3 py-3 text-left">Волна / партия</th>
                  <th className="px-3 py-3 text-left">Статус</th>
                  <th className="px-3 py-3 text-center">Строк</th>
                  <th className="px-3 py-3 text-right">Вес, кг</th>
                  <th className="px-3 py-3 text-left">Рассылки и КП</th>
                  <th className="px-3 py-3 text-left">Заказы и производители</th>
                  <th className="px-5 py-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((pl) => {
                  const st = statusOf(PART_LIST_STATUSES, pl.status)
                  const recipients = (pl.quoteRequests || []).flatMap((rq) => rq.recipients || [])
                  const responded = recipients.filter((r) => r.status !== 'sent').length
                  const quotes = pl.quotations || []
                  const orders = pl.purchaseOrders || []
                  const suppliers = Array.from(new Set(orders.map((o) => o.supplier?.name).filter(Boolean)))
                  return (
                    <tr key={pl.id} className="hover:bg-gray-50 align-top">
                      <td className="px-5 py-3">
                        <Link to={`/procurement/${pl.id}`} className="font-semibold text-blue-700 hover:underline">{pl.number}</Link>
                        <p className="text-xs text-gray-500 mt-0.5">от {formatDate(pl.createdAt)}</p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-gray-800 font-medium">{pl.project?.code} — {pl.project?.name}</p>
                          <p className="text-xs text-gray-500">{pl.model ? modelLabel(pl.model, pl.project?.code) : '—'}</p>
                      </td>
                      <td className="px-3 py-3 text-gray-600">
                        {pl.wave ? <p>Волна №{pl.wave.waveNumber}</p> : <p className="text-gray-400">без волны</p>}
                        <p className="text-xs text-gray-500">Партия: {pl.batchSize} компл.</p>
                      </td>
                      <td className="px-3 py-3"><StatusBadge label={st.label} className={st.className} /></td>
                      <td className="px-3 py-3 text-center text-gray-700">{pl._count?.lines ?? 0}</td>
                      <td className="px-3 py-3 text-right text-gray-700 whitespace-nowrap">
                        {formatWeight(pl.totalWeight)}
                        {pl.weightComplete === false && pl.totalWeight != null && <span className="text-amber-600">*</span>}
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-600">
                        <p>Рассылок: {pl.quoteRequests?.length ?? 0} · ответов: {responded}/{recipients.length}</p>
                        <p className="mt-0.5">
                          КП: {quotes.length}
                          {quotes.length > 0 && (
                            <span className="ml-1 text-gray-400">
                              ({quotes.filter((q) => q.status === 'accepted').length} выбр.)
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-600">
                        <p>Заказов: {orders.length}</p>
                        <p className="mt-0.5 truncate max-w-[220px]" title={suppliers.join(', ')}>
                          {suppliers.length ? suppliers.join(', ') : 'производители не выбраны'}
                        </p>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          <Link
                            to={`/procurement/${pl.id}`}
                            className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                            title="Открыть Part List"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Удалить Part List ${pl.number}?`)) deleteMutation.mutate(pl.id)
                            }}
                            className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Удалить"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
          {ordersLoading ? (
            <LoadingBlock />
          ) : orders.length === 0 ? (
            <EmptyState
              title="Заказов по закупкам пока нет"
              description="Сформируйте Part List, выберите КП по строкам и создайте заказы — здесь появится вся цепочка до элементов поставки"
            />
          ) : (
            <table className="w-full text-sm min-w-[1120px]">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="w-8 px-3 py-3"></th>
                  <th className="px-3 py-3 text-left">Заказ</th>
                  <th className="px-3 py-3 text-left">Проект</th>
                  <th className="px-3 py-3 text-left">Волна</th>
                  <th className="px-3 py-3 text-left">Part List</th>
                  <th className="px-3 py-3 text-left">Производитель</th>
                  <th className="px-3 py-3 text-left">Статус</th>
                  <th className="px-3 py-3 text-center">Позиций</th>
                  <th className="px-3 py-3 text-center">Частей (поставок)</th>
                  <th className="px-3 py-3 text-right">Сумма</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((o) => {
                  const st = statusOf(PROCUREMENT_STATUSES, o.procurementStatus)
                  const project = o.partList?.project || o.wave?.model?.project
                  const open = expandedOrderId === o.id
                  return (
                    <Fragment key={o.id}>
                      <tr className="hover:bg-gray-50 cursor-pointer" onClick={() => setExpandedOrderId(open ? null : o.id)}>
                        <td className="px-3 py-3 text-gray-400">
                          {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </td>
                        <td className="px-3 py-3 font-medium text-gray-900">{o.orderNumber}</td>
                        <td className="px-3 py-3 text-gray-700">{project ? `${project.code} — ${project.name}` : '—'}</td>
                        <td className="px-3 py-3 text-gray-600">
                          {o.wave ? `№${o.wave.waveNumber} · ${modelCode(o.wave.model)}` : '—'}
                        </td>
                        <td className="px-3 py-3 text-gray-600">{o.partList?.number || '—'}</td>
                        <td className="px-3 py-3 text-gray-700">{o.supplier?.name || o.quotation?.supplier?.name || '—'}</td>
                        <td className="px-3 py-3"><StatusBadge label={st.label} className={st.className} /></td>
                        <td className="px-3 py-3 text-center text-gray-600">{o.items?.length ?? 0}</td>
                        <td className="px-3 py-3 text-center text-gray-600">
                          <span className="inline-flex items-center gap-1"><Boxes className="w-3.5 h-3.5 text-gray-400" /> {o.batches?.length ?? 0}</span>
                        </td>
                        <td className="px-3 py-3 text-right text-gray-800">{formatMoney(o.totalAmount, o.currency || 'RUB')}</td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={10} className="bg-gray-50/70 px-5 py-4">
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                              <div className="bg-white border border-gray-200 rounded-lg p-3">
                                <p className="text-xs font-semibold uppercase text-gray-500 mb-2">Позиции заказа</p>
                                {(o.items || []).length === 0 ? (
                                  <p className="text-xs text-gray-500">Позиции не указаны</p>
                                ) : (
                                  <table className="w-full text-xs">
                                    <thead className="text-gray-400">
                                      <tr>
                                        <th className="text-left py-1">ID элемента</th>
                                        <th className="text-left py-1">Наименование</th>
                                        <th className="text-right py-1">Кол-во</th>
                                        <th className="text-right py-1">Цена</th>
                                        <th className="text-right py-1">Получено</th>
                                        <th className="text-left py-1 pl-2">Статус</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(o.items || []).map((it) => (
                                        <tr key={it.id} className="border-t border-gray-100">
                                          <td className="py-1 font-mono text-gray-700">{it.decimalNumber || it.item?.decimalNumber || '—'}</td>
                                          <td className="py-1 text-gray-700">{it.name || it.item?.name || '—'}</td>
                                          <td className="py-1 text-right">{it.quantityOrdered}</td>
                                          <td className="py-1 text-right">{it.unitPrice != null ? formatMoney(it.unitPrice, o.currency || 'RUB') : '—'}</td>
                                          <td className="py-1 text-right">{it.quantityReceived}</td>
                                          <td className="py-1 pl-2 text-gray-500">{it.status}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )}
                              </div>
                              <div className="space-y-3">
                                <p className="text-xs font-semibold uppercase text-gray-500">Поставки (части заказа)</p>
                                {(o.batches || []).length === 0 ? (
                                  <p className="text-xs text-gray-500">Поставки ещё не созданы</p>
                                ) : (
                                  (o.batches || []).map((b) => {
                                    const bst = statusOf(BATCH_STATUSES, b.status)
                                    return (
                                      <div key={b.id} className="bg-white border border-gray-200 rounded-lg p-3">
                                        <div className="flex items-center justify-between gap-2 mb-2">
                                          <span className="font-medium text-gray-800 inline-flex items-center gap-1">
                                            <Truck className="w-3.5 h-3.5 text-gray-400" /> Партия №{b.batchNumber}
                                          </span>
                                          <StatusBadge label={bst.label} className={bst.className} />
                                        </div>
                                        {(b.items || []).length === 0 ? (
                                          <p className="text-xs text-gray-500">Состав поставки не заполнен</p>
                                        ) : (
                                          <table className="w-full text-xs">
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
                                                    <td className="py-1 font-mono text-gray-700">{bi.decimalNumber || bi.item?.decimalNumber || '—'}</td>
                                                    <td className="py-1 text-gray-700">{bi.name || bi.item?.name || '—'}</td>
                                                    <td className="py-1 text-right">{bi.quantityExpected}</td>
                                                    <td className="py-1 text-right">{bi.quantityReceived}</td>
                                                    <td className="py-1 pl-2"><span className={`px-1.5 py-0.5 rounded text-[10px] ${bist.className}`}>{bist.label}</span></td>
                                                  </tr>
                                                )
                                              })}
                                            </tbody>
                                          </table>
                                        )}
                                      </div>
                                    )
                                  })
                                )}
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
      )}

      <Modal open={coverageOpen} title="Сформировать Part List из покрытия модели" onClose={() => setCoverageOpen(false)}>
        <div className="space-y-4">
          <ErrorBox message={error} />
          <p className="text-sm text-gray-600">
            Выберите проект и версию — откроется таблица покрытия спецификации. В ней отметьте нужные позиции (можно все типовые элементы во всех узлах) и добавьте их в существующий черновик Part List или в новый Part List волны.
          </p>
          <FormField label="Проект" required>
            <select
              className={inputCls}
              value={coverageProjectId}
              onChange={(e) => { setCoverageProjectId(e.target.value); setCoverageModelId('') }}
            >
              <option value="">— выберите проект —</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
          </FormField>
          <FormField label="Версия модели" required>
            <select
              className={inputCls}
              value={coverageModelId}
              onChange={(e) => setCoverageModelId(e.target.value)}
              disabled={!coverageProjectId}
            >
              <option value="">— выберите версию —</option>
              {coverageModels.map((m) => <option key={m.id} value={m.id}>{modelLabel(m)}</option>)}
            </select>
          </FormField>
          {coverageProjectId && coverageModels.length === 0 && (
            <p className="text-xs text-amber-700">
              В выбранном проекте нет версий — сначала создайте модель и версию, импортируйте спецификацию.
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setCoverageOpen(false)}>Отмена</button>
            <button
              type="button"
              className={btnPrimary}
              disabled={!coverageProjectId || !coverageModelId}
              onClick={() => {
                setCoverageOpen(false)
                navigate(`/coverage/${coverageModelId}`)
              }}
            >
              Перейти к покрытию модели
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={createOpen} title="Новый Part List" onClose={() => setCreateOpen(false)} wide>
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBox message={error} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Проект" required>
              <select className={inputCls} value={form.projectId} onChange={(e) => handleProjectChange(e.target.value)}>
                <option value="">— выберите проект —</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
            </FormField>
            <FormField label="Версия (актуальная спецификация)" required>
              <select className={inputCls} value={form.modelId} onChange={(e) => handleModelChange(e.target.value)} disabled={!form.projectId}>
                <option value="">— выберите версию —</option>
                {models.map((m) => <option key={m.id} value={m.id}>{modelLabel(m)}</option>)}
              </select>
            </FormField>
            <FormField label="Волна закупки" required>
              <select className={inputCls} value={form.waveChoice} onChange={(e) => handleWaveChange(e.target.value)} disabled={!form.modelId}>
                {modelWaves.map((w) => (
                  <option key={w.id} value={w.id}>Волна №{w.waveNumber} · {w.instancesCount} экз.</option>
                ))}
                <option value="__new__">Создать новую волну</option>
              </select>
            </FormField>
            {form.waveChoice === '__new__' ? (
              <FormField label="Номер новой волны" required>
                <input type="number" min={1} className={inputCls} value={form.waveNumber} onChange={(e) => setForm({ ...form, waveNumber: Number(e.target.value) })} />
              </FormField>
            ) : (
              <div />
            )}
            <FormField label="Партия (экземпляров робота)" required>
              <input type="number" min={1} className={inputCls} value={form.batchSize} onChange={(e) => setForm({ ...form, batchSize: Number(e.target.value) })} />
            </FormField>
            <FormField label="Срок ответа по рассылке">
              <input type="date" className={inputCls} value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
            </FormField>
          </div>
          <p className="text-xs text-gray-500">
            Количество в строках Part List считается как потребность на один экземпляр × размер партии. Например, при партии 3 робота узел Torso — 3 компл., деталь с потребностью 2 на робота — 6 шт.
          </p>
          <FormField label="Комментарий">
            <textarea className={inputCls} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setCreateOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={createMutation.isPending || !projects.length}>
              {createMutation.isPending ? 'Создание...' : 'Создать и перейти к составу'}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  )
}