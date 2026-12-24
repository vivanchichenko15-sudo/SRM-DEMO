import { FormEvent, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, Pencil, Search, ChevronDown, ChevronRight, FolderKanban, Boxes, Eye } from 'lucide-react'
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
import { modelLabel as formatModelLabel, modelCode } from '../services/modelCode'
import {
  QUOTATION_STATUSES,
  DECISION_TYPES,
  PROCUREMENT_METHODS,
  statusOf,
  formatDate,
  formatMoney,
  toOptions,
} from '../services/labels'
import { hasFixedQuotationRate, quotationCurrencyRate } from '../services/currency'
import type { CurrencyRates, Quotation, Supplier, Wave } from '../types'

const today = () => new Date().toISOString().slice(0, 10)

const emptyForm = {
  supplierId: '',
  waveId: '',
  quotationNumber: '',
  quotationDate: today(),
  validUntil: '',
  totalAmount: '',
  currency: 'RUB',
  deliveryDays: '',
  status: 'received',
  decisionType: '',
  procurementMethod: '',
  notes: '',
}

const projectOf = (q: Quotation) => q.partList?.project || q.wave?.model?.project

const modelOf = (q: Quotation) => q.partList?.model || q.wave?.model

export default function QuotationsPage() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({})
  const [collapsedModels, setCollapsedModels] = useState<Record<string, boolean>>({})
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Quotation | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState<string | null>(null)

  const { data: quotations = [], isLoading, error: loadError } = useQuery({
    queryKey: ['quotations'],
    queryFn: async () => (await api.get<Quotation[]>('/api/quotations')).data,
  })
  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => (await api.get<Supplier[]>('/api/suppliers')).data,
  })
  const { data: waves = [] } = useQuery({
    queryKey: ['waves'],
    queryFn: async () => (await api.get<Wave[]>('/api/waves')).data,
  })
  const { data: currencyData } = useQuery({
    queryKey: ['currency-rates'],
    queryFn: async () => (await api.get<CurrencyRates>('/api/currencies/rates')).data,
  })
  const rates = currencyData?.rates || { RUB: 1, USD: 80, EUR: 95, CNY: 12 }
  const convertAmount = (amount: number, from: string, to: string) =>
    (amount * (rates[from] || 1)) / (rates[to] || 1)
  const formCurrencyRate = form.currency === 'RUB'
    ? 1
    : editing && editing.currency === form.currency
      ? quotationCurrencyRate(editing, rates)
      : rates[form.currency] ?? 1
  const formRateIsFixed = !!editing && editing.currency === form.currency && hasFixedQuotationRate(editing)
  const formRateNote = formCurrencyRate === 1
    ? ''
    : formRateIsFixed
      ? ' (зафиксирован при создании КП)'
      : !editing
        ? ' (будет зафиксирован при создании КП)'
        : editing.currency !== form.currency
          ? ' (будет зафиксирован при сохранении)'
          : ''

  const handleCurrencyChange = (newCurrency: string) => {
    setForm((prev) => {
      const amount = prev.totalAmount.trim() !== '' ? Number(prev.totalAmount) : NaN
      let totalAmount = prev.totalAmount
      if (Number.isFinite(amount) && prev.currency !== newCurrency) {
        totalAmount = String(Math.round(convertAmount(amount, prev.currency, newCurrency) * 100) / 100)
      }
      return { ...prev, currency: newCurrency, totalAmount }
    })
  }

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['quotations'] })
    qc.invalidateQueries({ queryKey: ['part-list'] })
    qc.invalidateQueries({ queryKey: ['part-list-workflow'] })
    qc.invalidateQueries({ queryKey: ['part-lists'] })
    qc.invalidateQueries({ queryKey: ['contracts'] })
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        supplierId: form.supplierId,
        waveId: form.waveId || undefined,
        quotationNumber: form.quotationNumber.trim(),
        quotationDate: form.quotationDate,
        validUntil: form.validUntil || undefined,
        totalAmount: form.totalAmount !== '' ? Number(form.totalAmount) : undefined,
        currency: form.currency.trim() || 'RUB',
        deliveryDays: form.deliveryDays !== '' ? Number(form.deliveryDays) : undefined,
        status: form.status,
        decisionType: form.decisionType || null,
        procurementMethod: form.procurementMethod || null,
        notes: form.notes.trim() || undefined,
      }
      if (editing) return api.put(`/api/quotations/${editing.id}`, payload)
      return api.post('/api/quotations', payload)
    },
    onSuccess: () => { setModalOpen(false); setEditing(null); setForm(emptyForm); setError(null); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/quotations/${id}`),
    onSuccess: invalidate,
    onError: (err) => setError(getErrorMessage(err)),
  })

  const openCreate = () => {
    setEditing(null)
    setForm({ ...emptyForm, supplierId: suppliers[0]?.id || '' })
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (q: Quotation) => {
    setEditing(q)
    setError(null)
    setForm({
      supplierId: q.supplierId,
      waveId: q.waveId || '',
      quotationNumber: q.quotationNumber,
      quotationDate: q.quotationDate.slice(0, 10),
      validUntil: q.validUntil ? q.validUntil.slice(0, 10) : '',
      totalAmount: q.totalAmount != null ? String(q.totalAmount) : '',
      currency: q.currency || 'RUB',
      deliveryDays: q.deliveryDays != null ? String(q.deliveryDays) : '',
      status: q.status,
      decisionType: q.decisionType || '',
      procurementMethod: q.procurementMethod || '',
      notes: q.notes || '',
    })
    setModalOpen(true)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!form.supplierId || !form.quotationNumber.trim() || !form.quotationDate) {
      setError('Укажите производителя, номер и дату КП')
      return
    }
    saveMutation.mutate()
  }

  const filtered = useMemo(() => quotations.filter((q) => {
    const project = projectOf(q)
    const model = modelOf(q)
    const text = [
      q.quotationNumber,
      q.supplier?.name || '',
      q.notes || '',
      q.partList?.number || '',
      q.quoteRequest?.number || '',
      project?.name || '',
      project?.code || '',
      model?.name || '',
      modelCode(model),
    ].join(' ').toLowerCase()
    const okSearch = text.includes(search.toLowerCase())
    const okStatus = !statusFilter || q.status === statusFilter
    return okSearch && okStatus
  }), [quotations, search, statusFilter])

  const grouped = useMemo(() => {
    const projectMap = new Map<string, {
      key: string
      label: string
      models: Map<string, { key: string; label: string; quotations: Quotation[] }>
    }>()
    for (const q of filtered) {
      const project = projectOf(q)
      const model = modelOf(q)
      const projectKey = project?.id || 'no-project'
      const projectLabel = project ? `${project.code} — ${project.name}` : 'Без проекта'
      if (!projectMap.has(projectKey)) projectMap.set(projectKey, { key: projectKey, label: projectLabel, models: new Map() })
      const projectEntry = projectMap.get(projectKey)!
      const modelKey = model?.id || 'no-model'
      const versionLabel = model ? formatModelLabel(model) : 'Без версии'
      if (!projectEntry.models.has(modelKey)) projectEntry.models.set(modelKey, { key: modelKey, label: versionLabel, quotations: [] })
      projectEntry.models.get(modelKey)!.quotations.push(q)
    }
    return Array.from(projectMap.values()).map((project) => ({
      ...project,
      models: Array.from(project.models.values()),
    }))
  }, [filtered])

  const modelCount = grouped.reduce((sum, project) => sum + project.models.length, 0)

  return (
    <Layout>
      <PageHeader
        title="Коммерческие предложения"
        subtitle="КП производителей с группировкой по проектам и моделям"
        actions={<button className={btnPrimary} onClick={openCreate} disabled={suppliers.length === 0}><Plus className="w-4 h-4" /> Добавить КП</button>}
      />

      {suppliers.length === 0 && !isLoading && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          Сначала добавьте хотя бы одного производителя в разделе «Производители».
        </div>
      )}
      {(loadError || error) && <ErrorBox message={error || getErrorMessage(loadError)} />}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input className={`${inputCls} pl-9`} placeholder="Поиск по номеру, производителю, проекту или модели..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={`${inputCls} sm:w-52`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">Все статусы</option>
          {toOptions(QUOTATION_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      {!isLoading && filtered.length > 0 && (
        <div className="mb-3 text-xs text-gray-500">
          Проектов: <b className="text-gray-700">{grouped.length}</b> · Моделей: <b className="text-gray-700">{modelCount}</b> · КП: <b className="text-gray-700">{filtered.length}</b>
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <LoadingBlock />
        </div>
      ) : grouped.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <EmptyState title="КП пока нет" description="Добавьте коммерческое предложение от производителя" />
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((project) => {
            const projectCollapsed = !!collapsedProjects[project.key]
            const projectQuotes = project.models.reduce((sum, m) => sum + m.quotations.length, 0)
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
                    Моделей: <b className="text-gray-700">{project.models.length}</b> · КП: <b className="text-gray-700">{projectQuotes}</b>
                  </span>
                </button>

                {!projectCollapsed && project.models.map((model) => {
                  const modelKey = `${project.key}:${model.key}`
                  const modelCollapsed = !!collapsedModels[modelKey]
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
                        <span className="text-xs text-gray-500">КП: <b className="text-gray-700">{model.quotations.length}</b></span>
                      </button>

                      {!modelCollapsed && (
                        <div className="overflow-x-auto border-t border-gray-100">
                          <table className="w-full text-sm min-w-[880px]">
                            <thead className="bg-gray-50/50 text-gray-500 text-[11px] uppercase">
                              <tr>
                                <th className="px-5 py-2.5 text-left">Номер</th>
                                <th className="px-3 py-2.5 text-left">Производитель</th>
                                <th className="px-3 py-2.5 text-left">Part List / волна</th>
                                <th className="px-3 py-2.5 text-left">Дата</th>
                                <th className="px-3 py-2.5 text-right">Сумма</th>
                                <th className="px-3 py-2.5 text-right">Lead time, дн.</th>
                                <th className="px-3 py-2.5 text-left">Статус</th>
                                <th className="px-5 py-2.5 text-right">Действия</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {model.quotations.map((q) => {
                                const st = statusOf(QUOTATION_STATUSES, q.status)
                                const qRate = quotationCurrencyRate(q, rates)
                                const qRateFixed = hasFixedQuotationRate(q)
                                const decisionTypeShort = q.decisionType === 'collegial'
                                  ? 'КК'
                                  : q.decisionType === 'personal'
                                    ? 'УЛ'
                                    : ''
                                const decisionTypeTitle = q.decisionType
                                  ? statusOf(DECISION_TYPES, q.decisionType).label
                                  : ''
                                const decisionMethodLabel = q.procurementMethod
                                  ? statusOf(PROCUREMENT_METHODS, q.procurementMethod).label
                                  : ''
                                return (
                                  <tr key={q.id} className="hover:bg-gray-50">
                                    <td className="px-5 py-3 font-medium">
                                      <Link to={`/quotations/${q.id}`} className="text-blue-700 hover:underline">{q.quotationNumber}</Link>
                                      {(decisionTypeShort || decisionMethodLabel) && (
                                        <div className="mt-1 flex flex-wrap items-center gap-1">
                                          {decisionTypeShort && (
                                            <span
                                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                                q.decisionType === 'collegial'
                                                  ? 'bg-purple-50 text-purple-700'
                                                  : 'bg-blue-50 text-blue-700'
                                              }`}
                                              title={decisionTypeTitle}
                                            >
                                              {decisionTypeShort}
                                            </span>
                                          )}
                                          {decisionMethodLabel && (
                                            <span
                                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-medium"
                                              title="Способ закупки"
                                            >
                                              {decisionMethodLabel}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-3 py-3 text-gray-700">{q.supplier?.name || '—'}</td>
                                    <td className="px-3 py-3 text-gray-600">
                                      {q.partList
                                        ? `Part List ${q.partList.number}`
                                        : q.wave
                                          ? `Волна №${q.wave.waveNumber}`
                                          : '—'}
                                    </td>
                                    <td className="px-3 py-3 text-gray-600">{formatDate(q.quotationDate)}</td>
                                    <td className="px-3 py-3 text-right text-gray-800 font-medium">
                                      {q.totalAmount != null && q.currency !== 'RUB'
                                        ? formatMoney(Number(q.totalAmount) * qRate, 'RUB')
                                        : formatMoney(q.totalAmount, q.currency)}
                                      {q.totalAmount != null && q.currency !== 'RUB' && (
                                        <p className="text-[11px] font-normal text-gray-500">
                                          {formatMoney(q.totalAmount, q.currency)} · 1 {q.currency} = {qRate.toLocaleString('ru-RU', { maximumFractionDigits: 4 })} ₽{qRateFixed ? ' (зафиксирован)' : ''}
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-3 py-3 text-right text-gray-600">{q.deliveryDays ?? '—'}</td>
                                    <td className="px-3 py-3"><StatusBadge label={st.label} className={st.className} /></td>
                                    <td className="px-5 py-3">
                                      <div className="flex justify-end gap-1">
                                        <Link to={`/quotations/${q.id}`} className="p-2 text-gray-500 hover:text-blue-700 hover:bg-blue-50 rounded" title="Открыть КП">
                                          <Eye className="w-4 h-4" />
                                        </Link>
                                        <button onClick={() => openEdit(q)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Редактировать"><Pencil className="w-4 h-4" /></button>
                                        <button
                                          onClick={() => { if (window.confirm(`Удалить КП ${q.quotationNumber}?`)) deleteMutation.mutate(q.id) }}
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

      <Modal open={modalOpen} title={editing ? 'Редактировать КП' : 'Новое коммерческое предложение'} onClose={() => setModalOpen(false)} wide>
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBox message={error} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Производитель" required>
              <select className={inputCls} value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
                <option value="">— выберите производителя —</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </FormField>
            <FormField label="Волна закупки">
              <select className={inputCls} value={form.waveId} onChange={(e) => setForm({ ...form, waveId: e.target.value })}>
                <option value="">Без привязки</option>
                {waves.map((w) => (
                  <option key={w.id} value={w.id}>№{w.waveNumber} · {w.model ? formatModelLabel(w.model) : ''}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Номер КП" required>
              <input className={inputCls} value={form.quotationNumber} onChange={(e) => setForm({ ...form, quotationNumber: e.target.value })} placeholder="КП-2026-001" />
            </FormField>
            <FormField label="Дата КП" required>
              <input type="date" className={inputCls} value={form.quotationDate} onChange={(e) => setForm({ ...form, quotationDate: e.target.value })} />
            </FormField>
            <FormField label="Действует до">
              <input type="date" className={inputCls} value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} />
            </FormField>
            <FormField label="Статус">
              <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {toOptions(QUOTATION_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Тип решения">
              <select className={inputCls} value={form.decisionType} onChange={(e) => setForm({ ...form, decisionType: e.target.value })}>
                <option value="">— не выбран —</option>
                {toOptions(DECISION_TYPES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Способ закупки">
              <select className={inputCls} value={form.procurementMethod} onChange={(e) => setForm({ ...form, procurementMethod: e.target.value })}>
                <option value="">— не указан —</option>
                {toOptions(PROCUREMENT_METHODS).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label={`Сумма (если указана в КП), ${form.currency}`}>
              <input type="number" min={0} step="0.01" className={inputCls} value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: e.target.value })} />
              <div className="mt-1 text-[11px] text-gray-500">
                {form.totalAmount.trim() !== '' && Number.isFinite(Number(form.totalAmount)) ? (
                  form.currency === 'RUB' ? (
                    <>Сумма в рублях: <b>{formatMoney(Number(form.totalAmount), 'RUB')}</b></>
                  ) : (
                    <>≈ <b>{formatMoney(Number(form.totalAmount) * formCurrencyRate, 'RUB')}</b> по курсу 1 {form.currency} = {formCurrencyRate.toLocaleString('ru-RU', { maximumFractionDigits: 4 })} ₽{formRateNote}</>
                  )
                ) : (
                  <>Курсы системы: 1 USD = {rates.USD ?? 1} ₽ · 1 EUR = {rates.EUR ?? 1} ₽ · 1 CNY = {rates.CNY ?? 1} ₽. Курс фиксируется в момент создания КП.</>
                )}
              </div>
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Валюта">
                <select className={inputCls} value={form.currency} onChange={(e) => handleCurrencyChange(e.target.value)}>
                  <option value="RUB">RUB</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="CNY">CNY</option>
                </select>
              </FormField>
              <FormField label="Lead time, дн.">
                <input type="number" min={0} className={inputCls} value={form.deliveryDays} onChange={(e) => setForm({ ...form, deliveryDays: e.target.value })} />
              </FormField>
            </div>
          </div>
          <FormField label="Заметки">
            <textarea className={inputCls} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setModalOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>
    </Layout>
  )
}
