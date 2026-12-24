import { FormEvent, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Trash2,
  Pencil,
  Waves as WavesIcon,
  ShoppingCart,
  FileText,
  Search,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Boxes,
  ExternalLink,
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
import {
  WAVE_STATUSES,
  QUOTATION_STATUSES,
  PROCUREMENT_STATUSES,
  BATCH_STATUSES,
  statusOf,
  formatDate,
  formatMoney,
  toOptions,
} from '../services/labels'
import { modelCode, modelLabel } from '../services/modelCode'
import type { CurrencyRates, Model, Wave } from '../types'

const emptyForm = { modelId: '', waveNumber: 1, instancesCount: 1, status: 'planned', isSupplementary: false }

export default function WavesPage() {
  const qc = useQueryClient()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Wave | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({})
  const [collapsedModels, setCollapsedModels] = useState<Record<string, boolean>>({})
  const [expandedWaves, setExpandedWaves] = useState<Record<string, boolean>>({})

  const { data: waves = [], isLoading, error: loadError } = useQuery({
    queryKey: ['waves'],
    queryFn: async () => (await api.get<Wave[]>('/api/waves')).data,
  })
  const { data: models = [] } = useQuery({
    queryKey: ['models-all'],
    queryFn: async () => (await api.get<Model[]>('/api/models')).data,
  })
  const { data: currencyData } = useQuery({
    queryKey: ['currency-rates'],
    queryFn: async () => (await api.get<CurrencyRates>('/api/currencies/rates')).data,
  })
  const rates = currencyData?.rates || { RUB: 1, USD: 80, EUR: 95, CNY: 12 }
  const convertToRub = (amount: number, currency: string, rate?: number | string | null) => {
    const code = (currency || 'RUB').toUpperCase()
    if (code === 'RUB') return amount
    const fixed = Number(rate)
    return amount * (Number.isFinite(fixed) && fixed > 0 ? fixed : rates[code] || 1)
  }

  const invalidate = () => qc.invalidateQueries({ queryKey: ['waves'] })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        instancesCount: Number(form.instancesCount),
        status: form.status,
        isSupplementary: form.isSupplementary,
      }
      if (editing) return api.put(`/api/waves/${editing.id}`, payload)
      payload.modelId = form.modelId
      payload.waveNumber = Number(form.waveNumber)
      return api.post('/api/waves', payload)
    },
    onSuccess: () => { setModalOpen(false); setEditing(null); setForm(emptyForm); setError(null); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/waves/${id}`),
    onSuccess: invalidate,
    onError: (err) => setError(getErrorMessage(err)),
  })

  const openCreate = () => {
    setEditing(null)
    setForm({ ...emptyForm, modelId: models[0]?.id || '', waveNumber: waves.length + 1 })
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (w: Wave) => {
    setEditing(w)
    setError(null)
    setForm({
      modelId: w.modelId,
      waveNumber: w.waveNumber,
      instancesCount: w.instancesCount,
      status: w.status,
      isSupplementary: !!w.isSupplementary,
    })
    setModalOpen(true)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!editing && !form.modelId) { setError('Выберите версию модели'); return }
    if (Number(form.waveNumber) < 1 || Number(form.instancesCount) < 1) {
      setError(form.isSupplementary ? 'Номер волны и количество комплектов должны быть больше 0' : 'Номер волны и количество экземпляров должны быть больше 0')
      return
    }
    saveMutation.mutate()
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return waves.filter((w) => {
      const text = [
        `волна ${w.waveNumber}`,
        `№${w.waveNumber}`,
        modelCode(w.model),
        w.model?.name || '',
        w.model?.project?.code || '',
        w.model?.project?.name || '',
        ...(w.instances || []).flatMap((instance) => [instance.code, instance.serial]),
        ...(w.quotations || []).flatMap((q) => [q.quotationNumber, q.supplier?.name || '']),
        ...(w.purchaseOrders || []).flatMap((o) => [
          o.orderNumber,
          o.supplier?.name || '',
          ...(o.batches || []).flatMap((b) => [
            `поставка ${b.batchNumber}`,
            b.trackingNumber || '',
            b.agent?.name || '',
            ...(b.items || []).flatMap((item) => [item.decimalNumber || '', item.name || '']),
          ]),
        ]),
      ].join(' ').toLowerCase()
      const okSearch = !query || text.includes(query)
      const okStatus = !statusFilter || w.status === statusFilter
      return okSearch && okStatus
    })
  }, [waves, search, statusFilter])

  const grouped = useMemo(() => {
    const projectMap = new Map<string, {
      key: string
      label: string
      models: Map<string, { key: string; label: string; waves: Wave[] }>
    }>()
    for (const w of filtered) {
      const project = w.model?.project
      const projectKey = project?.id || 'no-project'
      const projectLabel = project ? `${project.code} — ${project.name}` : 'Без проекта'
      if (!projectMap.has(projectKey)) projectMap.set(projectKey, { key: projectKey, label: projectLabel, models: new Map() })
      const projectEntry = projectMap.get(projectKey)!
      const modelKey = w.model?.id || 'no-model'
      const versionLabel = w.model ? modelLabel(w.model) : 'Без версии'
      if (!projectEntry.models.has(modelKey)) projectEntry.models.set(modelKey, { key: modelKey, label: versionLabel, waves: [] })
      projectEntry.models.get(modelKey)!.waves.push(w)
    }
    return Array.from(projectMap.values()).map((project) => ({
      ...project,
      models: Array.from(project.models.values()),
    }))
  }, [filtered])

  const modelCount = grouped.reduce((sum, project) => sum + project.models.length, 0)
  const toggleWave = (waveId: string) => setExpandedWaves((prev) => ({ ...prev, [waveId]: !prev[waveId] }))

  return (
    <Layout>
      <PageHeader
        title="Волны закупок"
        subtitle="Группировка по проектам и версиям: статусы, экземпляры, КП и заказы волны"
        actions={<button className={btnPrimary} onClick={openCreate} disabled={models.length === 0}><Plus className="w-4 h-4" /> Создать волну</button>}
      />

      {(loadError || error) && <ErrorBox message={error || getErrorMessage(loadError)} />}
      {models.length === 0 && !isLoading && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          Сначала создайте проект, модель и версию в разделе «Проекты» — волна привязывается к версии.
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            className={`${inputCls} pl-9`}
            placeholder="Поиск по проекту, версии, номеру волны, экземпляру, КП или заказу..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className={`${inputCls} sm:w-52`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">Все статусы</option>
          {toOptions(WAVE_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {!isLoading && filtered.length > 0 && (
        <div className="mb-3 text-xs text-gray-500">
          Проектов: <b className="text-gray-700">{grouped.length}</b> · Версий: <b className="text-gray-700">{modelCount}</b> · Волн: <b className="text-gray-700">{filtered.length}</b>
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-xl border border-gray-200"><LoadingBlock /></div>
      ) : grouped.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200">
          <EmptyState
            title={waves.length === 0 ? 'Волн пока нет' : 'Ничего не найдено'}
            description={waves.length === 0 ? 'Создайте волну закупки для модели робота' : 'Измените поиск или фильтр статуса'}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((project) => {
            const projectCollapsed = !!collapsedProjects[project.key]
            const projectWaves = project.models.reduce((sum, m) => sum + m.waves.length, 0)
            const projectSets = project.models.reduce(
              (sum, m) => sum + m.waves.reduce((s, w) => s + (w.isSupplementary ? 0 : w.instancesCount), 0),
              0,
            )
            return (
              <div key={project.key} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <button
                  type="button"
                  className="w-full flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3.5 bg-gray-50/70 hover:bg-gray-50 text-left"
                  onClick={() => setCollapsedProjects((prev) => ({ ...prev, [project.key]: !prev[project.key] }))}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {projectCollapsed ? <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />}
                    <FolderKanban className="w-5 h-5 text-blue-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-gray-400 uppercase">Проект</p>
                      <p className="font-semibold text-gray-900 truncate">{project.label}</p>
                    </div>
                  </div>
                  <span className="text-xs text-gray-500">
                    Версий: <b className="text-gray-700">{project.models.length}</b> · Волн: <b className="text-gray-700">{projectWaves}</b> · Экземпляров: <b className="text-gray-700">{projectSets}</b>
                  </span>
                </button>

                {!projectCollapsed && project.models.map((model) => {
                  const modelKey = `${project.key}:${model.key}`
                  const modelCollapsed = !!collapsedModels[modelKey]
                  const modelSets = model.waves.reduce((sum, w) => sum + (w.isSupplementary ? 0 : w.instancesCount), 0)
                  return (
                    <div key={modelKey} className="border-t border-gray-100">
                      <button
                        type="button"
                        className="w-full flex flex-wrap items-center justify-between gap-2 pl-8 pr-4 sm:pr-5 py-2.5 bg-white hover:bg-gray-50 text-left"
                        onClick={() => setCollapsedModels((prev) => ({ ...prev, [modelKey]: !prev[modelKey] }))}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {modelCollapsed ? <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />}
                          <Boxes className="w-4 h-4 text-indigo-500 shrink-0" />
                          <p className="text-sm font-medium text-gray-800 truncate">
                            <span className="text-[11px] text-gray-400 uppercase mr-1.5">Версия</span>{model.label}
                          </p>
                        </div>
                        <span className="text-xs text-gray-500">
                          Волн: <b className="text-gray-700">{model.waves.length}</b> · Экземпляров: <b className="text-gray-700">{modelSets}</b>
                        </span>
                      </button>

                      {!modelCollapsed && (
                        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-gray-50/30 border-t border-gray-100">
                          {model.waves.map((w) => {
                            const st = statusOf(WAVE_STATUSES, w.status)
                            const expanded = !!expandedWaves[w.id]
                            const quotes = w.quotations || []
                            const orders = w.purchaseOrders || []
                            return (
                              <div key={w.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex flex-col">
                                <div className="flex items-start justify-between gap-2 mb-3">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-lg bg-cyan-50 flex items-center justify-center shrink-0">
                                      <WavesIcon className="w-5 h-5 text-cyan-600" />
                                    </div>
                                    <div>
                                      <p className="font-semibold text-gray-900 flex items-center gap-1.5 flex-wrap">
                                        Волна №{w.waveNumber}
                                        {w.isSupplementary && (
                                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">
                                            дополнительная
                                          </span>
                                        )}
                                      </p>
                                      <p className="text-xs text-gray-500">{w.model ? `${modelCode(w.model)} · ${w.model.name}` : 'Версия не указана'}</p>
                                    </div>
                                  </div>
                                  <StatusBadge label={st.label} className={st.className} />
                                </div>

                                <p className="text-sm text-gray-600 mb-2">
                                  {w.isSupplementary ? 'Комплектов в доп. закупке:' : 'Экземпляров в волне:'}{' '}
                                  <span className="font-semibold text-gray-900">{w.instancesCount}</span>
                                </p>
                                {!w.isSupplementary && (w.instances || []).length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 mb-3">
                                    {(w.instances || []).map((instance) => (
                                      <span key={instance.id} className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-gray-50 border border-gray-200 text-gray-600" title={instance.serial}>
                                        {instance.serial}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500 mb-4">
                                  <button
                                    type="button"
                                    onClick={() => toggleWave(w.id)}
                                    className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 hover:underline font-medium"
                                    title="Показать КП и заказы волны"
                                  >
                                    <FileText className="w-3.5 h-3.5" /> КП: {quotes.length}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleWave(w.id)}
                                    className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 hover:underline font-medium"
                                    title="Показать КП и заказы волны"
                                  >
                                    <ShoppingCart className="w-3.5 h-3.5" /> Заказы: {orders.length}
                                  </button>
                                </div>

                                <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-3 mt-auto">
                                  <button
                                    type="button"
                                    onClick={() => toggleWave(w.id)}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                                  >
                                    {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                    {expanded ? 'Свернуть' : 'Раскрыть КП и заказы'}
                                  </button>
                                  <div className="flex items-center gap-1">
                                    <button type="button" onClick={() => openEdit(w)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Редактировать"><Pencil className="w-4 h-4" /></button>
                                    <button
                                      type="button"
                                      onClick={() => { if (window.confirm(`Удалить волну №${w.waveNumber}?`)) deleteMutation.mutate(w.id) }}
                                      className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                                      title="Удалить"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                {expanded && (
                                  <div className="mt-4 pt-4 border-t border-gray-100 space-y-4">
                                    <div>
                                      <div className="flex items-center justify-between gap-2 mb-2">
                                        <p className="text-xs font-semibold uppercase text-gray-500">КП волны ({quotes.length})</p>
                                      </div>
                                      {quotes.length === 0 ? (
                                        <p className="text-xs text-gray-400">Коммерческих предложений по волне нет</p>
                                      ) : (
                                        <div className="space-y-1.5">
                                          {quotes.map((q) => {
                                            const qst = statusOf(QUOTATION_STATUSES, q.status)
                                            return (
                                              <Link
                                                key={q.id}
                                                to={`/quotations/${q.id}`}
                                                className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 px-2.5 py-2 hover:bg-blue-50/60 transition-colors"
                                              >
                                                <div className="min-w-0">
                                                  <p className="text-xs font-medium text-blue-700 truncate">{q.quotationNumber}</p>
                                                  <p className="text-[11px] text-gray-500 truncate">
                                                    {q.supplier?.name || 'производитель не указан'}
                                                    {q.totalAmount != null
                                                      ? ` · ${formatMoney(convertToRub(Number(q.totalAmount), q.currency || 'RUB', q.currencyRate), 'RUB')}`
                                                      : ''}
                                                    {q.totalAmount != null && q.currency && q.currency !== 'RUB'
                                                      ? ` (${formatMoney(q.totalAmount, q.currency)})`
                                                      : ''}
                                                  </p>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                  <StatusBadge label={qst.label} className={qst.className} />
                                                  <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
                                                </div>
                                              </Link>
                                            )
                                          })}
                                        </div>
                                      )}
                                    </div>

                                    <div>
                                      <div className="flex items-center justify-between gap-2 mb-2">
                                        <p className="text-xs font-semibold uppercase text-gray-500">Заказы волны ({orders.length})</p>
                                        {orders.length > 0 && (
                                          <Link
                                            to={`/purchase-orders?waveId=${w.id}`}
                                            className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline"
                                          >
                                            Открыть в разделе заказов <ExternalLink className="w-3 h-3" />
                                          </Link>
                                        )}
                                      </div>
                                      {orders.length === 0 ? (
                                        <p className="text-xs text-gray-400">Заказов по волне нет</p>
                                      ) : (
                                        <div className="space-y-1.5">
                                          {orders.map((o) => {
                                            const ost = statusOf(PROCUREMENT_STATUSES, o.procurementStatus)
                                            const orderBatches = o.batches || []
                                            return (
                                              <div key={o.id} className="rounded-lg border border-gray-200 overflow-hidden">
                                                <Link
                                                  to={`/purchase-orders?waveId=${w.id}&orderId=${o.id}`}
                                                  className="flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-blue-50/60 transition-colors"
                                                >
                                                  <div className="min-w-0">
                                                    <p className="text-xs font-medium text-blue-700 truncate">{o.orderNumber}</p>
                                                    <p className="text-[11px] text-gray-500 truncate">
                                                      {o.supplier?.name || 'производитель не указан'}
                                                      {o.totalAmount != null
                                                        ? ` · ${formatMoney(convertToRub(Number(o.totalAmount), o.currency || 'RUB', o.quotation?.currencyRate), 'RUB')}`
                                                        : ''}
                                                      {o.totalAmount != null && o.currency && o.currency !== 'RUB'
                                                        ? ` (${formatMoney(o.totalAmount, o.currency)})`
                                                        : ''}
                                                    </p>
                                                  </div>
                                                  <div className="flex items-center gap-1.5 shrink-0">
                                                    <StatusBadge label={ost.label} className={ost.className} />
                                                    <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
                                                  </div>
                                                </Link>
                                                {orderBatches.length > 0 && (
                                                  <div className="border-t border-gray-100 bg-gray-50/70 px-2.5 py-2 space-y-1.5">
                                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                                                      Поставляемые партии ({orderBatches.length})
                                                    </p>
                                                    {orderBatches.map((b) => {
                                                      const bst = statusOf(BATCH_STATUSES, b.status)
                                                      const batchItems = b.items || []
                                                      return (
                                                        <div key={b.id} className="rounded border border-gray-200 bg-white px-2 py-1.5">
                                                          <div className="flex items-center justify-between gap-2">
                                                            <span className="text-[11px] font-medium text-gray-800">
                                                              Поставка №{b.batchNumber}
                                                              {b.batchDate ? ` · ${formatDate(b.batchDate)}` : ''}
                                                              {b.agent?.name ? ` · ${b.agent.name}` : ''}
                                                            </span>
                                                            <StatusBadge label={bst.label} className={bst.className} />
                                                          </div>
                                                          <p className="text-[10px] text-gray-500 mt-0.5">
                                                            Позиций: {batchItems.length}
                                                            {b.trackingNumber ? ` · трек: ${b.trackingNumber}` : ''}
                                                          </p>
                                                          {batchItems.length > 0 && (
                                                            <div className="mt-1 space-y-0.5">
                                                              {batchItems.map((item) => (
                                                                <p key={item.id} className="text-[10px] text-gray-600 leading-snug">
                                                                  {item.decimalNumber || '—'} — {item.name || '—'}: {item.quantityExpected} шт.
                                                                </p>
                                                              ))}
                                                            </div>
                                                          )}
                                                        </div>
                                                      )
                                                    })}
                                                  </div>
                                                )}
                                              </div>
                                            )
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Редактировать волну' : 'Новая волна закупки'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBox message={error} />
          {!editing ? (
            <FormField label="Версия модели" required>
              <select className={inputCls} value={form.modelId} onChange={(e) => setForm({ ...form, modelId: e.target.value })}>
                <option value="">— выберите версию —</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>{modelLabel(m)} ({m.project?.code || m.project?.name})</option>
                ))}
              </select>
            </FormField>
          ) : (
            <p className="text-sm text-gray-500">Версия: <span className="text-gray-800 font-medium">{editing.model ? modelLabel(editing.model) : '—'}</span></p>
          )}
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Номер волны" required>
              <input type="number" min={1} className={inputCls} value={form.waveNumber} disabled={!!editing} onChange={(e) => setForm({ ...form, waveNumber: Number(e.target.value) })} />
            </FormField>
            <FormField label={form.isSupplementary ? 'Комплектов в доп. закупке' : 'Количество экземпляров'} required>
              <input type="number" min={1} className={inputCls} value={form.instancesCount} onChange={(e) => setForm({ ...form, instancesCount: Number(e.target.value) })} />
            </FormField>
          </div>
          <p className="text-xs text-gray-500">
            {form.isSupplementary
              ? 'Дополнительная волна не увеличивает число экземпляров версии и используется для добора новых или изменённых элементов.'
              : 'В одной волне закупается вся партия экземпляров версии. При создании волны экземпляры с порядковыми и серийными номерами создаются автоматически; при изменении количества состав волны корректируется.'}
          </p>
          <FormField label="Статус">
            <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {toOptions(WAVE_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </FormField>
          <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 accent-blue-600"
              checked={form.isSupplementary}
              onChange={(e) => setForm({ ...form, isSupplementary: e.target.checked })}
            />
            <span>
              Дополнительная волна
              <span className="block text-xs text-gray-500">
                Не увеличивает общее число комплектов модели; используется для добора новых или изменённых элементов.
              </span>
            </span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setModalOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>
    </Layout>
  )
}
