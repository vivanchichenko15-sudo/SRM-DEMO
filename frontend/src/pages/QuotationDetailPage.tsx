import { ChangeEvent, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Paperclip,
  Upload,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  History,
  Lock,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react'
import Layout from '../components/Layout'
import QuoteImportModal, { isSpreadsheetQuoteFile } from '../components/QuoteImportModal'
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
import { modelLabel } from '../services/modelCode'
import {
  QUOTATION_STATUSES,
  DECISION_TYPES,
  PROCUREMENT_METHODS,
  statusOf,
  formatDate,
  formatMoney,
  toOptions,
} from '../services/labels'
import { downloadProcurementFile } from '../services/download'
import { hasFixedQuotationRate, quotationCurrencyRate } from '../services/currency'
import type { CurrencyRates, PartListDetail, PartListLine, ProcurementFile, Quotation, QuotationItem } from '../types'

const today = () => new Date().toISOString().slice(0, 10)

const QUOTATION_ITEM_COLUMNS: { key: string; label: string; numeric?: boolean }[] = [
  { key: 'index', label: '№', numeric: true },
  { key: 'decimalNumber', label: 'ID элемента' },
  { key: 'revision', label: 'Ревизия' },
  { key: 'name', label: 'Наименование' },
  { key: 'quantity', label: 'Кол-во', numeric: true },
  { key: 'unitCost', label: 'Цена в КП за единицу' },
  { key: 'extended', label: 'Цена в КП итого' },
  { key: 'remarks', label: 'Примечание' },
  { key: 'match', label: 'Сопоставление' },
]

const COMPARISON_COLUMNS: { key: string; label: string; numeric?: boolean }[] = [
  { key: 'index', label: '№', numeric: true },
  { key: 'decimalNumber', label: 'ID элемента' },
  { key: 'name', label: 'Наименование' },
  { key: 'revision', label: 'Ревизия Part List' },
  { key: 'totalQty', label: 'Итого кол-во', numeric: true },
  { key: 'kpQty', label: 'Кол-во в КП', numeric: true },
  { key: 'unitCost', label: 'Цена в КП за единицу' },
  { key: 'extended', label: 'Цена в КП итого' },
  { key: 'status', label: 'Статус строки' },
]

function matchedForLine(line: { id: string; decimalNumber: string }, items: QuotationItem[] | undefined) {
  const list = items || []
  return (
    list.find((item) => item.partListLineId === line.id) ||
    list.find((item) => item.decimalNumber && item.decimalNumber.toLowerCase() === line.decimalNumber.toLowerCase())
  )
}

function itemExtendedTotal(item: QuotationItem | null | undefined) {
  if (!item) return null
  if (item.extendedTotal != null) return Number(item.extendedTotal)
  if (item.unitCost != null && item.quantity != null) return Number(item.unitCost) * Number(item.quantity)
  return null
}

export default function QuotationDetailPage() {
  const { id } = useParams<{ id: string }>()
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [decisionOpen, setDecisionOpen] = useState(false)
  const [decisionForm, setDecisionForm] = useState({
    selectedQuotationId: '',
    decisionType: 'personal',
    procurementMethod: '',
    basis: '',
    nmcdAmount: '',
    protocolNumber: '',
    protocolDate: '',
    decisionDate: '',
    approvedAmount: '',
    comment: '',
  })
  const [itemsFullscreen, setItemsFullscreen] = useState(false)
  const [itemsFilters, setItemsFilters] = useState<Record<string, ColumnFilter>>({})
  const [itemsSort, setItemsSort] = useState<ColumnSort | null>(null)
  const [compareFullscreen, setCompareFullscreen] = useState(false)
  const [compareFilters, setCompareFilters] = useState<Record<string, ColumnFilter>>({})
  const [compareSort, setCompareSort] = useState<ColumnSort | null>(null)

  const { data: quotation, isLoading, error: loadError } = useQuery({
    queryKey: ['quotation', id],
    queryFn: async () => (await api.get<Quotation & { locked?: boolean }>(`/api/quotations/${id}`)).data,
    enabled: !!id,
  })
  const locked = Boolean(quotation?.locked)

  const { data: currencyData } = useQuery({
    queryKey: ['currency-rates'],
    queryFn: async () => (await api.get<CurrencyRates>('/api/currencies/rates')).data,
  })
  const rates = currencyData?.rates || { RUB: 1, USD: 80, EUR: 95, CNY: 12 }
  const quoteRate = quotation ? quotationCurrencyRate(quotation, rates) : 1
  const rateIsFixed = quotation ? hasFixedQuotationRate(quotation) : false
  const convertQuoteAmount = (amount: number) => amount * quoteRate

  const partListId = quotation?.partList?.id
  const { data: partList } = useQuery({
    queryKey: ['part-list', partListId],
    queryFn: async () => (await api.get<PartListDetail>(`/api/part-lists/${partListId}`)).data,
    enabled: !!partListId,
  })

  const project = quotation?.partList?.project || quotation?.wave?.model?.project
  const model = quotation?.partList?.model || quotation?.wave?.model

  const itemCellValue = (item: QuotationItem, index: number, key: string): string => {
    const linkedLineId = item.partListLineId || item.partListLine?.id
    const extended = itemExtendedTotal(item)
    switch (key) {
      case 'index':
        return String(index + 1)
      case 'decimalNumber':
        return item.decimalNumber || item.partListLine?.decimalNumber || ''
      case 'revision':
        return item.revision || ''
      case 'name':
        return item.name || item.partListLine?.name || ''
      case 'quantity':
        return item.quantity != null ? String(item.quantity) : ''
      case 'unitCost':
        return item.unitCost != null ? String(convertQuoteAmount(Number(item.unitCost))) : ''
      case 'extended':
        return extended != null ? String(convertQuoteAmount(extended)) : ''
      case 'remarks':
        return item.remarks || ''
      case 'match':
        return linkedLineId ? 'есть в Part List' : 'без привязки'
      default:
        return ''
    }
  }
  const itemRows = useMemo(
    () => (quotation?.items || []).map((item, index) => ({ item, index })),
    [quotation],
  )
  const itemColumnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of QUOTATION_ITEM_COLUMNS) {
      map[col.key] = itemRows.map(({ item, index }) => itemCellValue(item, index, col.key))
    }
    return map
  }, [itemRows, quotation, rates])
  const itemFilteredRows = useMemo(() => {
    let rows = itemRows.filter(({ item, index }) =>
      Object.entries(itemsFilters).every(([key, filter]) =>
        matchesColumnFilter(itemCellValue(item, index, key), filter),
      ),
    )
    if (itemsSort) {
      rows = [...rows].sort(
        (a, b) =>
          compareTableValues(
            itemCellValue(a.item, a.index, itemsSort.key),
            itemCellValue(b.item, b.index, itemsSort.key),
          ) * (itemsSort.direction === 'desc' ? -1 : 1),
      )
    }
    return rows
  }, [itemRows, itemsFilters, itemsSort, quotation, rates])

  const comparisonCellValue = (line: PartListLine, index: number, key: string): string => {
    const totalQty = line.totalQuantity ?? line.quantity
    const item = matchedForLine(line, quotation?.items)
    const qtyDiff = !!item && item.quantity != null && item.quantity !== totalQty
    const extended = itemExtendedTotal(item)
    switch (key) {
      case 'index':
        return String(index + 1)
      case 'decimalNumber':
        return line.decimalNumber || ''
      case 'name':
        return line.name || ''
      case 'revision':
        return line.revision || ''
      case 'totalQty':
        return String(totalQty)
      case 'kpQty':
        return item?.quantity != null ? String(item.quantity) : ''
      case 'unitCost':
        if (!item) return 'нет в КП'
        return item.unitCost != null ? String(convertQuoteAmount(Number(item.unitCost))) : 'цена не указана'
      case 'extended':
        if (!item) return 'нет в КП'
        return extended != null ? String(convertQuoteAmount(extended)) : 'итого не указано'
      case 'status':
        return !item ? 'нет в КП' : qtyDiff ? 'расхождение кол-ва' : 'сопоставлено'
      default:
        return ''
    }
  }
  const comparisonRows = useMemo(
    () => (partList?.lines || []).map((line, index) => ({ line, index })),
    [partList],
  )
  const comparisonColumnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of COMPARISON_COLUMNS) {
      map[col.key] = comparisonRows.map(({ line, index }) => comparisonCellValue(line, index, col.key))
    }
    return map
  }, [comparisonRows, partList, quotation, rates])
  const comparisonFilteredRows = useMemo(() => {
    let rows = comparisonRows.filter(({ line, index }) =>
      Object.entries(compareFilters).every(([key, filter]) =>
        matchesColumnFilter(comparisonCellValue(line, index, key), filter),
      ),
    )
    if (compareSort) {
      rows = [...rows].sort(
        (a, b) =>
          compareTableValues(
            comparisonCellValue(a.line, a.index, compareSort.key),
            comparisonCellValue(b.line, b.index, compareSort.key),
          ) * (compareSort.direction === 'desc' ? -1 : 1),
      )
    }
    return rows
  }, [comparisonRows, compareFilters, compareSort, partList, quotation, rates])

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['quotation', id] })
    qc.invalidateQueries({ queryKey: ['quotations'] })
    qc.invalidateQueries({ queryKey: ['part-lists'] })
    qc.invalidateQueries({ queryKey: ['part-list-workflow', partListId] })
    qc.invalidateQueries({ queryKey: ['contracts'] })
    if (partListId) qc.invalidateQueries({ queryKey: ['part-list', partListId] })
  }

  const openDecisionModal = () => {
    if (!partList || !quotation) return
    setDecisionForm({
      selectedQuotationId: quotation.id,
      decisionType: quotation.decisionType || 'personal',
      procurementMethod: quotation.procurementMethod || '',
      basis: partList.decision?.basis || '',
      nmcdAmount: partList.decision?.nmcdAmount != null ? String(partList.decision.nmcdAmount) : '',
      protocolNumber: partList.decision?.protocolNumber || '',
      protocolDate: partList.decision?.protocolDate ? String(partList.decision.protocolDate).slice(0, 10) : '',
      decisionDate: partList.decision?.decisionDate ? String(partList.decision.decisionDate).slice(0, 10) : today(),
      approvedAmount: partList.decision?.approvedAmount != null ? String(partList.decision.approvedAmount) : '',
      comment: partList.decision?.comment || '',
    })
    setError(null)
    setDecisionOpen(true)
  }

  const decisionMutation = useMutation({
    mutationFn: async () => {
      if (!quotation) throw new Error('КП не найдено')
      const isWinner = partList?.decision?.selectedQuotationId === quotation.id
      if (!isWinner) {
        const res = await api.put(`/api/quotations/${quotation.id}`, {
          decisionType: decisionForm.decisionType,
          procurementMethod: decisionForm.procurementMethod || null,
        })
        return { mode: 'params' as const, data: res.data }
      }
      if (!partListId) throw new Error('Part List не найден')
      const res = await api.put(`/api/part-lists/${partListId}/decision`, {
        selectedQuotationId: quotation.id,
        decisionType: decisionForm.decisionType,
        procurementMethod: decisionForm.procurementMethod || undefined,
        basis: decisionForm.basis.trim() || undefined,
        nmcdAmount: decisionForm.nmcdAmount !== '' ? Number(decisionForm.nmcdAmount) : undefined,
        currency: 'RUB',
        protocolNumber: decisionForm.protocolNumber.trim() || undefined,
        protocolDate: decisionForm.protocolDate || undefined,
        decisionDate: decisionForm.decisionDate || undefined,
        approvedAmount: decisionForm.approvedAmount !== '' ? Number(decisionForm.approvedAmount) : undefined,
        comment: decisionForm.comment.trim() || undefined,
      })
      return { mode: 'decision' as const, data: res.data }
    },
    onSuccess: (result) => {
      setDecisionOpen(false)
      setError(null)
      setNotice(
        result?.mode === 'params'
          ? 'Параметры решения КП сохранены'
          : 'Решение КК/УЛ сохранено, КП согласовано',
      )
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const statusMutation = useMutation({
    mutationFn: async (status: string) => api.put(`/api/quotations/${id}`, { status }),
    onSuccess: () => {
      setError(null)
      setNotice('Статус КП обновлён')
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const uploadFileMutation = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      await api.post(`/api/quotations/${id}/files?kind=quotation`, fd)
    },
    onSuccess: () => {
      setError(null)
      setNotice('Файл прикреплён к КП')
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteFileMutation = useMutation({
    mutationFn: async (fileId: string) => api.delete(`/api/procurement/files/${fileId}`),
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const importMutation = useMutation({
    mutationFn: async (payload: { file: File; mapping: Record<string, number | null>; skipUnmatched: boolean }) => {
      const fd = new FormData()
      fd.append('file', payload.file)
      fd.append('mapping', JSON.stringify(payload.mapping))
      fd.append('skipUnmatched', String(payload.skipUnmatched))
      const res = await api.post(`/api/quotations/${id}/import-items`, fd)
      return res.data as { imported: number; skipped: number; totalRows: number; totalAmount: number }
    },
    onSuccess: (data) => {
      setImportFile(null)
      setImportError(null)
      setError(null)
      setNotice(
        `Импортировано позиций: ${data.imported}${data.skipped > 0 ? `, пропущено лишних строк: ${data.skipped}` : ''}. Лист сравнения обновлён.`,
      )
      invalidate()
    },
    onError: (err) => setImportError(getErrorMessage(err)),
  })

  const onFileInput = (e: ChangeEvent<HTMLInputElement>, callback: (file: File) => void) => {
    const file = e.target.files?.[0]
    if (file) callback(file)
    e.target.value = ''
  }

  const acceptFile = (file: File) => {
    if (isSpreadsheetQuoteFile(file)) {
      setImportError(null)
      setImportFile(file)
      return
    }
    uploadFileMutation.mutate(file)
  }

  const compareStats = useMemo(() => {
    const lines = partList?.lines || []
    if (!quotation) return { total: 0, matched: 0, missing: 0, noPrice: 0, qtyDiff: 0 }
    let matched = 0
    let noPrice = 0
    let qtyDiff = 0
    for (const line of lines) {
      const item = matchedForLine(line, quotation.items)
      if (!item) continue
      matched++
      if (item.unitCost == null && item.extendedTotal == null) noPrice++
      if (item.quantity != null && item.quantity !== (line.totalQuantity ?? line.quantity)) qtyDiff++
    }
    return { total: lines.length, matched, missing: lines.length - matched, noPrice, qtyDiff }
  }, [partList, quotation])

  if (isLoading) {
    return (
      <Layout>
        <LoadingBlock text="Загрузка КП..." />
      </Layout>
    )
  }

  if (loadError || !quotation) {
    return (
      <Layout>
        <ErrorBox message={getErrorMessage(loadError) || 'КП не найдено'} />
        <Link to="/quotations" className={`${btnSecondary} mt-4 inline-flex`}><ArrowLeft className="w-4 h-4" /> К списку КП</Link>
      </Layout>
    )
  }

  const st = statusOf(QUOTATION_STATUSES, quotation.status)
  const files = quotation.files || []
  const items = quotation.items || []

  return (
    <Layout>
      <div className="mb-4">
        <Link to="/quotations" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-blue-600">
          <ArrowLeft className="w-4 h-4" /> Коммерческие предложения
        </Link>
      </div>

      <PageHeader
        title={`КП ${quotation.quotationNumber}`}
        subtitle={`${quotation.supplier?.name || 'Производитель не указан'} · от ${formatDate(quotation.quotationDate)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge label={st.label} className={st.className} />
            {(quotation.decisionType || quotation.procurementMethod) && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs border ${
                  quotation.decisionType === 'collegial'
                    ? 'bg-purple-50 text-purple-700 border-purple-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
                title="Параметры решения КП"
              >
                {quotation.decisionType === 'collegial'
                  ? 'Решение КК'
                  : quotation.decisionType === 'personal'
                    ? 'Решение УЛ'
                    : ''}
                {quotation.decisionType && quotation.procurementMethod ? ' · ' : ''}
                {quotation.procurementMethod
                  ? statusOf(PROCUREMENT_METHODS, quotation.procurementMethod).label
                  : ''}
              </span>
            )}
            {locked && (
              <span className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2 py-1 rounded">
                <Lock className="w-3.5 h-3.5" /> Заблокировано
              </span>
            )}
            {partList && (
              <button
                className={btnSecondary}
                onClick={openDecisionModal}
                title={`Решение КК/УЛ по Part List ${partList.number}`}
              >
                <CheckCircle2 className="w-4 h-4" /> Решение КК/УЛ
              </button>
            )}
            <select
              className="px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white disabled:bg-gray-100 disabled:text-gray-400"
              value={quotation.status}
              disabled={locked || statusMutation.isPending}
              onChange={(e) => statusMutation.mutate(e.target.value)}
              title={locked ? 'КП заблокировано после принятия/отклонения или создания заказа' : 'Статус согласования КП'}
            >
              {toOptions(QUOTATION_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <button className={btnSecondary} onClick={() => setVersionsOpen(true)} title="История версий КП">
              <History className="w-4 h-4" /> Версии
            </button>
          </div>
        }
      />
      {locked && (
        <p className="mb-4 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          КП зафиксировано в версии после принятия/отклонения или создания заказа. Изменение позиций, сумм и статуса недоступно.
        </p>
      )}

      {(error || notice) && (
        <div className="mb-4 space-y-2">
          {error && <ErrorBox message={error} />}
          {notice && (
            <div className="px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
        <div className="xl:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-4">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Иерархия</p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="px-2 py-1 rounded bg-gray-100 text-gray-700">
                Проект: <b>{project ? `${project.code} — ${project.name}` : 'не указан'}</b>
              </span>
              <span className="text-gray-400">→</span>
              <span className="px-2 py-1 rounded bg-gray-100 text-gray-700">
                Версия: <b>{model ? modelLabel(model) : 'не указана'}</b>
              </span>
              {quotation.partList && (
                <>
                  <span className="text-gray-400">→</span>
                  <Link
                    to={`/procurement/${quotation.partList.id}`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100"
                  >
                    Part List {quotation.partList.number} <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </>
              )}
              {!quotation.partList && quotation.quoteRequest && (
                <span className="px-2 py-1 rounded bg-gray-100 text-gray-700">Рассылка {quotation.quoteRequest.number}</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div className="border border-gray-200 rounded-lg p-3">
              <p className="text-xs text-gray-500">Сумма КП</p>
              <p className="font-semibold text-gray-900 mt-1">
                {quotation.totalAmount != null && quotation.currency !== 'RUB'
                  ? formatMoney(convertQuoteAmount(Number(quotation.totalAmount)), 'RUB')
                  : formatMoney(quotation.totalAmount, quotation.currency)}
              </p>
              {quotation.totalAmount != null && quotation.currency !== 'RUB' && (
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {formatMoney(quotation.totalAmount, quotation.currency)}
                </p>
              )}
            </div>
            <div className="border border-gray-200 rounded-lg p-3">
              <p className="text-xs text-gray-500">Валюта</p>
              <p className="font-semibold text-gray-900 mt-1">{quotation.currency || 'RUB'}</p>
              {quotation.currency !== 'RUB' && (
                <p className="text-[11px] text-gray-500 mt-0.5">
                  1 {quotation.currency} = {quoteRate.toLocaleString('ru-RU', { maximumFractionDigits: 4 })} ₽ · {rateIsFixed ? 'курс зафиксирован при создании КП' : 'текущий курс'}
                </p>
              )}
            </div>
            <div className="border border-gray-200 rounded-lg p-3">
              <p className="text-xs text-gray-500">Lead time</p>
              <p className="font-semibold text-gray-900 mt-1">{quotation.deliveryDays != null ? `${quotation.deliveryDays} дн.` : '—'}</p>
            </div>
            <div className="border border-gray-200 rounded-lg p-3">
              <p className="text-xs text-gray-500">Действует до</p>
              <p className="font-semibold text-gray-900 mt-1">{quotation.validUntil ? formatDate(quotation.validUntil) : '—'}</p>
            </div>
          </div>

          <div className="text-sm text-gray-600">
            <span className="text-xs font-semibold text-gray-500 uppercase mr-2">Комментарий</span>
            {quotation.notes ? <span className="whitespace-pre-wrap">{quotation.notes}</span> : <span className="text-gray-400">не заполнен</span>}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-gray-900">Файлы КП</p>
            {!locked && (
              <label className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Загрузить файл
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(e) => onFileInput(e, acceptFile)}
                />
              </label>
            )}
          </div>
          <p className="text-[11px] text-gray-500">
            Excel/CSV открывает окно сопоставления полей, лишние строки удаляются, после чего обновляется лист сравнения. PDF/скан просто прикрепляется к КП.
          </p>
          {files.length === 0 ? (
            <p className="text-xs text-gray-400">Файлов нет</p>
          ) : (
            <div className="space-y-1">
              {files.map((file: ProcurementFile) => (
                <div key={file.id} className="flex items-center justify-between gap-2 text-xs bg-gray-50 border border-gray-200 rounded px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => downloadProcurementFile(file).catch((e) => setError(getErrorMessage(e)))}
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline text-left min-w-0"
                    title={file.originalName}
                  >
                    <Paperclip className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{file.originalName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { if (window.confirm(`Удалить файл ${file.originalName}?`)) deleteFileMutation.mutate(file.id) }}
                    className="text-gray-400 hover:text-red-600"
                    title="Удалить файл"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={itemsFullscreen ? 'fixed inset-0 z-[80] bg-white p-5 flex flex-col overflow-hidden' : 'bg-white rounded-xl shadow-sm border border-gray-200 p-5 mb-6'}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 shrink-0">
          <div>
            <h3 className="font-semibold text-gray-900">Позиции КП</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Загружено позиций: <b>{items.length}</b>. Показаны ревизия, количество, цена и сумма.
            </p>
          </div>
          {quotation.totalAmount != null && (
            <div className="text-right">
              <p className="text-xs text-gray-500">Итого по КП</p>
              <p className="text-sm font-semibold text-gray-900">
                {quotation.currency !== 'RUB'
                  ? formatMoney(convertQuoteAmount(Number(quotation.totalAmount)), 'RUB')
                  : formatMoney(quotation.totalAmount, quotation.currency)}
              </p>
              {quotation.currency !== 'RUB' && (
                <p className="text-[11px] text-gray-500">{formatMoney(quotation.totalAmount, quotation.currency)}</p>
              )}
            </div>
          )}
        </div>
        {items.length === 0 ? (
          <EmptyState title="Позиций пока нет" description="Загрузите файл Excel/CSV КП и выберите сопоставление полей" />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 shrink-0">
              <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                <span>
                  Показано: <b className="text-gray-700">{itemFilteredRows.length}</b> из {items.length}
                </span>
                {(Object.keys(itemsFilters).length > 0 || itemsSort) && (
                  <button
                    type="button"
                    onClick={() => { setItemsFilters({}); setItemsSort(null) }}
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                  >
                    <X className="w-3 h-3" /> Сбросить фильтры и сортировку
                  </button>
                )}
                {itemsSort && (
                  <span>
                    Сортировка: {QUOTATION_ITEM_COLUMNS.find((c) => c.key === itemsSort.key)?.label || itemsSort.key}{' '}
                    {itemsSort.direction === 'asc' ? 'А > Я' : 'Я > А'}
                  </span>
                )}
              </div>
              <button
                type="button"
                className={`${btnSecondary} px-2.5 py-1.5 text-xs`}
                onClick={() => setItemsFullscreen((v) => !v)}
              >
                {itemsFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                {itemsFullscreen ? 'Свернуть таблицу' : 'Развернуть таблицу'}
              </button>
            </div>
            <div className={`overflow-auto border border-gray-200 rounded-lg ${itemsFullscreen ? 'flex-1 min-h-0' : ''}`}>
              <table className="w-full text-xs min-w-[900px]">
                <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                  <tr>
                    {QUOTATION_ITEM_COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        className={`px-2 py-2 whitespace-nowrap ${col.numeric ? 'text-right' : 'text-left'}`}
                      >
                        <div className={`flex items-center gap-1 ${col.numeric ? 'justify-end' : ''}`}>
                          <span>{col.label}</span>
                          <ColumnFilterMenu
                            label={col.label}
                            values={itemColumnValues[col.key] || []}
                            filter={itemsFilters[col.key]}
                            numeric={col.numeric}
                            sortDirection={itemsSort?.key === col.key ? itemsSort.direction : null}
                            onSort={(direction) => setItemsSort({ key: col.key, direction })}
                            onChange={(filter) =>
                              setItemsFilters((prev) => {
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {itemFilteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={QUOTATION_ITEM_COLUMNS.length} className="px-4 py-6 text-center text-sm text-gray-500">
                        Нет строк по заданным фильтрам
                      </td>
                    </tr>
                  ) : (
                    itemFilteredRows.map(({ item, index }) => {
                      const linkedLineId = item.partListLineId || item.partListLine?.id
                      const extended = itemExtendedTotal(item)
                      return (
                        <tr key={item.id} className="align-top">
                          <td className="px-2 py-2 text-gray-500">{index + 1}</td>
                          <td className="px-2 py-2 font-mono text-gray-700">{item.decimalNumber || item.partListLine?.decimalNumber || '—'}</td>
                          <td className="px-2 py-2 text-gray-600">{item.revision || '—'}</td>
                          <td className="px-2 py-2 text-gray-800">{item.name || item.partListLine?.name || '—'}</td>
                          <td className="px-2 py-2 text-right text-gray-700">{item.quantity ?? '—'}</td>
                          <td className="px-2 py-2 text-right text-gray-900">
                            {item.unitCost != null
                              ? <span className="font-semibold">{formatMoney(convertQuoteAmount(Number(item.unitCost)), 'RUB')}</span>
                              : <span className="text-amber-600">не указана</span>}
                            {item.unitCost != null && quotation.currency !== 'RUB' && (
                              <div className="text-[10px] text-gray-500">{formatMoney(item.unitCost, quotation.currency)} / ед.</div>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right text-gray-900">
                            {extended != null
                              ? <span className="font-semibold">{formatMoney(convertQuoteAmount(extended), 'RUB')}</span>
                              : <span className="text-amber-600">не указана</span>}
                            {extended != null && quotation.currency !== 'RUB' && (
                              <div className="text-[10px] text-gray-500">{formatMoney(extended, quotation.currency)}</div>
                            )}
                          </td>
                          <td className="px-2 py-2 text-gray-500">{item.remarks || '—'}</td>
                          <td className="px-2 py-2">
                            {linkedLineId ? (
                              <span className="inline-flex items-center gap-1 text-green-700"><CheckCircle2 className="w-3.5 h-3.5" /> есть в Part List</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-gray-400"><AlertCircle className="w-3.5 h-3.5" /> без привязки</span>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {partList && (
        <div className={compareFullscreen ? 'fixed inset-0 z-[80] bg-white p-5 flex flex-col overflow-hidden' : 'bg-white rounded-xl shadow-sm border border-gray-200 p-5'}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 shrink-0">
            <div>
              <h3 className="font-semibold text-gray-900">Лист сравнения Part List и КП</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Part List {partList.number}: строк {compareStats.total}, сопоставлено {compareStats.matched}, нет в КП {compareStats.missing}
                {compareStats.noPrice > 0 ? `, без цены ${compareStats.noPrice}` : ''}
                {compareStats.qtyDiff > 0 ? `, расхождение количества ${compareStats.qtyDiff}` : ''}.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Link to={`/procurement/${partList.id}`} className={`${btnSecondary} text-xs`}>
                <FileSpreadsheet className="w-4 h-4" /> Открыть Part List
              </Link>
              <button
                type="button"
                className={`${btnSecondary} px-2.5 py-1.5 text-xs`}
                onClick={() => setCompareFullscreen((v) => !v)}
              >
                {compareFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                {compareFullscreen ? 'Свернуть таблицу' : 'Развернуть таблицу'}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 mb-2 shrink-0">
            <span>
              Показано: <b className="text-gray-700">{comparisonFilteredRows.length}</b> из {comparisonRows.length}
            </span>
            {(Object.keys(compareFilters).length > 0 || compareSort) && (
              <button
                type="button"
                onClick={() => { setCompareFilters({}); setCompareSort(null) }}
                className="inline-flex items-center gap-1 text-blue-600 hover:underline"
              >
                <X className="w-3 h-3" /> Сбросить фильтры и сортировку
              </button>
            )}
            {compareSort && (
              <span>
                Сортировка: {COMPARISON_COLUMNS.find((c) => c.key === compareSort.key)?.label || compareSort.key}{' '}
                {compareSort.direction === 'asc' ? 'А > Я' : 'Я > А'}
              </span>
            )}
          </div>
          <div className={`overflow-auto border border-gray-200 rounded-lg ${compareFullscreen ? 'flex-1 min-h-0' : ''}`}>
            <table className="w-full text-xs min-w-[920px]">
              <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                <tr>
                  {COMPARISON_COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className={`px-2 py-2 whitespace-nowrap ${col.numeric ? 'text-right' : 'text-left'}`}
                    >
                      <div className={`flex items-center gap-1 ${col.numeric ? 'justify-end' : ''}`}>
                        <span>{col.label}</span>
                        <ColumnFilterMenu
                          label={col.label}
                          values={comparisonColumnValues[col.key] || []}
                          filter={compareFilters[col.key]}
                          numeric={col.numeric}
                          sortDirection={compareSort?.key === col.key ? compareSort.direction : null}
                          onSort={(direction) => setCompareSort({ key: col.key, direction })}
                          onChange={(filter) =>
                            setCompareFilters((prev) => {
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
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {comparisonFilteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={COMPARISON_COLUMNS.length} className="px-4 py-6 text-center text-sm text-gray-500">
                      Нет строк по заданным фильтрам
                    </td>
                  </tr>
                ) : (
                  comparisonFilteredRows.map(({ line, index }) => {
                    const totalQty = line.totalQuantity ?? line.quantity
                    const item = matchedForLine(line, quotation.items)
                    const qtyDiff = !!item && item.quantity != null && item.quantity !== totalQty
                    const extended = itemExtendedTotal(item)
                    return (
                      <tr key={line.id} className={!item ? 'bg-red-50/40' : qtyDiff ? 'bg-amber-50/40' : ''}>
                        <td className="px-2 py-2 text-gray-500">{index + 1}</td>
                        <td className="px-2 py-2 font-mono text-gray-700">{line.decimalNumber}</td>
                        <td className="px-2 py-2 text-gray-800">{line.name}</td>
                        <td className="px-2 py-2 text-gray-600">{line.revision || '—'}</td>
                        <td className="px-2 py-2 text-right text-gray-700">{totalQty}</td>
                        <td className="px-2 py-2 text-right text-gray-700">
                          {item ? (item.quantity ?? '—') : <span className="text-red-600">—</span>}
                          {qtyDiff && <span className="ml-1 text-amber-600">≠</span>}
                        </td>
                        <td className="px-2 py-2 text-right text-gray-900">
                          {!item ? (
                            <span className="text-red-600">нет в КП</span>
                          ) : item.unitCost != null ? (
                            <>
                              <span className="font-semibold">{formatMoney(convertQuoteAmount(Number(item.unitCost)), 'RUB')}</span>
                              {quotation.currency !== 'RUB' && (
                                <div className="text-[10px] text-gray-500">{formatMoney(item.unitCost, quotation.currency)} / ед.</div>
                              )}
                            </>
                          ) : (
                            <span className="text-amber-600">цена не указана</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right text-gray-900">
                          {!item ? (
                            <span className="text-red-600">—</span>
                          ) : extended != null ? (
                            <>
                              <span className="font-semibold">{formatMoney(convertQuoteAmount(extended), 'RUB')}</span>
                              {quotation.currency !== 'RUB' && (
                                <div className="text-[10px] text-gray-500">{formatMoney(extended, quotation.currency)}</div>
                              )}
                            </>
                          ) : (
                            <span className="text-amber-600">итого не указано</span>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          {!item ? (
                            <span className="text-red-600">нет в КП</span>
                          ) : qtyDiff ? (
                            <span className="text-amber-700">расхождение кол-ва</span>
                          ) : (
                            <span className="text-green-700">сопоставлено</span>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {partList && (
        <Modal open={decisionOpen} title="Решение КК/УЛ" onClose={() => setDecisionOpen(false)} wide>
          <div className="space-y-4">
            <ErrorBox message={error} />
            <p className="text-xs text-gray-500">
              На один Part List выбирается одно КП. Заказ в закупку можно создать только после фиксации решения.
            </p>
            <FormField label="КП производителя">
              <div className={`${inputCls} bg-gray-50 text-gray-700`}>
                {quotation.quotationNumber} · {quotation.supplier?.name || '—'} · {formatMoney(quotation.totalAmount, quotation.currency)}
              </div>
            </FormField>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Тип решения" required>
                <select
                  className={inputCls}
                  value={decisionForm.decisionType}
                  onChange={(e) => setDecisionForm({ ...decisionForm, decisionType: e.target.value })}
                >
                  {toOptions(DECISION_TYPES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </FormField>
              <FormField label="Способ закупки">
                <select
                  className={inputCls}
                  value={decisionForm.procurementMethod}
                  onChange={(e) => setDecisionForm({ ...decisionForm, procurementMethod: e.target.value })}
                >
                  <option value="">— не указан —</option>
                  {toOptions(PROCUREMENT_METHODS).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </FormField>
              <FormField label="НМЦД, ₽">
                <input type="number" min={0} className={inputCls} value={decisionForm.nmcdAmount} onChange={(e) => setDecisionForm({ ...decisionForm, nmcdAmount: e.target.value })} />
              </FormField>
              <FormField label="Согласованная сумма, ₽">
                <input type="number" min={0} className={inputCls} value={decisionForm.approvedAmount} onChange={(e) => setDecisionForm({ ...decisionForm, approvedAmount: e.target.value })} />
              </FormField>
              <FormField label="Номер протокола">
                <input className={inputCls} value={decisionForm.protocolNumber} onChange={(e) => setDecisionForm({ ...decisionForm, protocolNumber: e.target.value })} />
              </FormField>
              <FormField label="Дата протокола">
                <input type="date" className={inputCls} value={decisionForm.protocolDate} onChange={(e) => setDecisionForm({ ...decisionForm, protocolDate: e.target.value })} />
              </FormField>
              <FormField label="Дата решения">
                <input type="date" className={inputCls} value={decisionForm.decisionDate} onChange={(e) => setDecisionForm({ ...decisionForm, decisionDate: e.target.value })} />
              </FormField>
            </div>
            <FormField label="Основание решения">
              <textarea className={inputCls} rows={2} value={decisionForm.basis} onChange={(e) => setDecisionForm({ ...decisionForm, basis: e.target.value })} placeholder="Конкурентная закупка, единственный производитель, адресный запрос..." />
            </FormField>
            <FormField label="Комментарий">
              <textarea className={inputCls} rows={2} value={decisionForm.comment} onChange={(e) => setDecisionForm({ ...decisionForm, comment: e.target.value })} />
            </FormField>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={() => setDecisionOpen(false)}>Отмена</button>
              <button
                type="button"
                className={btnPrimary}
                disabled={decisionMutation.isPending}
                onClick={() => decisionMutation.mutate()}
              >
                {decisionMutation.isPending ? 'Сохранение...' : 'Сохранить решение'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      <DocumentVersionsModal
        title={`Версии КП ${quotation.quotationNumber}`}
        url={`/api/quotations/${id}/versions`}
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
      />

      <QuoteImportModal
        open={!!importFile}
        file={importFile}
        title={`Импорт позиций в КП ${quotation.quotationNumber}`}
        confirmLabel="Импортировать и обновить сравнение"
        onClose={() => { setImportFile(null); setImportError(null) }}
        pending={importMutation.isPending}
        error={importError}
        onConfirm={({ mapping, skipUnmatched }) => {
          if (!importFile) return
          importMutation.mutate({ file: importFile, mapping, skipUnmatched })
        }}
      />
    </Layout>
  )
}
