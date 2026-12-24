import { ChangeEvent, FormEvent, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  Upload,
  Download,
  FileText,
  ClipboardList,
  Send,
  CheckCircle2,
  XCircle,
  ShoppingCart,
  ListTree,
  Paperclip,
  ExternalLink,
  RefreshCw,
  Maximize2,
  Minimize2,
  X,
  History,
  Lock,
} from 'lucide-react'
import Layout from '../components/Layout'
import QuoteImportModal, { isSpreadsheetQuoteFile } from '../components/QuoteImportModal'
import ContractPanel from '../components/ContractPanel'
import RfqDocumentVersionsModal from '../components/RfqDocumentVersionsModal'
import DocumentVersionsModal from '../components/DocumentVersionsModal'
import { ProcurementWorkflowBar, ProcurementWorkflowModal } from '../components/ProcurementWorkflow'
import type { ProcurementWorkflowData, WorkflowAction } from '../components/ProcurementWorkflow'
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
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../components/ui'
import { api, getErrorMessage } from '../services/api'
import { modelLabel } from '../services/modelCode'
import {
  PART_LIST_STATUSES,
  WAVE_STATUSES,
  QUOTATION_STATUSES,
  RFQ_STATUSES,
  RFQ_RECIPIENT_STATUSES,
  DECISION_TYPES,
  PROCUREMENT_METHODS,
  PART_LIST_TYPE_LABELS,
  BATCH_STATUSES,
  BATCH_ITEM_STATUSES,
  statusOf,
  formatDate,
  formatDateTime,
  formatMoney,
  formatWeight,
  toOptions,
} from '../services/labels'
import { downloadPartListExport, downloadProcurementFile } from '../services/download'
import { hasFixedQuotationRate, quotationCurrencyRate } from '../services/currency'
import type {
  CurrencyRates,
  Model,
  Node as SpecNode,
  PartListDetail,
  PartListLine,
  ProcurementFile,
  ProjectDetail,
  PurchaseOrder,
  Quotation,
  QuoteRequest,
  Supplier,
  Subnode,
} from '../types'

const today = () => new Date().toISOString().slice(0, 10)
const round4 = (value: number) => Math.round(value * 10000) / 10000
const ceilQty = (value: number) => Math.max(1, Math.ceil(value - 1e-9))

interface SpecPickLine {
  sourceType: string
  sourceId: string
  sourcePath: string
  decimalNumber: string
  name: string
  revision?: string
  itemType?: string
  material?: string
  finish?: string
  quantity: number
}

interface SpecPickRow {
  key: string
  kindLabel: string
  depth: number
  basePerOne: number
  type: string
  line: SpecPickLine
  groupItemKeys?: string[]
}

interface QuoteItemRow {
  partListLineId: string
  decimalNumber: string
  revision: string
  name: string
  quantity: number
  unitCost: string
  remarks: string
}

const SPEC_PICK_COLUMNS: { key: string; label: string; numeric?: boolean }[] = [
  { key: 'kind', label: 'Тип строки' },
  { key: 'decimalNumber', label: 'ID элемента' },
  { key: 'name', label: 'Наименование' },
  { key: 'revision', label: 'Ревизия' },
  { key: 'itemType', label: 'Тип элемента' },
  { key: 'basePerOne', label: 'На 1 компл.', numeric: true },
  { key: 'quantity', label: 'Кол-во', numeric: true },
  { key: 'totalQuantity', label: 'Итого кол-во', numeric: true },
  { key: 'sourcePath', label: 'Источник' },
]

const PART_LIST_LINE_COLUMNS: { key: string; label: string; numeric?: boolean }[] = [
  { key: 'index', label: '№', numeric: true },
  { key: 'decimalNumber', label: 'ID элемента' },
  { key: 'name', label: 'Наименование' },
  { key: 'revision', label: 'Ревизия' },
  { key: 'itemType', label: 'Тип' },
  { key: 'quantity', label: 'Кол-во', numeric: true },
  { key: 'safetyFactor', label: 'Коэффициент запаса', numeric: true },
  { key: 'totalQuantity', label: 'Итого кол-во', numeric: true },
  { key: 'unitMass', label: 'Вес ед., кг', numeric: true },
  { key: 'weight', label: 'Вес, кг', numeric: true },
  { key: 'comment', label: 'Комментарий' },
  { key: 'selectedQuotation', label: 'Выбранное КП' },
]

const QUOTE_ITEM_COLUMNS: { key: string; label: string; numeric?: boolean }[] = [
  { key: 'partListLine', label: 'Строка Part List' },
  { key: 'decimalNumber', label: 'ID элемента' },
  { key: 'revision', label: 'Ревизия' },
  { key: 'name', label: 'Наименование' },
  { key: 'quantity', label: 'Кол-во', numeric: true },
  { key: 'unitCost', label: 'Цена в КП за единицу', numeric: true },
  { key: 'extended', label: 'Цена в КП итого', numeric: true },
  { key: 'remarks', label: 'Примечание' },
]

const partListLineCellValue = (line: PartListLine, index: number, key: string): string => {
  switch (key) {
    case 'index':
      return String(index + 1)
    case 'decimalNumber':
      return line.decimalNumber || ''
    case 'name':
      return line.name || ''
    case 'revision':
      return line.revision || ''
    case 'itemType':
      return line.itemType || ''
    case 'quantity':
      return String(line.quantity ?? '')
    case 'safetyFactor':
      return String(Number(line.safetyFactor ?? 1) > 0 ? Number(line.safetyFactor ?? 1) : 1)
    case 'totalQuantity':
      return String(line.totalQuantity ?? line.quantity ?? '')
    case 'unitMass':
      return line.unitMass !== null && line.unitMass !== undefined ? String(line.unitMass) : ''
    case 'weight':
      return line.weight !== null && line.weight !== undefined ? String(line.weight) : ''
    case 'comment':
      return line.comment || ''
    case 'selectedQuotation':
      return line.selectedQuotation
        ? `${line.selectedQuotation.supplier?.name || ''} · ${line.selectedQuotation.quotationNumber}`
        : ''
    default:
      return ''
  }
}

const quoteItemCellValue = (row: QuoteItemRow, lines: PartListLine[], key: string): string => {
  switch (key) {
    case 'partListLine': {
      const line = lines.find((item) => item.id === row.partListLineId)
      return line ? `${line.decimalNumber} — ${line.name}` : ''
    }
    case 'decimalNumber':
      return row.decimalNumber || ''
    case 'revision':
      return row.revision || ''
    case 'name':
      return row.name || ''
    case 'quantity':
      return String(row.quantity ?? '')
    case 'unitCost':
      return row.unitCost
    case 'extended':
      return row.unitCost !== '' && !Number.isNaN(Number(row.unitCost))
        ? String(Number(row.unitCost) * (Number(row.quantity) || 0))
        : ''
    case 'remarks':
      return row.remarks || ''
    default:
      return ''
  }
}

function InlineNumberCell({
  value,
  integer,
  title,
  onCommit,
}: {
  value: number
  integer?: boolean
  title?: string
  onCommit: (value: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  const [focused, setFocused] = useState(false)
  const current = focused ? draft : String(value)
  const commit = () => {
    setFocused(false)
    const parsed = Number(draft.replace(',', '.'))
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDraft(String(value))
      return
    }
    const normalized = integer ? Math.max(1, Math.round(parsed)) : Math.max(0.1, parsed)
    if (normalized !== value) onCommit(normalized)
    else setDraft(String(value))
  }
  return (
    <input
      type="number"
      min={integer ? 1 : 0.1}
      step={integer ? 1 : 0.1}
      title={title}
      value={current}
      onFocus={() => { setFocused(true); setDraft(String(value)) }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(String(value)); (e.target as HTMLInputElement).blur() } }}
      className="w-20 px-1.5 py-1 border border-gray-300 rounded text-xs text-right focus:ring-1 focus:ring-blue-500 focus:border-transparent bg-white"
    />
  )
}

export default function PartListDetailPage() {
  const { id } = useParams<{ id: string }>()
  const qc = useQueryClient()
  const navigate = useNavigate()

  const [tab, setTab] = useState<'lines' | 'rfq' | 'quotes' | 'contract' | 'orders'>('lines')
  const [notice, setNotice] = useState<string | null>(null)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [workflowOpen, setWorkflowOpen] = useState(false)
  const [decisionOpen, setDecisionOpen] = useState(false)
  const [decisionForm, setDecisionForm] = useState({
    selectedQuotationId: '',
    decisionType: 'personal',
    procurementMethod: '',
    basis: '',
    nmcdAmount: '',
    protocolNumber: '',
    protocolDate: '',
    decisionDate: today(),
    approvedAmount: '',
    comment: '',
  })

  const [addLinesOpen, setAddLinesOpen] = useState(false)
  const [selection, setSelection] = useState<Record<string, SpecPickLine>>({})
  const [specFilters, setSpecFilters] = useState<Record<string, ColumnFilter>>({})
  const [specSort, setSpecSort] = useState<ColumnSort | null>(null)
  const [specFullscreen, setSpecFullscreen] = useState(false)
  const [linesFilters, setLinesFilters] = useState<Record<string, ColumnFilter>>({})
  const [linesSort, setLinesSort] = useState<ColumnSort | null>(null)
  const [linesFullscreen, setLinesFullscreen] = useState(false)
  const [compareFilters, setCompareFilters] = useState<Record<string, ColumnFilter>>({})
  const [compareSort, setCompareSort] = useState<ColumnSort | null>(null)
  const [compareFullscreen, setCompareFullscreen] = useState(false)
  const [typeFactors, setTypeFactors] = useState<Record<string, number>>({})
  const [lineModalOpen, setLineModalOpen] = useState(false)
  const [editingLine, setEditingLine] = useState<PartListLine | null>(null)
  const [lineForm, setLineForm] = useState({ quantity: 1, safetyFactor: 1, totalQuantity: 1, comment: '' })
  const [recipientAction, setRecipientAction] = useState<{ recipientId: string; supplierName: string; status: 'received' | 'declined' } | null>(null)
  const [recipientComment, setRecipientComment] = useState('')

  const [metaOpen, setMetaOpen] = useState(false)
  const [metaForm, setMetaForm] = useState({ number: '', batchSize: 1, deadline: '', notes: '', status: 'draft', waveId: '' })

  const [rfqOpen, setRfqOpen] = useState(false)
  const [rfqForm, setRfqForm] = useState<{ supplierIds: string[]; deadline: string; notes: string; file: File | null }>({
    supplierIds: [],
    deadline: '',
    notes: '',
    file: null,
  })

  const [quoteOpen, setQuoteOpen] = useState(false)
  const [editingQuote, setEditingQuote] = useState<Quotation | null>(null)
  const [quoteForm, setQuoteForm] = useState({
    supplierId: '',
    quoteRequestId: '',
    quotationNumber: '',
    quotationDate: today(),
    validUntil: '',
    currency: 'RUB',
    deliveryDays: '',
    totalAmount: '',
    status: 'received',
    notes: '',
    fillItems: true,
    file: null as File | null,
    fileMapping: null as Record<string, number | null> | null,
    skipUnmatched: true,
  })

  const [importTarget, setImportTarget] = useState<{ quotation: Quotation | null; file: File } | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [compareOnlyDiff, setCompareOnlyDiff] = useState(false)

  const [quoteItemsFor, setQuoteItemsFor] = useState<Quotation | null>(null)
  const [quoteItemRows, setQuoteItemRows] = useState<QuoteItemRow[]>([])
  const [quoteItemsError, setQuoteItemsError] = useState<string | null>(null)
  const [quoteItemsFullscreen, setQuoteItemsFullscreen] = useState(false)
  const [quoteItemsFilters, setQuoteItemsFilters] = useState<Record<string, ColumnFilter>>({})
  const [quoteItemsSort, setQuoteItemsSort] = useState<ColumnSort | null>(null)
  const [docHistory, setDocHistory] = useState<{
    requestId: string
    requestNumber: string
    versionId?: string
    mode: 'table' | 'compare'
  } | null>(null)

  const [error, setError] = useState<string | null>(null)

  const { data: partList, isLoading, error: loadError } = useQuery({
    queryKey: ['part-list', id],
    queryFn: async () => (await api.get<PartListDetail>(`/api/part-lists/${id}`)).data,
    enabled: !!id,
  })
  const locked = Boolean((partList as (PartListDetail & { locked?: boolean }) | undefined)?.locked)

  const { data: workflow } = useQuery({
    queryKey: ['part-list-workflow', id],
    queryFn: async () => (await api.get<ProcurementWorkflowData>(`/api/part-lists/${id}/workflow`)).data,
    enabled: !!id,
  })

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => (await api.get<Supplier[]>('/api/suppliers')).data,
  })

  const { data: currencyData } = useQuery({
    queryKey: ['currency-rates'],
    queryFn: async () => (await api.get<CurrencyRates>('/api/currencies/rates')).data,
  })
  const rates = currencyData?.rates || { RUB: 1, USD: 80, EUR: 95, CNY: 12 }
  const convertAmount = (amount: number, from: string, to: string) => {
    const rub = amount * (rates[from] || 1)
    return rub / (rates[to] || 1)
  }

  const lineRows = useMemo(
    () => (partList?.lines || []).map((line, index) => ({ line, index })),
    [partList],
  )
  const lineColumnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of PART_LIST_LINE_COLUMNS) {
      map[col.key] = lineRows.map(({ line, index }) => partListLineCellValue(line, index, col.key))
    }
    return map
  }, [lineRows])
  const lineFilteredRows = useMemo(() => {
    let rows = lineRows.filter(({ line, index }) =>
      Object.entries(linesFilters).every(([key, filter]) =>
        matchesColumnFilter(partListLineCellValue(line, index, key), filter),
      ),
    )
    if (linesSort) {
      rows = [...rows].sort(
        (a, b) =>
          compareTableValues(
            partListLineCellValue(a.line, a.index, linesSort.key),
            partListLineCellValue(b.line, b.index, linesSort.key),
          ) * (linesSort.direction === 'desc' ? -1 : 1),
      )
    }
    return rows
  }, [lineRows, linesFilters, linesSort])

  const getCompareCellValue = (line: PartListLine, index: number, key: string): string => {
    if (key === 'index') return String(index + 1)
    if (key === 'decimalNumber') return line.decimalNumber || ''
    if (key === 'name') return line.name || ''
    if (key === 'totalQty') return String(line.totalQuantity ?? line.quantity ?? '')
    if (key === 'selectedQuotation') {
      const quote = partList?.quotations.find((item) => item.id === line.selectedQuotationId)
      return quote ? `${quote.supplier?.name || ''} · ${quote.quotationNumber}` : ''
    }
    if (key.startsWith('quote:')) {
      const quoteId = key.slice('quote:'.length)
      const quote = partList?.quotations.find((item) => item.id === quoteId)
      if (!quote) return ''
      const quoteItem =
        quote.items?.find((item) => item.partListLineId === line.id) ||
        quote.items?.find(
          (item) => item.decimalNumber && item.decimalNumber.toLowerCase() === line.decimalNumber.toLowerCase(),
        )
      if (!quoteItem) return 'нет в КП'
      if (quoteItem.unitCost == null) return 'цена не указана'
      return formatMoney(Number(quoteItem.unitCost) * quotationCurrencyRate(quote, rates), 'RUB')
    }
    return ''
  }
  const compareColumns = useMemo<{ key: string; label: string; numeric?: boolean }[]>(() => {
    const base: { key: string; label: string; numeric?: boolean }[] = [
      { key: 'index', label: '№', numeric: true },
      { key: 'decimalNumber', label: 'ID элемента' },
      { key: 'name', label: 'Наименование' },
      { key: 'totalQty', label: 'Итого кол-во', numeric: true },
    ]
    const quoteCols = (partList?.quotations || []).map((quote) => ({
      key: `quote:${quote.id}`,
      label: `${quote.supplier?.name || 'КП'} · ${quote.quotationNumber}`,
    }))
    return [...base, ...quoteCols, { key: 'selectedQuotation', label: 'Выбрано КП' }]
  }, [partList])
  const compareAllRows = useMemo(
    () => (partList?.lines || []).map((line, index) => ({ line, index })),
    [partList],
  )
  const compareColumnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of compareColumns) {
      map[col.key] = compareAllRows.map(({ line, index }) => getCompareCellValue(line, index, col.key))
    }
    return map
  }, [compareColumns, compareAllRows, partList, rates])
  const compareFilteredRows = useMemo(() => {
    let rows = compareAllRows
    if (compareOnlyDiff) {
      rows = rows.filter(({ line }) => {
        const totalQty = line.totalQuantity ?? line.quantity
        return (partList?.quotations || []).some((quote) => {
          const quoteItem =
            quote.items?.find((item) => item.partListLineId === line.id) ||
            quote.items?.find(
              (item) => item.decimalNumber && item.decimalNumber.toLowerCase() === line.decimalNumber.toLowerCase(),
            )
          return !quoteItem || quoteItem.unitCost == null || (quoteItem.quantity != null && quoteItem.quantity !== totalQty)
        })
      })
    }
    rows = rows.filter(({ line, index }) =>
      Object.entries(compareFilters).every(([key, filter]) =>
        matchesColumnFilter(getCompareCellValue(line, index, key), filter),
      ),
    )
    if (compareSort) {
      rows = [...rows].sort(
        (a, b) =>
          compareTableValues(
            getCompareCellValue(a.line, a.index, compareSort.key),
            getCompareCellValue(b.line, b.index, compareSort.key),
          ) * (compareSort.direction === 'desc' ? -1 : 1),
      )
    }
    return rows
  }, [compareAllRows, compareOnlyDiff, compareFilters, compareSort, partList, rates])
  const quoteItemColumnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of QUOTE_ITEM_COLUMNS) {
      map[col.key] = quoteItemRows.map((row) => quoteItemCellValue(row, partList?.lines || [], col.key))
    }
    return map
  }, [quoteItemRows, partList])
  const quoteItemDisplayRows = useMemo(() => {
    let rows = quoteItemRows.map((row, index) => ({ row, index }))
    rows = rows.filter(({ row }) =>
      Object.entries(quoteItemsFilters).every(([key, filter]) =>
        matchesColumnFilter(quoteItemCellValue(row, partList?.lines || [], key), filter),
      ),
    )
    if (quoteItemsSort) {
      rows = [...rows].sort(
        (a, b) =>
          compareTableValues(
            quoteItemCellValue(a.row, partList?.lines || [], quoteItemsSort.key),
            quoteItemCellValue(b.row, partList?.lines || [], quoteItemsSort.key),
          ) * (quoteItemsSort.direction === 'desc' ? -1 : 1),
      )
    }
    return rows
  }, [quoteItemRows, quoteItemsFilters, quoteItemsSort, partList])

  const { data: projectDetail } = useQuery({
    queryKey: ['project-detail', partList?.projectId],
    queryFn: async () => (await api.get<ProjectDetail>(`/api/projects/${partList!.projectId}`)).data,
    enabled: addLinesOpen && !!partList?.projectId,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['part-list', id] })
    qc.invalidateQueries({ queryKey: ['part-lists'] })
    qc.invalidateQueries({ queryKey: ['purchase-orders'] })
    qc.invalidateQueries({ queryKey: ['delivery-batches'] })
    qc.invalidateQueries({ queryKey: ['quotations'] })
    qc.invalidateQueries({ queryKey: ['waves'] })
    qc.invalidateQueries({ queryKey: ['part-list-workflow', id] })
  }

  const updateMetaMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put(`/api/part-lists/${id}`, {
        number: metaForm.number.trim(),
        batchSize: Number(metaForm.batchSize),
        deadline: metaForm.deadline || null,
        notes: metaForm.notes,
        status: metaForm.status,
        waveId: metaForm.waveId || null,
      })
      return res.data
    },
    onSuccess: () => { setMetaOpen(false); setError(null); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const addLinesMutation = useMutation({
    mutationFn: async () => {
      const lines = Object.values(selection).map((line) => {
        const factor = typeFactors[line.itemType || ''] && typeFactors[line.itemType || ''] > 0 ? typeFactors[line.itemType || ''] : 1
        return {
          ...line,
          safetyFactor: factor,
          totalQuantity: ceilQty(line.quantity * factor),
        }
      })
      const res = await api.post(`/api/part-lists/${id}/lines`, { lines })
      return res.data
    },
    onSuccess: () => {
      setAddLinesOpen(false)
      setSpecFullscreen(false)
      setSelection({})
      setSpecFilters({})
      setSpecSort(null)
      setError(null)
      setNotice('Строки добавлены в Part List')
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteLineMutation = useMutation({
    mutationFn: async (lineId: string) => api.delete(`/api/part-lists/${id}/lines/${lineId}`),
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const updateLineMutation = useMutation({
    mutationFn: async () => {
      if (!editingLine) return
      const res = await api.put(`/api/part-lists/${id}/lines/${editingLine.id}`, {
        quantity: Number(lineForm.quantity),
        safetyFactor: Number(lineForm.safetyFactor),
        totalQuantity: Number(lineForm.totalQuantity),
        comment: lineForm.comment,
      })
      return res.data
    },
    onSuccess: () => { setLineModalOpen(false); setEditingLine(null); setError(null); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const updateLineFieldMutation = useMutation({
    mutationFn: async (payload: { lineId: string; data: { safetyFactor?: number; totalQuantity?: number } }) => {
      const res = await api.put(`/api/part-lists/${id}/lines/${payload.lineId}`, payload.data)
      return res.data
    },
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const selectQuotationMutation = useMutation({
    mutationFn: async (payload: { quotationId: string; onlyMatched?: boolean } | { lineId: string; selectedQuotationId: string | null }) => {
      if ('lineId' in payload) {
        const res = await api.put(`/api/part-lists/${id}/lines/${payload.lineId}`, {
          selectedQuotationId: payload.selectedQuotationId,
        })
        return res.data
      }
      const res = await api.post(`/api/part-lists/${id}/select-quotation`, payload)
      return res.data
    },
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const createRfqMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/api/part-lists/${id}/quote-requests`, {
        supplierIds: rfqForm.supplierIds,
        deadline: rfqForm.deadline || undefined,
        notes: rfqForm.notes.trim() || undefined,
      })
      const request = res.data as QuoteRequest
      if (rfqForm.file) {
        const fd = new FormData()
        fd.append('file', rfqForm.file)
        await api.post(`/api/quote-requests/${request.id}/files?kind=rfq`, fd)
      }
      return request
    },
    onSuccess: () => {
      const hadRfq = Boolean(partList?.quoteRequests.some((rq) => rq.status !== 'cancelled'))
      setRfqOpen(false)
      setRfqForm({ supplierIds: [], deadline: '', notes: '', file: null })
      setError(null)
      setNotice(hadRfq ? 'Исполнители добавлены в рассылку' : 'Рассылка создана и отмечена как отправленная')
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const recipientMutation = useMutation({
    mutationFn: async (payload: { recipientId: string; status: string; comment?: string }) => {
      const res = await api.patch(`/api/quote-requests/recipients/${payload.recipientId}`, {
        status: payload.status,
        comment: payload.comment,
      })
      return res.data
    },
    onSuccess: () => {
      setRecipientAction(null)
      setRecipientComment('')
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const generateRfqDocumentMutation = useMutation({
    mutationFn: async (requestId: string) => {
      const res = await api.post(`/api/quote-requests/${requestId}/generate-document`)
      return res.data
    },
    onSuccess: () => {
      setError(null)
      setNotice('Документ рассылки сформирован заново, предыдущая версия сохранена как неактивная')
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteRfqMutation = useMutation({
    mutationFn: async (requestId: string) => api.delete(`/api/quote-requests/${requestId}`),
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const uploadFileMutation = useMutation({
    mutationFn: async (payload: { target: 'part' | 'rfq' | 'quote'; targetId?: string; file: File; kind?: string }) => {
      const fd = new FormData()
      fd.append('file', payload.file)
      if (payload.target === 'part') {
        await api.post(`/api/part-lists/${id}/files?kind=${payload.kind || 'part_list'}`, fd)
      } else if (payload.target === 'rfq') {
        await api.post(`/api/quote-requests/${payload.targetId}/files?kind=${payload.kind || 'rfq'}`, fd)
      } else {
        await api.post(`/api/quotations/${payload.targetId}/files?kind=${payload.kind || 'quotation'}`, fd)
      }
    },
    onSuccess: () => { setError(null); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteFileMutation = useMutation({
    mutationFn: async (fileId: string) => api.delete(`/api/procurement/files/${fileId}`),
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const createQuoteMutation = useMutation({
    mutationFn: async () => {
      if (!partList) throw new Error('Part List не загружен')
      const editingId = editingQuote?.id
      const hasImportedItems = !!quoteForm.file && isSpreadsheetQuoteFile(quoteForm.file) && !!quoteForm.fileMapping
      const items = quoteForm.fillItems && !hasImportedItems
        ? partList.lines.map((line) => ({
            itemId: line.sourceType === 'item' && line.sourceId ? line.sourceId : undefined,
            partListLineId: line.id,
            decimalNumber: line.decimalNumber,
            name: line.name,
            revision: line.revision || undefined,
            material: line.material || undefined,
            finish: line.finish || undefined,
            quantity: line.totalQuantity ?? line.quantity,
          }))
        : undefined

      let quotation: Quotation
      if (editingId) {
        const res = await api.put(`/api/quotations/${editingId}`, {
          supplierId: quoteForm.supplierId,
          quoteRequestId: quoteForm.quoteRequestId || null,
          quotationNumber: quoteForm.quotationNumber.trim(),
          quotationDate: quoteForm.quotationDate,
          validUntil: quoteForm.validUntil || null,
          currency: quoteForm.currency || 'RUB',
          deliveryDays: quoteForm.deliveryDays !== '' ? Number(quoteForm.deliveryDays) : null,
          totalAmount: quoteForm.totalAmount !== '' ? Number(quoteForm.totalAmount) : null,
          status: quoteForm.status,
          notes: quoteForm.notes.trim() || null,
          ...(items ? { items } : {}),
        })
        quotation = res.data as Quotation
      } else {
        const res = await api.post('/api/quotations', {
          supplierId: quoteForm.supplierId,
          partListId: partList.id,
          quoteRequestId: quoteForm.quoteRequestId || undefined,
          waveId: partList.waveId || undefined,
          quotationNumber: quoteForm.quotationNumber.trim(),
          quotationDate: quoteForm.quotationDate,
          validUntil: quoteForm.validUntil || undefined,
          currency: quoteForm.currency || 'RUB',
          deliveryDays: quoteForm.deliveryDays !== '' ? Number(quoteForm.deliveryDays) : undefined,
          totalAmount: quoteForm.totalAmount !== '' ? Number(quoteForm.totalAmount) : undefined,
          status: quoteForm.status,
          notes: quoteForm.notes.trim() || undefined,
          items,
        })
        quotation = res.data as Quotation
      }

      if (quoteForm.file) {
        if (hasImportedItems) {
          const fd = new FormData()
          fd.append('file', quoteForm.file)
          fd.append('mapping', JSON.stringify(quoteForm.fileMapping))
          fd.append('skipUnmatched', String(quoteForm.skipUnmatched))
          try {
            const imported = await api.post(`/api/quotations/${quotation.id}/import-items`, fd)
            return { imported: Number(imported.data?.imported || 0), skipped: Number(imported.data?.skipped || 0) }
          } catch (err) {
            throw Object.assign(new Error(getErrorMessage(err)), { quotationCreated: true })
          }
        }
        const fd = new FormData()
        fd.append('file', quoteForm.file)
        await api.post(`/api/quotations/${quotation.id}/files`, fd)
      }
      return { imported: 0, skipped: 0 }
    },
    onSuccess: (data) => {
      const wasEditing = !!editingQuote
      setQuoteOpen(false)
      setEditingQuote(null)
      setError(null)
      setNotice(
        wasEditing
          ? data.imported > 0
            ? `КП обновлено. Импортировано позиций: ${data.imported}${data.skipped > 0 ? `, пропущено лишних строк: ${data.skipped}` : ''}`
            : 'КП обновлено'
          : data.imported > 0
            ? `КП добавлено. Импортировано позиций: ${data.imported}${data.skipped > 0 ? `, пропущено лишних строк: ${data.skipped}` : ''}`
            : 'КП добавлено',
      )
      invalidate()
    },
    onError: (err) => {
      if ((err as { quotationCreated?: boolean })?.quotationCreated) {
        const wasEditing = !!editingQuote
        setQuoteOpen(false)
        setEditingQuote(null)
        invalidate()
        setError(
          wasEditing
            ? `КП обновлено, но импорт позиций не выполнен: ${getErrorMessage(err)}`
            : `КП создано, но импорт позиций не выполнен: ${getErrorMessage(err)}`,
        )
        return
      }
      setError(getErrorMessage(err))
    },
  })

  const importQuoteItemsMutation = useMutation({
    mutationFn: async (payload: { quotationId: string; file: File; mapping: Record<string, number | null>; skipUnmatched: boolean }) => {
      const fd = new FormData()
      fd.append('file', payload.file)
      fd.append('mapping', JSON.stringify(payload.mapping))
      fd.append('skipUnmatched', String(payload.skipUnmatched))
      const res = await api.post(`/api/quotations/${payload.quotationId}/import-items`, fd)
      return res.data as { imported: number; skipped: number; totalRows: number; totalAmount: number }
    },
    onSuccess: (data) => {
      setImportTarget(null)
      setImportError(null)
      setError(null)
      setNotice(`Импортировано позиций КП: ${data.imported}${data.skipped > 0 ? `, пропущено лишних строк: ${data.skipped}` : ''}`)
      invalidate()
    },
    onError: (err) => setImportError(getErrorMessage(err)),
  })

  const updateQuoteStatusMutation = useMutation({
    mutationFn: async (payload: { quotationId: string; status: string }) => {
      await api.put(`/api/quotations/${payload.quotationId}`, { status: payload.status })
    },
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteQuoteMutation = useMutation({
    mutationFn: async (quotationId: string) => api.delete(`/api/quotations/${quotationId}`),
    onSuccess: () => invalidate(),
    onError: (err) => setError(getErrorMessage(err)),
  })

  const saveQuoteItemsMutation = useMutation({
    mutationFn: async () => {
      if (!quoteItemsFor) return
      if (quoteItemRows.some((row) => !row.name.trim())) {
        throw new Error('Заполните наименование во всех строках КП')
      }
      const items = quoteItemRows.map((row) => {
        const line = partList?.lines.find((l) => l.id === row.partListLineId)
        const unitCost = row.unitCost !== '' ? Number(row.unitCost) : undefined
        const quantity = Number(row.quantity) > 0 ? Number(row.quantity) : 1
        return {
          itemId: line?.sourceType === 'item' && line.sourceId ? line.sourceId : undefined,
          partListLineId: row.partListLineId || undefined,
          decimalNumber: row.decimalNumber.trim() || undefined,
          revision: row.revision.trim() || undefined,
          name: row.name.trim(),
          quantity,
          unitCost,
          extendedTotal: unitCost !== undefined ? Number((unitCost * quantity).toFixed(2)) : undefined,
          remarks: row.remarks.trim() || undefined,
        }
      })
      const totalAmount = items.reduce((sum, item) => sum + Number(item.extendedTotal || 0), 0)
      const res = await api.put(`/api/quotations/${quoteItemsFor.id}`, { items, totalAmount })
      return res.data
    },
    onSuccess: () => { setQuoteItemsFor(null); setQuoteItemsFullscreen(false); setQuoteItemsError(null); invalidate() },
    onError: (err) => setQuoteItemsError(getErrorMessage(err)),
  })

  const decisionMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put(`/api/part-lists/${id}/decision`, {
        selectedQuotationId: decisionForm.selectedQuotationId,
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
      return res.data
    },
    onSuccess: () => {
      setDecisionOpen(false)
      setError(null)
      setNotice('Решение КК/УЛ сохранено, КП согласовано')
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const createOrdersMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/api/part-lists/${id}/create-orders`)
      return res.data as { orderIds: string[]; partList: PartListDetail }
    },
    onSuccess: (data) => {
      setError(null)
      setNotice(`Сформировано заказов: ${data.orderIds.length}`)
      setTab('orders')
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const openDecisionModal = () => {
    if (!partList) return
    setDecisionForm({
      selectedQuotationId: partList.decision?.selectedQuotationId || partList.selectedQuotationId || partList.quotations[0]?.id || '',
      decisionType: partList.decision?.decisionType || 'personal',
      procurementMethod: partList.decision?.procurementMethod || '',
      basis: partList.decision?.basis || '',
      nmcdAmount: partList.decision?.nmcdAmount != null ? String(partList.decision.nmcdAmount) : '',
      protocolNumber: partList.decision?.protocolNumber || '',
      protocolDate: partList.decision?.protocolDate ? String(partList.decision.protocolDate).slice(0, 10) : '',
      decisionDate: partList.decision?.decisionDate ? String(partList.decision.decisionDate).slice(0, 10) : today(),
      approvedAmount: partList.decision?.approvedAmount != null ? String(partList.decision.approvedAmount) : '',
      comment: partList.decision?.comment || '',
    })
    setWorkflowOpen(false)
    setError(null)
    setDecisionOpen(true)
  }

  const handleWorkflowAction = (action: WorkflowAction) => {
    if (action.type === 'decision') {
      openDecisionModal()
      return
    }
    setWorkflowOpen(false)
    if (action.type === 'create_order') {
      createOrdersMutation.mutate()
      return
    }
    if (action.tab) setTab(action.tab)
  }

  const model = useMemo<Model | undefined>(() => {
    return projectDetail?.models.find((m) => m.id === partList?.modelId)
  }, [projectDetail, partList])

  const existingSourceKeys = useMemo(() => {
    const set = new Set<string>()
    for (const line of partList?.lines || []) {
      if (line.sourceId) set.add(`${line.sourceType}:${line.sourceId}`)
    }
    return set
  }, [partList])

  const factorFor = (type?: string | null) => {
    const value = Number(typeFactors[type || ''])
    return Number.isFinite(value) && value > 0 ? value : 1
  }

  const specRowText = (row: SpecPickRow, key: string): string => {
    switch (key) {
      case 'kind':
        return row.kindLabel
      case 'decimalNumber':
        return row.line.decimalNumber
      case 'name':
        return row.line.name
      case 'revision':
        return row.line.revision || ''
      case 'itemType':
        return row.type
      case 'basePerOne':
        return String(row.basePerOne)
      case 'quantity':
        return String(row.line.quantity)
      case 'totalQuantity':
        return String(ceilQty(row.line.quantity * factorFor(row.type)))
      case 'sourcePath':
        return row.line.sourcePath
      default:
        return ''
    }
  }

  const specRows = useMemo<SpecPickRow[]>(() => {
    if (!projectDetail || !partList) return []
    const m = projectDetail.models.find((item) => item.id === partList.modelId)
    if (!m) return []
    const rows: SpecPickRow[] = []

    const walkSubnode = (
      sub: Subnode,
      depth: number,
      parentMultiplier: number,
      pathPrefix: string,
    ): string[] => {
      const multiplier = parentMultiplier * (sub.quantity || 1)
      const subPath = pathPrefix.endsWith(sub.plmName) ? pathPrefix : `${pathPrefix} / ${sub.plmName}`
      const subKey = `subnode:${sub.id}`
      const type = sub.itemType || 'Подсборка'
      const subRow: SpecPickRow = {
        key: subKey,
        kindLabel: 'Подсборка',
        depth,
        basePerOne: multiplier,
        type,
        line: {
          sourceType: 'subnode',
          sourceId: sub.id,
          sourcePath: subPath,
          decimalNumber: sub.plmCode,
          name: sub.plmName,
          revision: sub.revision || undefined,
          itemType: type,
          material: sub.material || undefined,
          finish: sub.finish || undefined,
          quantity: multiplier * partList.batchSize,
        },
        groupItemKeys: [],
      }
      rows.push(subRow)
      const itemKeys: string[] = []
      for (const item of sub.items || []) {
        const baseQty = item.quantityPerNode ?? item.quantityPerInstance ?? 1
        const itemKey = `item:${item.id}`
        const itemType = item.itemType || 'Деталь'
        rows.push({
          key: itemKey,
          kindLabel: 'Позиция',
          depth: depth + 1,
          basePerOne: baseQty,
          type: itemType,
          line: {
            sourceType: 'item',
            sourceId: item.id,
            sourcePath: subPath,
            decimalNumber: item.decimalNumber,
            name: item.name,
            revision: item.revision || undefined,
            itemType,
            material: item.material || undefined,
            finish: item.finish || undefined,
            quantity: baseQty * partList.batchSize,
          },
        })
        itemKeys.push(itemKey)
      }
      for (const child of sub.children || []) {
        itemKeys.push(...walkSubnode(child, depth + 1, multiplier, subPath))
      }
      subRow.groupItemKeys = itemKeys
      return itemKeys
    }

    for (const node of m.nodes || []) {
      const nodePath = `${m.code} / ${node.name}`
      const nodeKey = `node:${node.id}`
      const nodeType = node.itemType || 'Узел'
      const nodeRow: SpecPickRow = {
        key: nodeKey,
        kindLabel: 'Узел',
        depth: 0,
        basePerOne: 1,
        type: nodeType,
        line: {
          sourceType: 'node',
          sourceId: node.id,
          sourcePath: nodePath,
          decimalNumber: node.code || node.name,
          name: node.name,
          revision: node.revision || undefined,
          itemType: nodeType,
          material: node.material || undefined,
          finish: node.finish || undefined,
          quantity: partList.batchSize,
        },
        groupItemKeys: [],
      }
      rows.push(nodeRow)
      const nodeItemKeys: string[] = []
      for (const sub of node.subnodes || []) {
        nodeItemKeys.push(...walkSubnode(sub, 1, 1, nodePath))
      }
      nodeRow.groupItemKeys = nodeItemKeys
    }

    return rows
  }, [projectDetail, partList])

  const specTypes = useMemo(
    () => Array.from(new Set(specRows.map((row) => row.type))).sort((a, b) => a.localeCompare(b, 'ru')),
    [specRows],
  )

  const specFilteredRows = useMemo(() => {
    const active = Object.entries(specFilters)
    let result = specRows.filter((row) =>
      active.every(([key, filter]) => matchesColumnFilter(specRowText(row, key), filter)),
    )
    if (specSort) {
      const { key, direction } = specSort
      result = [...result].sort((a, b) => {
        const va = specRowText(a, key)
        const vb = specRowText(b, key)
        if (va === vb) return 0
        if (va === '') return 1
        if (vb === '') return -1
        const cmp = compareTableValues(va, vb)
        return direction === 'asc' ? cmp : -cmp
      })
    }
    return result
  }, [specRows, specFilters, specSort, typeFactors])

  const specColumnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of SPEC_PICK_COLUMNS) {
      map[col.key] = specRows.map((row) => specRowText(row, col.key))
    }
    return map
  }, [specRows, typeFactors])

  if (isLoading) {
    return (
      <Layout>
        <LoadingBlock />
      </Layout>
    )
  }

  if (!partList) {
    return (
      <Layout>
        <ErrorBox message={error || (loadError ? getErrorMessage(loadError) : 'Part List не найден')} />
        <Link to="/procurement" className={btnSecondary}><ArrowLeft className="w-4 h-4" /> К закупкам</Link>
      </Layout>
    )
  }

  const pst = statusOf(PART_LIST_STATUSES, partList.status)
  const existingRfq = partList.quoteRequests.find((rq) => rq.status !== 'cancelled') || null
  const recipientSupplierIds = new Set(partList.quoteRequests.flatMap((rq) => rq.recipients?.map((r) => r.supplierId) || []))

  const openMeta = () => {
    setMetaForm({
      number: partList.number,
      batchSize: partList.batchSize,
      deadline: partList.deadline ? partList.deadline.slice(0, 10) : '',
      notes: partList.notes || '',
      status: partList.status,
      waveId: partList.waveId || '',
    })
    setError(null)
    setMetaOpen(true)
  }

  const openAddLines = () => {
    setSelection({})
    setSpecFilters({})
    setSpecSort(null)
    setSpecFullscreen(false)
    setTypeFactors({})
    setError(null)
    setAddLinesOpen(true)
  }

  const openEditLine = (line: PartListLine) => {
    const factor = Number(line.safetyFactor ?? 1) > 0 ? Number(line.safetyFactor ?? 1) : 1
    const total = line.totalQuantity ?? ceilQty(line.quantity * factor)
    setEditingLine(line)
    setLineForm({ quantity: line.quantity, safetyFactor: factor, totalQuantity: total, comment: line.comment || '' })
    setError(null)
    setLineModalOpen(true)
  }

  const openRfq = () => {
    setRfqForm({
      supplierIds: [],
      deadline: existingRfq?.deadline
        ? String(existingRfq.deadline).slice(0, 10)
        : partList.deadline
          ? partList.deadline.slice(0, 10)
          : '',
      notes: existingRfq?.notes || '',
      file: null,
    })
    setError(null)
    setRfqOpen(true)
  }

  const openQuote = () => {
    setEditingQuote(null)
    setQuoteForm({
      supplierId: suppliers[0]?.id || '',
      quoteRequestId: '',
      quotationNumber: `КП-${new Date().getFullYear()}-${String(partList.quotations.length + 1).padStart(3, '0')}`,
      quotationDate: today(),
      validUntil: '',
      currency: 'RUB',
      deliveryDays: '',
      totalAmount: '',
      status: 'received',
      notes: '',
      fillItems: true,
      file: null,
      fileMapping: null,
      skipUnmatched: true,
    })
    setError(null)
    setQuoteOpen(true)
  }

  const openEditQuote = (quotation: Quotation) => {
    setEditingQuote(quotation)
    setQuoteForm({
      supplierId: quotation.supplierId || quotation.supplier?.id || '',
      quoteRequestId: quotation.quoteRequestId || quotation.quoteRequest?.id || '',
      quotationNumber: quotation.quotationNumber || '',
      quotationDate: quotation.quotationDate ? String(quotation.quotationDate).slice(0, 10) : today(),
      validUntil: quotation.validUntil ? String(quotation.validUntil).slice(0, 10) : '',
      currency: quotation.currency || 'RUB',
      deliveryDays: quotation.deliveryDays != null ? String(quotation.deliveryDays) : '',
      totalAmount: quotation.totalAmount != null ? String(quotation.totalAmount) : '',
      status: quotation.status || 'received',
      notes: quotation.notes || '',
      fillItems: false,
      file: null,
      fileMapping: null,
      skipUnmatched: true,
    })
    setError(null)
    setQuoteOpen(true)
  }

  const quoteIsLocked = (quotation: Quotation) =>
    ['accepted', 'rejected'].includes(quotation.status) ||
    partList.purchaseOrders.some(
      (order) => order.quotationId === quotation.id && order.procurementStatus !== 'cancelled',
    )

  const openQuoteItems = (quotation: Quotation) => {
    const rows: QuoteItemRow[] = (quotation.items || []).map((item) => ({
      partListLineId: item.partListLineId || item.partListLine?.id || '',
      decimalNumber: item.decimalNumber || '',
      revision: item.revision || '',
      name: item.name || '',
      quantity: item.quantity ?? 1,
      unitCost: item.unitCost !== null && item.unitCost !== undefined ? String(item.unitCost) : '',
      remarks: item.remarks || '',
    }))
    setQuoteItemRows(rows)
    setQuoteItemsError(null)
    setQuoteItemsFullscreen(false)
    setQuoteItemsFilters({})
    setQuoteItemsSort(null)
    setQuoteItemsFor(quotation)
  }

  const fillQuoteItemsFromPartList = () => {
    setQuoteItemRows(
      partList.lines.map((line) => ({
        partListLineId: line.id,
        decimalNumber: line.decimalNumber,
        revision: line.revision || '',
        name: line.name,
        quantity: line.totalQuantity ?? line.quantity,
        unitCost: '',
        remarks: '',
      })),
    )
  }

  const updateQuoteRow = (index: number, patch: Partial<QuoteItemRow>) => {
    setQuoteItemRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  const handleQuoteLineSelect = (index: number, lineId: string) => {
    if (!lineId) {
      updateQuoteRow(index, { partListLineId: '' })
      return
    }
    const line = partList.lines.find((l) => l.id === lineId)
    if (!line) return
    updateQuoteRow(index, {
      partListLineId: line.id,
      decimalNumber: line.decimalNumber,
      revision: line.revision || '',
      name: line.name,
      quantity: line.totalQuantity ?? line.quantity,
    })
  }

  const onFileInput = (e: ChangeEvent<HTMLInputElement>, callback: (file: File) => void) => {
    const file = e.target.files?.[0]
    if (file) callback(file)
    e.target.value = ''
  }

  const acceptQuoteFile = (q: Quotation, file: File) => {
    if (isSpreadsheetQuoteFile(file)) {
      setImportError(null)
      setImportTarget({ quotation: q, file })
      return
    }
    uploadFileMutation.mutate({ target: 'quote', targetId: q.id, file, kind: 'quotation' })
  }

  const toggleSupplier = (supplierId: string) => {
    setRfqForm((prev) => ({
      ...prev,
      supplierIds: prev.supplierIds.includes(supplierId)
        ? prev.supplierIds.filter((s) => s !== supplierId)
        : [...prev.supplierIds, supplierId],
    }))
  }

  const markRecipient = (recipientId: string, status: 'received' | 'declined' | 'sent', supplierName = '') => {
    if (status === 'sent') {
      recipientMutation.mutate({ recipientId, status })
      return
    }
    setRecipientComment('')
    setRecipientAction({ recipientId, supplierName, status })
  }

  const handleQuoteCurrencyChange = (newCurrency: string) => {
    setQuoteForm((prev) => {
      const amount = prev.totalAmount.trim() !== '' ? Number(prev.totalAmount) : NaN
      let totalAmount = prev.totalAmount
      if (Number.isFinite(amount) && prev.currency !== newCurrency) {
        const converted = convertAmount(amount, prev.currency, newCurrency)
        totalAmount = String(Math.round(converted * 100) / 100)
      }
      return { ...prev, currency: newCurrency, totalAmount }
    })
  }

  const renderFiles = (files: ProcurementFile[] | undefined, onDelete?: (file: ProcurementFile) => void) => {
    if (!files || files.length === 0) return <p className="text-xs text-gray-400">Файлов нет</p>
    return (
      <div className="space-y-1">
        {files.map((file) => (
          <div key={file.id} className="flex items-center justify-between gap-2 text-xs bg-gray-50 border border-gray-200 rounded px-2 py-1">
            <button
              type="button"
              onClick={() => downloadProcurementFile(file).catch((e) => setError(getErrorMessage(e)))}
              className="inline-flex items-center gap-1 text-blue-600 hover:underline text-left min-w-0"
              title={file.originalName}
            >
              <Paperclip className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{file.originalName}</span>
            </button>
            {onDelete && (
              <button
                type="button"
                onClick={() => { if (window.confirm(`Удалить файл ${file.originalName}?`)) onDelete(file) }}
                className="text-gray-400 hover:text-red-600"
                title="Удалить файл"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>
    )
  }

  const togglePickRow = (row: SpecPickRow) => {
    if (existingSourceKeys.has(row.key)) return
    setSelection((prev) => {
      const next = { ...prev }
      if (next[row.key]) delete next[row.key]
      else next[row.key] = row.line
      return next
    })
  }

  const togglePickKeys = (keys: string[], select: boolean) => {
    setSelection((prev) => {
      const next = { ...prev }
      for (const key of keys) {
        if (existingSourceKeys.has(key)) continue
        if (select) {
          const row = specRows.find((item) => item.key === key)
          if (row) next[key] = row.line
        } else {
          delete next[key]
        }
      }
      return next
    })
  }

  const renderSpecNode = (node: SpecNode, modelCode: string, modelName: string) => {
    const nodePath = `${modelCode} / ${node.name}`
    const nodeKey = `node:${node.id}`
    const nodeLine: SpecPickLine = {
      sourceType: 'node',
      sourceId: node.id,
      sourcePath: nodePath,
      decimalNumber: node.code || node.name,
      name: node.name,
      revision: node.revision || undefined,
      itemType: node.itemType || undefined,
      material: node.material || undefined,
      finish: node.finish || undefined,
      quantity: partList.batchSize,
    }

    const renderPickRow = (line: SpecPickLine, depth: number, badge: string) => {
      const key = `${line.sourceType}:${line.sourceId}`
      const exists = existingSourceKeys.has(key)
      const checked = !!selection[key]
      return (
        <div
          key={key}
          className={`flex items-center gap-2 py-1.5 border-b border-gray-100 text-xs ${exists ? 'opacity-60' : ''}`}
          style={{ paddingLeft: depth * 18 + 8 }}
        >
          <input
            type="checkbox"
            checked={exists || checked}
            disabled={exists}
            onChange={() => {
              setSelection((prev) => {
                const next = { ...prev }
                if (next[key]) delete next[key]
                else next[key] = line
                return next
              })
            }}
            className="accent-blue-600"
          />
          <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 text-[10px] uppercase shrink-0">{badge}</span>
          <span className="font-mono text-gray-700 shrink-0">{line.decimalNumber}</span>
          <span className="text-gray-800 truncate">{line.name}</span>
          <span className="ml-auto text-gray-500 shrink-0">
            {exists ? 'уже в Part List' : `на 1 компл.: ${line.quantity / partList.batchSize} · в партию: ${line.quantity}`}
          </span>
        </div>
      )
    }

    const rows: JSX.Element[] = [renderPickRow(nodeLine, 0, 'узел')]

    const walkSubnode = (sub: Subnode, depth: number, parentMultiplier: number, pathPrefix: string) => {
      const multiplier = parentMultiplier * (sub.quantity || 1)
      const subPath = pathPrefix.endsWith(sub.plmName) ? pathPrefix : `${pathPrefix} / ${sub.plmName}`
      const subLine: SpecPickLine = {
        sourceType: 'subnode',
        sourceId: sub.id,
        sourcePath: subPath,
        decimalNumber: sub.plmCode,
        name: sub.plmName,
        revision: sub.revision || undefined,
        itemType: sub.itemType || undefined,
        material: sub.material || undefined,
        finish: sub.finish || undefined,
        quantity: multiplier * partList.batchSize,
      }
      rows.push(renderPickRow(subLine, depth, 'подсборка'))
      for (const item of sub.items || []) {
        const baseQty = item.quantityPerNode ?? item.quantityPerInstance ?? 1
        rows.push(
          renderPickRow(
            {
              sourceType: 'item',
              sourceId: item.id,
              sourcePath: subPath,
              decimalNumber: item.decimalNumber,
              name: item.name,
              revision: item.revision || undefined,
              itemType: item.itemType || undefined,
              material: item.material || undefined,
              finish: item.finish || undefined,
              quantity: baseQty * partList.batchSize,
            },
            depth + 1,
            'позиция',
          ),
        )
      }
      for (const child of sub.children || []) {
        walkSubnode(child, depth + 1, multiplier, subPath)
      }
    }

    for (const sub of node.subnodes || []) {
      walkSubnode(sub, 1, 1, nodePath)
    }

    return <div key={node.id}>{rows}</div>
  }

  const specVisibleKeys = new Set(specFilteredRows.map((row) => row.key))
  const specSelectableVisibleKeys = specFilteredRows
    .filter((row) => !existingSourceKeys.has(row.key))
    .map((row) => row.key)
  const specAllVisibleSelected =
    specSelectableVisibleKeys.length > 0 &&
    specSelectableVisibleKeys.every((key) => !!selection[key])
  const specActiveFilterCount = Object.keys(specFilters).length

  return (
    <Layout>
      <div className="mb-4 flex items-center justify-between gap-2 flex-wrap">
        <button onClick={() => navigate('/procurement')} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft className="w-4 h-4" /> К формированию запроса
        </button>
        <div className="flex gap-2 flex-wrap">
          <Link to={`/coverage/${partList.modelId}`} className={btnSecondary} title="Покрытие спецификации модели закупками">
            <ClipboardList className="w-4 h-4" /> Покрытие модели
          </Link>
          <button className={btnSecondary} onClick={() => downloadPartListExport(partList.id, partList.number).catch((e) => setError(getErrorMessage(e)))}>
            <Download className="w-4 h-4" /> Скачать XLSX
          </button>
          <button className={btnSecondary} onClick={() => setVersionsOpen(true)} title="История версий Part List">
            <History className="w-4 h-4" /> Версии
          </button>
          <button className={btnSecondary} onClick={openMeta}>
            <Pencil className="w-4 h-4" /> Редактировать Part List
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap mb-2">
              <span className="font-mono text-xs bg-gray-100 px-2 py-1 rounded">{partList.number}</span>
              <StatusBadge label={pst.label} className={pst.className} />
              {partList.wave && (
                <span className="text-xs bg-cyan-50 text-cyan-700 px-2 py-0.5 rounded">Волна №{partList.wave.waveNumber}</span>
              )}
              <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded">Партия: {partList.batchSize} компл.</span>
              <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                Вес: {formatWeight(partList.totalWeight)}
                {partList.weightComplete === false && partList.totalWeight != null ? ' *' : ''}
              </span>
              <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded">
                {PART_LIST_TYPE_LABELS[partList.typeHint || partList.typeLabel || 'other'] || partList.typeLabel || 'Прочее'}
              </span>
              {partList.selectedQuotation && (
                <span className="text-xs bg-purple-50 text-purple-700 px-2 py-0.5 rounded">
                  КП: {partList.selectedQuotation.supplier?.name || ''} · {partList.selectedQuotation.quotationNumber}
                </span>
              )}
              {partList.decision && (
                <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded">
                  {statusOf(DECISION_TYPES, partList.decision.decisionType).label}
                </span>
              )}
              {locked && (
                <span className="inline-flex items-center gap-1 text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded">
                  <Lock className="w-3.5 h-3.5" /> Заблокирован после отправки
                </span>
              )}
            </div>
            {locked && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">
                Состав и количество зафиксированы в версии при отправке. Доступны смена статуса, выбор КП и создание заказов.
              </p>
            )}
            <h2 className="text-2xl font-bold text-gray-900">{partList.project.code} — {partList.project.name}</h2>
            <p className="text-gray-500 mt-1">Версия: {modelLabel(partList.model, partList.project.code)}</p>
            <p className="text-sm text-gray-500 mt-2">
              Создан: {formatDate(partList.createdAt)}
              {partList.deadline ? ` · срок ответа: ${formatDate(partList.deadline)}` : ''}
              {' · '}Строк: {partList.lines.length} · КП: {partList.quotations.length} · Заказов: {partList.purchaseOrders.length}
            </p>
            {partList.notes && <p className="text-sm text-gray-600 mt-2 whitespace-pre-wrap">{partList.notes}</p>}
          </div>
        </div>
      </div>

      {(error || loadError) && <ErrorBox message={error || getErrorMessage(loadError)} />}
      {notice && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-green-700 hover:underline text-xs">Скрыть</button>
        </div>
      )}

      {workflow && (
        <ProcurementWorkflowBar
          data={workflow}
          onOpen={() => setWorkflowOpen(true)}
          onAction={handleWorkflowAction}
          actionDisabled={createOrdersMutation.isPending || decisionMutation.isPending}
        />
      )}

      <div className="flex flex-wrap gap-1 border-b border-gray-200 mb-5">
        {[
          { key: 'lines', label: `Состав (${partList.lines.length})`, icon: ListTree },
          { key: 'rfq', label: `Рассылка (${partList.quoteRequests.length})`, icon: Send },
          { key: 'quotes', label: `КП и сравнение (${partList.quotations.length})`, icon: FileText },
          { key: 'contract', label: `Договор${partList.contract?.number ? `: ${partList.contract.number}` : ''}`, icon: FileText },
          { key: 'orders', label: `Заказы и поставки (${partList.purchaseOrders.length})`, icon: ShoppingCart },
        ].map((item) => {
          const Icon = item.icon
          const active = tab === item.key
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px ${
                active ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon className="w-4 h-4" /> {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'lines' && (
        <div className={linesFullscreen ? 'fixed inset-0 z-[80] bg-white p-5 flex flex-col overflow-hidden' : 'bg-white rounded-xl shadow-sm border border-gray-200 p-5'}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 shrink-0">
            <div>
              <h3 className="font-semibold text-gray-900">Part List — состав закупки</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Кол-во = потребность на партию ({partList.batchSize} компл.). Итого кол-во = Кол-во × Коэффициент запаса с округлением вверх до целого (8,1 → 9); оба значения можно менять прямо в таблице — они пересчитываются взаимно (сохранение по Enter или при уходе из поля).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button className={btnSecondary} onClick={openAddLines} disabled={locked} title={locked ? 'Part List заблокирован после отправки' : undefined}>
                <Plus className="w-4 h-4" /> Добавить вручную из спецификации
              </button>
              <Link to={`/coverage/${partList.modelId}`} className={btnPrimary}>
                <ClipboardList className="w-4 h-4" /> Сформировать из покрытия модели
              </Link>
            </div>
          </div>

          {partList.lines.length === 0 ? (
            <div className="text-center py-10 text-sm text-gray-500">
              В Part List ещё нет строк. Сформируйте состав на странице «Покрытие модели» — там удобно выбирать позиции по статусам, исключениям и типовым элементам, либо добавьте строки вручную из спецификации.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 shrink-0">
                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                  <span>
                    Показано: <b className="text-gray-700">{lineFilteredRows.length}</b> из {partList.lines.length}
                  </span>
                  {(Object.keys(linesFilters).length > 0 || linesSort) && (
                    <button
                      type="button"
                      onClick={() => { setLinesFilters({}); setLinesSort(null) }}
                      className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                    >
                      <X className="w-3 h-3" /> Сбросить фильтры и сортировку
                    </button>
                  )}
                  {linesSort && (
                    <span>
                      Сортировка: {PART_LIST_LINE_COLUMNS.find((c) => c.key === linesSort.key)?.label || linesSort.key}{' '}
                      {linesSort.direction === 'asc' ? 'А > Я' : 'Я > А'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className={`${btnSecondary} px-2.5 py-1.5 text-xs`}
                  onClick={() => setLinesFullscreen((v) => !v)}
                >
                  {linesFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  {linesFullscreen ? 'Свернуть таблицу' : 'Развернуть таблицу'}
                </button>
              </div>
              <div className={`overflow-auto border border-gray-200 rounded-lg ${linesFullscreen ? 'flex-1 min-h-0' : ''}`}>
                <table className={`w-full text-xs min-w-[1240px]`}>
                  <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                    <tr>
                      {PART_LIST_LINE_COLUMNS.map((col) => (
                        <th
                          key={col.key}
                          className={`px-2 py-2 whitespace-nowrap ${col.numeric ? 'text-right' : 'text-left'}`}
                        >
                          <div className={`flex items-center gap-1 ${col.numeric ? 'justify-end' : ''}`}>
                            <span>{col.label}</span>
                            <ColumnFilterMenu
                              label={col.label}
                              values={lineColumnValues[col.key] || []}
                              filter={linesFilters[col.key]}
                              numeric={col.numeric}
                              sortDirection={linesSort?.key === col.key ? linesSort.direction : null}
                              onSort={(direction) => setLinesSort({ key: col.key, direction })}
                              onChange={(filter) =>
                                setLinesFilters((prev) => {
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
                      <th className="px-2 py-2 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {lineFilteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={PART_LIST_LINE_COLUMNS.length + 1} className="px-4 py-6 text-center text-sm text-gray-500">
                          Нет строк по заданным фильтрам
                        </td>
                      </tr>
                    ) : (
                      lineFilteredRows.map(({ line, index }) => (
                        <tr key={line.id} className="hover:bg-gray-50 align-top">
                          <td className="px-2 py-2 text-gray-500">{index + 1}</td>
                          <td className="px-2 py-2 font-mono text-gray-700">{line.decimalNumber}</td>
                          <td className="px-2 py-2 text-gray-800">{line.name}</td>
                          <td className="px-2 py-2 text-gray-600">{line.revision || '—'}</td>
                          <td className="px-2 py-2 text-gray-600">{line.itemType || '—'}</td>
                          <td className="px-2 py-2 text-right font-semibold text-gray-900">{line.quantity}</td>
                          <td className="px-2 py-2 text-right">
                            {locked ? (
                              <span>{Number(line.safetyFactor ?? 1)}</span>
                            ) : (
                              <InlineNumberCell
                                value={Number(line.safetyFactor ?? 1) > 0 ? Number(line.safetyFactor ?? 1) : 1}
                                title="Коэффициент запаса"
                                onCommit={(value) => updateLineFieldMutation.mutate({ lineId: line.id, data: { safetyFactor: value } })}
                              />
                            )}
                          </td>
                          <td className="px-2 py-2 text-right">
                            {locked ? (
                              <span>{line.totalQuantity ?? line.quantity}</span>
                            ) : (
                              <InlineNumberCell
                                value={line.totalQuantity ?? line.quantity}
                                integer
                                title="Итого кол-во"
                                onCommit={(value) => updateLineFieldMutation.mutate({ lineId: line.id, data: { totalQuantity: value } })}
                              />
                            )}
                          </td>
                          <td className="px-2 py-2 text-right text-gray-600 whitespace-nowrap">{formatWeight(line.unitMass)}</td>
                          <td className="px-2 py-2 text-right text-gray-600 whitespace-nowrap">{formatWeight(line.weight)}</td>
                          <td className="px-2 py-2 text-gray-600 max-w-[180px]">{line.comment || '—'}</td>
                          <td className="px-2 py-2 text-gray-700">
                            {line.selectedQuotation
                              ? `${line.selectedQuotation.supplier?.name || ''} · ${line.selectedQuotation.quotationNumber}`
                              : '—'}
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex justify-end gap-1">
                              {locked ? (
                                <span className="inline-flex items-center" title="Part List заблокирован после отправки">
                                  <Lock className="w-3.5 h-3.5 text-gray-400" />
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditLine(line)}
                                    className="p-1 text-gray-500 hover:text-blue-600"
                                    title="Редактировать строку"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`Удалить строку «${line.name}» из Part List?`)) {
                                        deleteLineMutation.mutate(line.id)
                                      }
                                    }}
                                    className="p-1 text-gray-500 hover:text-red-600"
                                    title="Удалить строку"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between">
            <p className="text-xs text-gray-500">Следующий шаг — рассылка Part List исполнителям и сбор КП.</p>
            <div className="flex gap-2">
              <button className={btnSecondary} onClick={() => setTab('rfq')}><Send className="w-4 h-4" /> К рассылке</button>
              <button className={btnSecondary} onClick={() => setTab('quotes')}><FileText className="w-4 h-4" /> К КП</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'rfq' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-gray-900">Файлы Part List</h3>
                <label className={`${btnSecondary} cursor-pointer`}>
                  <Upload className="w-4 h-4" /> Загрузить файл
                  <input type="file" className="hidden" onChange={(e) => onFileInput(e, (file) => uploadFileMutation.mutate({ target: 'part', file, kind: 'part_list' }))} />
                </label>
              </div>
              {renderFiles(partList.files, (file) => deleteFileMutation.mutate(file.id))}
              <p className="text-xs text-gray-500 mt-3">Можно приложить сформированный файл Part List для отправки исполнителям (PDF/XLSX).</p>
            </div>
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex flex-col justify-between">
              <div>
                <h3 className="font-semibold text-gray-900 mb-1">Рассылка исполнителям</h3>
                <p className="text-sm text-gray-500">
                  {existingRfq
                    ? `Рассылка ${existingRfq.number} уже создана. Добавьте новых исполнителей в эту же рассылку.`
                    : 'Зафиксируйте, каким производителям/исполнителям отправлен Part List. Факт отправки и получения ответа с файлами сохраняется в системе.'}
                </p>
              </div>
              <div className="mt-4 flex justify-end">
                <button className={btnPrimary} onClick={openRfq} disabled={suppliers.length === 0 || partList.lines.length === 0}>
                  <Send className="w-4 h-4" /> {existingRfq ? 'Добавить исполнителей' : 'Создать рассылку'}
                </button>
              </div>
            </div>
          </div>

          {partList.quoteRequests.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center text-sm text-gray-500">
              Рассылок ещё нет. Создайте рассылку и отметьте производителей, которым отправлен Part List.
            </div>
          ) : (
            partList.quoteRequests.map((rq: QuoteRequest) => {
              const rst = statusOf(RFQ_STATUSES, rq.status)
              const rqFiles = rq.files || []
              const generatedDocs = rqFiles.filter((file) => file.kind === 'rfq_generated')
              const activeDoc = generatedDocs.find((file) => file.isActive !== false)
              const archivedDocs = generatedDocs.filter((file) => file.isActive === false)
              const customFiles = rqFiles.filter((file) => file.kind !== 'rfq_generated')
              return (
                <div key={rq.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-semibold text-gray-900">{rq.number}</span>
                      <StatusBadge label={rst.label} className={rst.className} />
                      <span className="text-xs text-gray-500">Отправлено: {formatDate(rq.sentAt)}</span>
                      {rq.deadline && <span className="text-xs text-gray-500">Срок: {formatDate(rq.deadline)}</span>}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {!activeDoc && (
                        <button
                          type="button"
                          className={`${btnSecondary} px-3 py-1.5 text-xs`}
                          disabled={generateRfqDocumentMutation.isPending}
                          onClick={() => generateRfqDocumentMutation.mutate(rq.id)}
                          title="Сформировать Excel-документ рассылки"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> {generateRfqDocumentMutation.isPending ? 'Формирование...' : 'Сформировать документ'}
                        </button>
                      )}
                      {generatedDocs.length > 1 && (
                        <button
                          type="button"
                          className={`${btnSecondary} px-3 py-1.5 text-xs`}
                          onClick={() => setDocHistory({
                            requestId: rq.id,
                            requestNumber: rq.number,
                            versionId: archivedDocs[0]?.id,
                            mode: 'compare',
                          })}
                        >
                          <FileText className="w-3.5 h-3.5" /> Версии и сравнение
                        </button>
                      )}
                      <label className={`${btnSecondary} cursor-pointer px-3 py-1.5 text-xs`}>
                        <Upload className="w-3.5 h-3.5" /> Загрузить свой документ
                        <input type="file" className="hidden" onChange={(e) => onFileInput(e, (file) => uploadFileMutation.mutate({ target: 'rfq', targetId: rq.id, file, kind: 'rfq' }))} />
                      </label>
                      <button
                        type="button"
                        className="p-1.5 text-gray-500 hover:text-red-600"
                        title="Удалить рассылку"
                        onClick={() => { if (window.confirm(`Удалить рассылку ${rq.number}?`)) deleteRfqMutation.mutate(rq.id) }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {rq.notes && <p className="text-sm text-gray-600 mb-3 whitespace-pre-wrap">{rq.notes}</p>}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
                    <div className="border border-gray-200 rounded-lg p-3">
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Документ рассылки (Excel системы)</p>
                      <p className="text-[11px] text-gray-500 mb-2">
                        Документ обновляется автоматически при изменении состава Part List; предыдущая версия сохраняется в архиве.
                      </p>
                      {activeDoc ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs bg-green-50 border border-green-200 rounded px-2 py-1.5">
                          <button
                            type="button"
                            onClick={() => downloadProcurementFile(activeDoc).catch((e) => setError(getErrorMessage(e)))}
                            className="inline-flex items-center gap-1 text-blue-700 hover:underline font-medium"
                            title="Скачать сформированный документ"
                          >
                            <Download className="w-3.5 h-3.5" /> {activeDoc.originalName}
                          </button>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-100 text-green-700">активен · v{activeDoc.version || 1}</span>
                          <span className="text-[11px] text-gray-500">обновлён {formatDateTime(activeDoc.createdAt)}</span>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-400">Документ ещё не сформирован — нажмите «Сформировать документ».</p>
                      )}
                      {archivedDocs.length > 0 && (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs text-gray-500">Архив неактивных версий ({archivedDocs.length})</summary>
                          <div className="mt-1.5 space-y-1 max-h-64 overflow-y-auto">
                            {archivedDocs.map((file) => (
                              <div key={file.id} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-gray-50 border border-gray-200 rounded px-2 py-1.5">
                                <button
                                  type="button"
                                  onClick={() => downloadProcurementFile(file).catch((e) => setError(getErrorMessage(e)))}
                                  className="inline-flex items-center gap-1 text-gray-600 hover:underline text-left min-w-0"
                                  title={file.originalName}
                                >
                                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{file.originalName}</span>
                                </button>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] text-gray-400">{formatDateTime(file.createdAt)}</span>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-200 text-gray-600 whitespace-nowrap">неактивен</span>
                                  <button
                                    type="button"
                                    className="text-[11px] text-blue-600 hover:underline"
                                    onClick={() => setDocHistory({ requestId: rq.id, requestNumber: rq.number, versionId: file.id, mode: 'table' })}
                                  >
                                    Таблица
                                  </button>
                                  <button
                                    type="button"
                                    className="text-[11px] text-blue-600 hover:underline"
                                    onClick={() => setDocHistory({ requestId: rq.id, requestNumber: rq.number, versionId: file.id, mode: 'compare' })}
                                  >
                                    Сравнить с текущей
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                    <div className="border border-gray-200 rounded-lg p-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Загруженные документы</p>
                      </div>
                      {renderFiles(customFiles, (file) => deleteFileMutation.mutate(file.id))}
                      <p className="text-xs text-gray-400 mt-2">Можно приложить собственный файл рассылки (PDF/XLSX) — он не заменяет документ системы.</p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs min-w-[900px]">
                      <thead className="bg-gray-50 text-gray-500 uppercase">
                        <tr>
                          <th className="px-2 py-2 text-left">Исполнитель</th>
                          <th className="px-2 py-2 text-left">Статус</th>
                          <th className="px-2 py-2 text-left">КП производителя</th>
                          <th className="px-2 py-2 text-left">Отправлено</th>
                          <th className="px-2 py-2 text-left">Ответ</th>
                          <th className="px-2 py-2 text-left">Комментарий</th>
                          <th className="px-2 py-2 text-right">Действия</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {(rq.recipients || []).map((recipient) => {
                          const rpst = statusOf(RFQ_RECIPIENT_STATUSES, recipient.status)
                          const linkedQuote = recipient.quotation || null
                          return (
                            <tr key={recipient.id}>
                              <td className="px-2 py-2 font-medium text-gray-800">{recipient.supplier?.name || '—'}</td>
                              <td className="px-2 py-2"><StatusBadge label={rpst.label} className={rpst.className} /></td>
                              <td className="px-2 py-2">
                                {linkedQuote ? (
                                  <div className="text-xs space-y-1">
                                    <Link to={`/quotations/${linkedQuote.id}`} className="font-medium text-blue-700 hover:underline">
                                      {linkedQuote.quotationNumber}
                                    </Link>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {(() => {
                                        const qst = statusOf(QUOTATION_STATUSES, linkedQuote.status)
                                        return <StatusBadge label={qst.label} className={qst.className} />
                                      })()}
                                      {linkedQuote._count?.files ? (
                                        <span className="text-[11px] text-gray-400">файлов: {linkedQuote._count.files}</span>
                                      ) : null}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-gray-400">—</span>
                                )}
                              </td>
                              <td className="px-2 py-2 text-gray-500">{formatDate(recipient.sentAt)}</td>
                              <td className="px-2 py-2 text-gray-500">{formatDate(recipient.respondedAt)}</td>
                              <td className="px-2 py-2 text-gray-600">{recipient.comment || '—'}</td>
                              <td className="px-2 py-2">
                                <div className="flex justify-end gap-1.5 flex-wrap">
                                  {recipient.status !== 'received' && (
                                    <button
                                      type="button"
                                      onClick={() => markRecipient(recipient.id, 'received', recipient.supplier?.name || '')}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-green-200 text-green-700 hover:bg-green-50"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Ответ получен
                                    </button>
                                  )}
                                  {recipient.status !== 'declined' && (
                                    <button
                                      type="button"
                                      onClick={() => markRecipient(recipient.id, 'declined', recipient.supplier?.name || '')}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50"
                                    >
                                      <XCircle className="w-3.5 h-3.5" /> Отказ
                                    </button>
                                  )}
                                  {recipient.status !== 'sent' && (
                                    <button
                                      type="button"
                                      onClick={() => markRecipient(recipient.id, 'sent')}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-200 text-gray-600 hover:bg-gray-50"
                                    >
                                      <RefreshCw className="w-3.5 h-3.5" /> Сбросить
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {tab === 'quotes' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-gray-900">Карта «КП и сравнение»</h3>
              <p className="text-xs text-gray-500 mt-0.5">Загрузите КП исполнителя (PDF/скан), заполните позиции и выберите производителя по строкам Part List — сравнение и формирование заказов находятся в этой же карте.</p>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button className={btnPrimary} onClick={openQuote} disabled={partList.lines.length === 0 || suppliers.length === 0}>
                <Plus className="w-4 h-4" /> Добавить КП
              </button>
              <button
                className={btnSecondary}
                onClick={() => createOrdersMutation.mutate()}
                disabled={createOrdersMutation.isPending || partList.lines.length === 0}
                title="Создать заказы по выбранным для строк КП (один заказ на каждого производителя)"
              >
                <ShoppingCart className="w-4 h-4" /> {createOrdersMutation.isPending ? 'Формирование...' : 'Сформировать заказы'}
              </button>
            </div>
          </div>

          {partList.quotations.length === 0 ? (
            <div className="border border-dashed border-gray-300 rounded-lg p-10 text-center text-sm text-gray-500">
              КП ещё не добавлены. Нажмите «Добавить КП», приложите файл и укажите цены по строкам Part List.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {partList.quotations.map((q) => {
                const qst = statusOf(QUOTATION_STATUSES, q.status)
                const qRate = quotationCurrencyRate(q, rates)
                const qRateFixed = hasFixedQuotationRate(q)
                const quoteLocked = quoteIsLocked(q)
                return (
                  <div key={q.id} className="border border-gray-200 rounded-lg p-4 bg-gray-50/40">
                    <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                      <div>
                        <p className="font-semibold text-gray-900">{q.supplier?.name || '—'}</p>
                        <p className="text-xs text-gray-500">
                          КП {q.quotationNumber} от {formatDate(q.quotationDate)}
                          {q.quoteRequest ? ` · по рассылке ${q.quoteRequest.number}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge label={qst.label} className={qst.className} />
                        <select
                          className="px-2 py-1 border border-gray-300 rounded text-xs bg-white disabled:bg-gray-100 disabled:text-gray-400"
                          value={q.status}
                          disabled={quoteLocked}
                          onChange={(e) => updateQuoteStatusMutation.mutate({ quotationId: q.id, status: e.target.value })}
                          title={quoteLocked ? 'КП заблокировано после согласования/отклонения или создания заказа' : 'Статус согласования КП'}
                        >
                          {toOptions(QUOTATION_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-gray-600 mb-3">
                      <div>
                        <span className="text-gray-400">Сумма КП:</span>{' '}
                        <b className="text-gray-800">
                          {q.totalAmount != null
                            ? q.currency && q.currency !== 'RUB'
                              ? formatMoney(Number(q.totalAmount) * qRate, 'RUB')
                              : formatMoney(q.totalAmount, q.currency)
                            : '—'}
                        </b>
                        {q.totalAmount != null && q.currency && q.currency !== 'RUB' && (
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            {formatMoney(q.totalAmount, q.currency)} · 1 {q.currency} = {qRate.toLocaleString('ru-RU', { maximumFractionDigits: 4 })} ₽{qRateFixed ? ' (зафиксирован в КП)' : ' (текущий)'}
                          </p>
                        )}
                      </div>
                      <div><span className="text-gray-400">Lead time:</span> {q.deliveryDays != null ? `${q.deliveryDays} дн.` : '—'}</div>
                      <div><span className="text-gray-400">Действует до:</span> {q.validUntil ? formatDate(q.validUntil) : '—'}</div>
                      <div><span className="text-gray-400">Позиций:</span> {q.items?.length || 0}</div>
                    </div>
                    {q.notes && <p className="text-xs text-gray-600 mb-3 whitespace-pre-wrap">{q.notes}</p>}
                    <div className="mb-3">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Файлы КП</p>
                        <label className="text-xs text-blue-600 hover:underline cursor-pointer">
                          + загрузить файл (Excel/CSV — с выбором полей)
                          <input type="file" accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => onFileInput(e, (file) => acceptQuoteFile(q, file))} />
                        </label>
                      </div>
                      {renderFiles(q.files, (file) => deleteFileMutation.mutate(file.id))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        className={`${btnSecondary} px-3 py-1.5 text-xs`}
                        onClick={() => openEditQuote(q)}
                        disabled={quoteLocked}
                        title={quoteLocked ? 'КП заблокировано после согласования/отклонения или создания заказа' : 'Редактировать карточку КП'}
                      >
                        <Pencil className="w-3.5 h-3.5" /> Редактировать
                      </button>
                      <button className={`${btnSecondary} px-3 py-1.5 text-xs`} onClick={() => openQuoteItems(q)}>
                        <Pencil className="w-3.5 h-3.5" /> Позиции КП
                      </button>
                      <button
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
                        disabled={quoteLocked}
                        title={quoteLocked ? 'КП заблокировано' : undefined}
                        onClick={() => { if (window.confirm(`Удалить КП ${q.quotationNumber}?`)) deleteQuoteMutation.mutate(q.id) }}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Удалить
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {partList.lines.length > 0 && partList.quotations.length > 0 && (
            <div className={compareFullscreen ? 'fixed inset-0 z-[80] bg-white p-5 flex flex-col overflow-hidden' : 'border border-gray-200 rounded-lg p-4'}>
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3 shrink-0">
                <div>
                  <h3 className="font-semibold text-gray-900">Лист сравнения Part List и КП</h3>
                  <p className="text-xs text-gray-500 mt-0.5">Для каждой строки видно, есть ли она в КП, ревизия, цену (с конвертацией в ₽) и расхождение по итоговому количеству. При импорте Excel/CSV лишние строки удаляются, сопоставляются только выбранные поля. В последнем столбце выберите производителя/КП для заказа.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-xs text-gray-700">
                    <input type="checkbox" checked={compareOnlyDiff} onChange={(e) => setCompareOnlyDiff(e.target.checked)} className="accent-blue-600" />
                    Только расхождения
                  </label>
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
                  Показано: <b className="text-gray-700">{compareFilteredRows.length}</b> из {compareAllRows.length}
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
                    Сортировка: {compareColumns.find((c) => c.key === compareSort.key)?.label || compareSort.key}{' '}
                    {compareSort.direction === 'asc' ? 'А > Я' : 'Я > А'}
                  </span>
                )}
              </div>
              <div className={`overflow-auto border border-gray-200 rounded-lg ${compareFullscreen ? 'flex-1 min-h-0' : ''}`}>
                <table className="w-full text-xs min-w-[1000px]">
                  <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                    <tr>
                      {compareColumns.map((col) => (
                        <th
                          key={col.key}
                          className={`px-2 py-2 border-l border-gray-200 first:border-l-0 whitespace-nowrap ${col.numeric ? 'text-right' : 'text-left'}`}
                        >
                          <div className={`flex items-center gap-1 ${col.numeric ? 'justify-end' : ''}`}>
                            <span>{col.label}</span>
                            <ColumnFilterMenu
                              label={col.label}
                              values={compareColumnValues[col.key] || []}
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
                    {compareFilteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={compareColumns.length} className="px-4 py-6 text-center text-sm text-gray-500">
                          Нет строк по заданным фильтрам
                        </td>
                      </tr>
                    ) : (
                      compareFilteredRows.map(({ line, index }) => {
                        const totalQty = line.totalQuantity ?? line.quantity
                        const factor = Number(line.safetyFactor ?? 1)
                        return (
                          <tr key={line.id} className="align-top">
                            <td className="px-2 py-2 text-gray-500">{index + 1}</td>
                            <td className="px-2 py-2 font-mono text-gray-700">{line.decimalNumber}</td>
                            <td className="px-2 py-2 text-gray-800">{line.name}</td>
                            <td className="px-2 py-2 text-right">
                              <div className="font-medium">{totalQty}</div>
                              <div className="text-[10px] text-gray-400">{line.quantity} × {factor}</div>
                            </td>
                            {partList.quotations.map((q) => {
                              const item =
                                q.items?.find((i) => i.partListLineId === line.id) ||
                                q.items?.find((i) => i.decimalNumber && i.decimalNumber.toLowerCase() === line.decimalNumber.toLowerCase())
                              const qRate = quotationCurrencyRate(q, rates)
                              const extended = item
                                ? item.extendedTotal != null
                                  ? Number(item.extendedTotal)
                                  : item.unitCost != null && item.quantity != null
                                    ? Number(item.unitCost) * Number(item.quantity)
                                    : null
                                : null
                              return (
                                <td key={q.id} className="px-2 py-2 border-l border-gray-100 whitespace-nowrap">
                                  {!item ? (
                                    <span className="text-red-600">нет в КП</span>
                                  ) : (
                                    <div className="space-y-1">
                                      <div>
                                        <div className="text-[10px] text-gray-400">Цена в КП за единицу</div>
                                        <div className="text-gray-900 font-semibold">
                                          {item.unitCost != null
                                            ? formatMoney(Number(item.unitCost) * qRate, 'RUB')
                                            : <span className="text-amber-600">цена не указана</span>}
                                        </div>
                                        {item.unitCost != null && q.currency && q.currency !== 'RUB' && (
                                          <div className="text-[10px] text-gray-500">
                                            {formatMoney(item.unitCost, q.currency)} / ед.
                                          </div>
                                        )}
                                      </div>
                                      <div>
                                        <div className="text-[10px] text-gray-400">Цена в КП итого</div>
                                        <div className="text-gray-900 font-semibold">
                                          {extended != null
                                            ? formatMoney(extended * qRate, 'RUB')
                                            : <span className="text-amber-600">не указано</span>}
                                        </div>
                                        {extended != null && q.currency && q.currency !== 'RUB' && (
                                          <div className="text-[10px] text-gray-500">
                                            {formatMoney(extended, q.currency)}
                                          </div>
                                        )}
                                      </div>
                                      {item.revision && (
                                        <div className="text-[10px] text-gray-500">ревизия: {item.revision}</div>
                                      )}
                                      <div className="text-gray-500">
                                        кол-во: {item.quantity ?? '—'}
                                        {item.quantity != null && item.quantity !== totalQty && (
                                          <span className="ml-1 text-amber-600">≠ {totalQty}</span>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </td>
                              )
                            })}
                            <td className="px-2 py-2 border-l border-gray-100">
                              {(() => {
                                const winnerId = partList.decision?.selectedQuotationId || partList.selectedQuotationId
                                if (winnerId) {
                                  const winnerQuote = partList.quotations.find((q) => q.id === winnerId)
                                  return (
                                    <span className="inline-flex items-center px-2 py-1 rounded border border-gray-200 bg-gray-50 text-xs text-gray-700 w-full min-w-[190px]">
                                      {winnerQuote ? `${winnerQuote.supplier?.name || '—'} · ${winnerQuote.quotationNumber}` : '—'}
                                    </span>
                                  )
                                }
                                return (
                                  <select
                                    className="px-2 py-1 border border-gray-300 rounded text-xs bg-white w-full min-w-[190px]"
                                    value={line.selectedQuotationId || ''}
                                    onChange={(e) => selectQuotationMutation.mutate({ lineId: line.id, selectedQuotationId: e.target.value || null })}
                                  >
                                    <option value="">— не выбрано —</option>
                                    {partList.quotations.map((q) => (
                                      <option key={q.id} value={q.id}>{q.supplier?.name} · {q.quotationNumber}</option>
                                    ))}
                                  </select>
                                )
                              })()}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-2 shrink-0">
                <button
                  className={btnPrimary}
                  onClick={() => createOrdersMutation.mutate()}
                  disabled={createOrdersMutation.isPending || !partList.lines.some((l) => l.selectedQuotationId)}
                >
                  <ShoppingCart className="w-4 h-4" /> {createOrdersMutation.isPending ? 'Формирование...' : 'Сформировать заказы по выбранным КП'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'contract' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <div className="mb-4">
            <h3 className="font-semibold text-gray-900">Договор</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Заключение договора после решения КК/УЛ: номер договора, дата получения и файл (Excel или PDF).
            </p>
          </div>
          {!partList.decision ? (
            <div className="text-center py-8 text-sm text-gray-500">
              Сначала зафиксируйте решение КК/УЛ и выберите победителя.
              <div className="mt-3">
                <button type="button" className={btnSecondary} onClick={openDecisionModal}>
                  Оформить решение КК/УЛ
                </button>
              </div>
            </div>
          ) : (
            <ContractPanel
              partListId={partList.id}
              contract={partList.contract || null}
              onSaved={() => {
                qc.invalidateQueries({ queryKey: ['part-list', partList.id] })
                qc.invalidateQueries({ queryKey: ['part-list-workflow', partList.id] })
              }}
            />
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-gray-900">Заказы по Part List</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Один Part List может быть разбит на несколько заказов у разных производителей. Статус согласования и поставки ведётся в разделе «Заказы на закупку».
              </p>
            </div>
            <Link to="/purchase-orders" className={btnSecondary}><ExternalLink className="w-4 h-4" /> Открыть заказы</Link>
          </div>

          {partList.purchaseOrders.length === 0 ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center text-sm text-gray-500">
              Заказы ещё не сформированы. Выберите КП/производителя по строкам во вкладке «КП и сравнение» и нажмите «Сформировать заказы».
            </div>
          ) : (
            partList.purchaseOrders.map((order: PurchaseOrder) => (
              <div key={order.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <p className="font-semibold text-gray-900">{order.orderNumber}</p>
                    <p className="text-xs text-gray-500">
                      Производитель: {order.supplier?.name || order.quotation?.supplier?.name || '—'} · от {formatDate(order.orderDate)}
                      {order.quotation ? ` · КП ${order.quotation.quotationNumber}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500">Поставок: {order.batches?.length || 0}</span>
                    <span className="text-sm font-semibold text-gray-900">{formatMoney(order.totalAmount, order.currency || 'RUB')}</span>
                  </div>
                </div>
                <div className="overflow-x-auto mb-3">
                  <table className="w-full text-xs min-w-[720px]">
                    <thead className="bg-gray-50 text-gray-500 uppercase">
                      <tr>
                        <th className="px-2 py-2 text-left">ID элемента</th>
                        <th className="px-2 py-2 text-left">Наименование</th>
                        <th className="px-2 py-2 text-right">Заказано</th>
                        <th className="px-2 py-2 text-right">Цена</th>
                        <th className="px-2 py-2 text-right">Получено</th>
                        <th className="px-2 py-2 text-left">Статус</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {(order.items || []).map((item) => (
                        <tr key={item.id}>
                          <td className="px-2 py-1.5 font-mono text-gray-700">{item.decimalNumber || item.item?.decimalNumber || '—'}</td>
                          <td className="px-2 py-1.5 text-gray-800">{item.name || item.item?.name || '—'}</td>
                          <td className="px-2 py-1.5 text-right">{item.quantityOrdered}</td>
                          <td className="px-2 py-1.5 text-right">{item.unitPrice != null ? formatMoney(item.unitPrice, order.currency || 'RUB') : '—'}</td>
                          <td className="px-2 py-1.5 text-right">{item.quantityReceived}</td>
                          <td className="px-2 py-1.5 text-gray-500">{item.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-2">
                  {(order.batches || []).length === 0 ? (
                    <p className="text-xs text-gray-500">Поставки (партии) по заказу ещё не созданы — добавьте их в разделе «Поставки».</p>
                  ) : (
                    (order.batches || []).map((batch) => {
                      const bst = statusOf(BATCH_STATUSES, batch.status)
                      return (
                        <div key={batch.id} className="border border-gray-200 rounded-lg p-3">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-sm font-medium text-gray-800">
                              Партия №{batch.batchNumber} {batch.batchDate ? `от ${formatDate(batch.batchDate)}` : ''}
                              <span className="ml-2 text-xs font-normal text-gray-500">вес: {formatWeight(batch.weight)}</span>
                            </span>
                            <StatusBadge label={bst.label} className={bst.className} />
                          </div>
                          {(batch.items || []).length === 0 ? (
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
                                {(batch.items || []).map((bi) => {
                                  const bist = statusOf(BATCH_ITEM_STATUSES, bi.status)
                                  return (
                                    <tr key={bi.id} className="border-t border-gray-100">
                                      <td className="py-1 font-mono text-gray-700">{bi.decimalNumber || bi.item?.decimalNumber || '—'}</td>
                                      <td className="py-1 text-gray-700">{bi.name || bi.item?.name || '—'}</td>
                                      <td className="py-1 text-right">{bi.quantityExpected}</td>
                                      <td className="py-1 text-right">{bi.quantityReceived}</td>
                                      <td className="py-1 pl-2"><span className={`px-1.5 py-0.5 rounded ${bist.className}`}>{bist.label}</span></td>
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
            ))
          )}
        </div>
      )}

      <ProcurementWorkflowModal
        open={workflowOpen}
        data={workflow || null}
        onClose={() => setWorkflowOpen(false)}
        onAction={handleWorkflowAction}
        actionDisabled={createOrdersMutation.isPending || decisionMutation.isPending}
      />

      <Modal open={decisionOpen} title="Решение КК/УЛ и выбор КП" onClose={() => setDecisionOpen(false)} wide>
        <div className="space-y-4">
          <ErrorBox message={error} />
          <p className="text-xs text-gray-500">
            На один Part List выбирается одно КП. Заказ в закупку можно создать только после фиксации решения.
          </p>
          <FormField label="КП победителя" required>
            <select
              className={inputCls}
              value={decisionForm.selectedQuotationId}
              onChange={(e) => {
                const nextId = e.target.value
                const selected = partList.quotations.find((q) => q.id === nextId)
                setDecisionForm((prev) => ({
                  ...prev,
                  selectedQuotationId: nextId,
                  decisionType: selected?.decisionType || prev.decisionType,
                  procurementMethod: selected?.procurementMethod || '',
                }))
              }}
            >
              <option value="">— выберите КП —</option>
              {partList.quotations.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.quotationNumber} · {q.supplier?.name || ''} · {formatMoney(q.totalAmount, q.currency)}
                </option>
              ))}
            </select>
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Тип решения" required>
              <select className={inputCls} value={decisionForm.decisionType} onChange={(e) => setDecisionForm({ ...decisionForm, decisionType: e.target.value })}>
                {toOptions(DECISION_TYPES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Способ закупки">
              <select className={inputCls} value={decisionForm.procurementMethod} onChange={(e) => setDecisionForm({ ...decisionForm, procurementMethod: e.target.value })}>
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
              disabled={!decisionForm.selectedQuotationId || decisionMutation.isPending}
              onClick={() => decisionMutation.mutate()}
            >
              {decisionMutation.isPending ? 'Сохранение...' : 'Сохранить решение'}
            </button>
          </div>
        </div>
      </Modal>

      <DocumentVersionsModal
        title="Версии Part List"
        url={`/api/part-lists/${id}/versions`}
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
      />

      <Modal open={metaOpen} title="Редактировать Part List" onClose={() => setMetaOpen(false)} wide>
        <form
          onSubmit={(e) => { e.preventDefault(); updateMetaMutation.mutate() }}
          className="space-y-4"
        >
          <ErrorBox message={error} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Номер Part List" required>
              <input className={inputCls} value={metaForm.number} disabled={locked} onChange={(e) => setMetaForm({ ...metaForm, number: e.target.value })} />
            </FormField>
            <FormField label="Партия (комплектов)" required>
              <input type="number" min={1} className={inputCls} value={metaForm.batchSize} disabled={locked} onChange={(e) => setMetaForm({ ...metaForm, batchSize: Number(e.target.value) })} />
            </FormField>
            <FormField label="Волна закупки">
              <select className={inputCls} value={metaForm.waveId} disabled={locked} onChange={(e) => setMetaForm({ ...metaForm, waveId: e.target.value })}>
                <option value="">Без волны</option>
                {(partList.model.waves || []).map((w) => (
                  <option key={w.id} value={w.id}>Волна №{w.waveNumber} · {w.instancesCount} компл. · {statusOf(WAVE_STATUSES, w.status).label}</option>
                ))}
              </select>
            </FormField>
            <FormField label="Статус">
              <select className={inputCls} value={metaForm.status} onChange={(e) => setMetaForm({ ...metaForm, status: e.target.value })}>
                {toOptions(PART_LIST_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Срок ответа по рассылке">
              <input type="date" className={inputCls} value={metaForm.deadline} disabled={locked} onChange={(e) => setMetaForm({ ...metaForm, deadline: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Комментарий">
            <textarea className={inputCls} rows={3} value={metaForm.notes} disabled={locked} onChange={(e) => setMetaForm({ ...metaForm, notes: e.target.value })} />
          </FormField>
          {locked ? (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Part List заблокирован после отправки — доступна только смена статуса. Изменения состава фиксируются в новой версии.
            </p>
          ) : (
            <p className="text-xs text-gray-500">Изменение размера партии не пересчитывает уже добавленные строки автоматически — при необходимости поправьте количество в строках.</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setMetaOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={updateMetaMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={addLinesOpen}
        title="Добавить позиции из спецификации"
        onClose={() => { setAddLinesOpen(false); setSpecFullscreen(false) }}
        xwide
      >
        <div className={specFullscreen ? 'fixed inset-0 z-[80] bg-white p-5 flex flex-col overflow-hidden' : 'space-y-4'}>
          {specFullscreen && (
            <div className="flex items-center justify-between mb-3 shrink-0">
              <h3 className="text-base font-semibold text-gray-900">Добавить позиции из спецификации</h3>
              <button type="button" className={`${btnSecondary} px-3 py-1.5 text-xs`} onClick={() => setSpecFullscreen(false)}>
                <Minimize2 className="w-3.5 h-3.5" /> Свернуть
              </button>
            </div>
          )}
          <ErrorBox message={error} />
          <div className="text-xs text-gray-600 shrink-0">
            Версия: <b>{modelLabel(partList.model, partList.project.code)}</b>. Партия: <b>{partList.batchSize} экз.</b>. Отметьте узлы, подсборки или позиции; для подсборки/узла можно выбрать все позиции сразу, а фильтрами и сортировкой столбцов — оставить только нужное.
          </div>
          {!projectDetail ? (
            <LoadingBlock text="Загрузка спецификации..." />
          ) : !model ? (
            <p className="text-sm text-gray-500">В проекте не найдена модель Part List.</p>
          ) : (
            <>
              <div className="border border-gray-200 rounded-lg p-3 bg-blue-50/40 shrink-0">
                <p className="text-xs font-semibold text-gray-700 mb-2">Коэффициент запаса по типам элементов (применяется к выбранным строкам)</p>
                <div className="flex flex-wrap gap-3">
                  {specTypes.length === 0 ? (
                    <span className="text-xs text-gray-400">Типы элементов появятся после загрузки спецификации</span>
                  ) : (
                    specTypes.map((type) => (
                      <label key={type} className="inline-flex items-center gap-2 text-xs text-gray-700">
                        <span>{type}</span>
                        <input
                          type="number"
                          min={0.1}
                          step={0.1}
                          className="w-20 px-2 py-1 border border-gray-300 rounded text-xs bg-white text-right"
                          value={typeFactors[type] ?? 1}
                          onChange={(e) => {
                            const value = Number(e.target.value)
                            setTypeFactors((prev) => ({ ...prev, [type]: Number.isFinite(value) && value > 0 ? value : 1 }))
                          }}
                          title={`Коэффициент запаса для типа «${type}»`}
                        />
                      </label>
                    ))
                  )}
                </div>
                <p className="text-[11px] text-gray-500 mt-1.5">
                  Итого кол-во = кол-во в партию × коэффициент запаса с округлением вверх до ближайшего целого (например, 8,1 → 9). После добавления в Part List коэффициент и итоговое количество можно менять вручную по каждой строке — они пересчитываются взаимно.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                  <span>Показано: <b className="text-gray-700">{specFilteredRows.length}</b> из {specRows.length}</span>
                  <span>Выбрано: <b className="text-gray-700">{Object.keys(selection).length}</b></span>
                  {(specActiveFilterCount > 0 || specSort) && (
                    <button type="button" onClick={() => { setSpecFilters({}); setSpecSort(null) }} className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                      <X className="w-3 h-3" /> Сбросить фильтры и сортировку
                    </button>
                  )}
                  {specSort && (
                    <span>
                      Сортировка: {SPEC_PICK_COLUMNS.find((c) => c.key === specSort.key)?.label || specSort.key} {specSort.direction === 'asc' ? 'А > Я' : 'Я > А'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {specFullscreen ? (
                    <button type="button" className={`${btnSecondary} px-2.5 py-1.5 text-xs`} onClick={() => setSpecFullscreen(false)}>
                      <Minimize2 className="w-3.5 h-3.5" /> Свернуть таблицу
                    </button>
                  ) : (
                    <button type="button" className={`${btnSecondary} px-2.5 py-1.5 text-xs`} onClick={() => setSpecFullscreen(true)}>
                      <Maximize2 className="w-3.5 h-3.5" /> Развернуть таблицу
                    </button>
                  )}
                </div>
              </div>

              <div className={`border border-gray-200 rounded-lg overflow-auto ${specFullscreen ? 'flex-1 min-h-0' : 'max-h-[42vh]'}`}>
                <table className="w-full text-xs min-w-[1150px]">
                  <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                    <tr>
                      <th className="px-2 py-2 text-left whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={specAllVisibleSelected}
                            disabled={specSelectableVisibleKeys.length === 0}
                            onChange={() => togglePickKeys(specSelectableVisibleKeys, !specAllVisibleSelected)}
                            className="accent-blue-600"
                            title="Выбрать все показанные строки"
                          />
                          <span>Выбор</span>
                        </div>
                      </th>
                      {SPEC_PICK_COLUMNS.map((col) => (
                        <th key={col.key} className="px-2 py-2 text-left whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <span>{col.label}</span>
                            <ColumnFilterMenu
                              label={col.label}
                              values={specColumnValues[col.key] || []}
                              filter={specFilters[col.key]}
                              numeric={col.numeric}
                              sortDirection={specSort?.key === col.key ? specSort.direction : null}
                              onSort={(direction) => setSpecSort({ key: col.key, direction })}
                              onChange={(filter) =>
                                setSpecFilters((prev) => {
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
                    {specFilteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={SPEC_PICK_COLUMNS.length + 1} className="px-4 py-6 text-center text-sm text-gray-500">
                          {specRows.length === 0 ? 'В модели нет узлов и позиций. Импортируйте спецификацию NX.' : 'Нет строк по заданным фильтрам'}
                        </td>
                      </tr>
                    ) : (
                      specFilteredRows.map((row) => {
                        const exists = existingSourceKeys.has(row.key)
                        const checked = !!selection[row.key]
                        const factor = factorFor(row.type)
                        const total = ceilQty(row.line.quantity * factor)
                        const groupSelectable = (row.groupItemKeys || []).filter(
                          (key) => specVisibleKeys.has(key) && !existingSourceKeys.has(key),
                        )
                        const groupAllSelected =
                          groupSelectable.length > 0 && groupSelectable.every((key) => !!selection[key])
                        return (
                          <tr key={row.key} className={exists ? 'opacity-60' : 'hover:bg-gray-50'}>
                            <td className="px-2 py-2">
                              <input
                                type="checkbox"
                                checked={exists || checked}
                                disabled={exists}
                                onChange={() => togglePickRow(row)}
                                className="accent-blue-600"
                                title={exists ? 'Уже добавлено в Part List' : 'Выбрать строку'}
                              />
                            </td>
                            <td className="px-2 py-2 whitespace-nowrap">
                              <div className="flex items-center gap-1.5" style={{ paddingLeft: row.depth * 16 }}>
                                <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 text-[10px] uppercase">{row.kindLabel}</span>
                                {groupSelectable.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => togglePickKeys(groupSelectable, !groupAllSelected)}
                                    className="text-[10px] text-blue-600 hover:underline whitespace-nowrap"
                                    title="Выбрать/снять все позиции в этой подсборке (с учётом фильтра)"
                                  >
                                    {groupAllSelected ? 'снять все' : `все позиции (${groupSelectable.length})`}
                                  </button>
                                )}
                                {exists && <span className="text-[10px] text-gray-400">уже в Part List</span>}
                              </div>
                            </td>
                            <td className="px-2 py-2 font-mono text-gray-700 whitespace-nowrap">{row.line.decimalNumber}</td>
                            <td className="px-2 py-2 text-gray-800">{row.line.name}</td>
                            <td className="px-2 py-2 text-gray-600 whitespace-nowrap">{row.line.revision || '—'}</td>
                            <td className="px-2 py-2 text-gray-600 whitespace-nowrap">{row.type}</td>
                            <td className="px-2 py-2 text-right text-gray-600">{row.basePerOne}</td>
                            <td className="px-2 py-2 text-right text-gray-700">{row.line.quantity}</td>
                            <td className="px-2 py-2 text-right font-semibold text-gray-900">{total}</td>
                            <td className="px-2 py-2 text-gray-500 max-w-[280px]">{row.line.sourcePath}</td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 shrink-0">
            <span className="text-xs text-gray-500">Выбрано строк: {Object.keys(selection).length}</span>
            <div className="flex gap-2">
              <button type="button" className={btnSecondary} onClick={() => { setAddLinesOpen(false); setSpecFullscreen(false) }}>Отмена</button>
              <button
                type="button"
                className={btnPrimary}
                disabled={!Object.keys(selection).length || addLinesMutation.isPending}
                onClick={() => addLinesMutation.mutate()}
              >
                <Plus className="w-4 h-4" /> {addLinesMutation.isPending ? 'Добавление...' : `Добавить выбранные (${Object.keys(selection).length})`}
              </button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal open={lineModalOpen} title="Редактировать строку Part List" onClose={() => setLineModalOpen(false)}>
        <form
          onSubmit={(e) => { e.preventDefault(); updateLineMutation.mutate() }}
          className="space-y-4"
        >
          <ErrorBox message={error} />
          {editingLine && (
            <div className="text-sm text-gray-600">
              <p className="font-mono text-gray-800">{editingLine.decimalNumber}</p>
              <p>{editingLine.name}</p>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Кол-во (потребность на партию)" required>
              <input
                type="number"
                min={1}
                className={inputCls}
                value={lineForm.quantity}
                onChange={(e) => {
                  const qty = Math.max(1, Number(e.target.value) || 1)
                  const factor = lineForm.safetyFactor > 0 ? lineForm.safetyFactor : 1
                  setLineForm({ ...lineForm, quantity: qty, totalQuantity: ceilQty(qty * factor) })
                }}
              />
            </FormField>
            <FormField label="Коэффициент запаса" required>
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  className={inputCls}
                  value={lineForm.safetyFactor}
                  onChange={(e) => {
                    const factor = Number(e.target.value)
                    const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1
                    setLineForm({
                      ...lineForm,
                      safetyFactor: safeFactor,
                      totalQuantity: ceilQty(lineForm.quantity * safeFactor),
                    })
                  }}
                />
            </FormField>
            <FormField label="Итого кол-во" required>
              <input
                type="number"
                min={1}
                className={inputCls}
                value={lineForm.totalQuantity}
                onChange={(e) => {
                  const total = Math.max(1, Math.round(Number(e.target.value) || 1))
                  const factor = lineForm.quantity > 0 ? round4(total / lineForm.quantity) : lineForm.safetyFactor
                  setLineForm({ ...lineForm, totalQuantity: total, safetyFactor: factor > 0 ? factor : 1 })
                }}
              />
            </FormField>
          </div>
          <p className="text-xs text-gray-500">
            Итого кол-во = Кол-во × Коэффициент запаса с округлением вверх до ближайшего целого (8,1 → 9). При изменении итогового количества коэффициент пересчитывается автоматически, и наоборот.
          </p>
          <FormField label="Комментарий">
            <textarea className={inputCls} rows={3} value={lineForm.comment} onChange={(e) => setLineForm({ ...lineForm, comment: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setLineModalOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={updateLineMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>

      <Modal open={rfqOpen} title={existingRfq ? `Добавить исполнителей в рассылку ${existingRfq.number}` : 'Новая рассылка Part List исполнителям'} onClose={() => setRfqOpen(false)} wide>
        <form
          onSubmit={(e) => { e.preventDefault(); if (!rfqForm.supplierIds.length) { setError('Выберите хотя бы одного исполнителя'); return } createRfqMutation.mutate() }}
          className="space-y-4"
        >
          <ErrorBox message={error} />
          <FormField label="Исполнители (производители)" required>
            {suppliers.length === 0 ? (
              <p className="text-sm text-gray-500">Сначала добавьте производителей в разделе «Производители».</p>
            ) : (
              <div className="border border-gray-200 rounded-lg p-3 max-h-52 overflow-y-auto space-y-2">
                {suppliers.map((supplier) => {
                  const alreadySent = recipientSupplierIds.has(supplier.id)
                  return (
                    <label
                      key={supplier.id}
                      className={`flex items-center gap-2 text-sm text-gray-800 ${alreadySent ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <input
                        type="checkbox"
                        checked={rfqForm.supplierIds.includes(supplier.id)}
                        disabled={alreadySent}
                        onChange={() => toggleSupplier(supplier.id)}
                        className="accent-blue-600"
                      />
                      <span>{supplier.name}</span>
                      {supplier.contactPerson && <span className="text-xs text-gray-400">({supplier.contactPerson})</span>}
                      {alreadySent && <span className="text-[10px] text-gray-400">уже в рассылке</span>}
                    </label>
                  )
                })}
              </div>
            )}
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Срок ответа">
              <input type="date" className={inputCls} value={rfqForm.deadline} onChange={(e) => setRfqForm({ ...rfqForm, deadline: e.target.value })} />
            </FormField>
            <FormField label="Свой документ рассылки (необязательно)">
              <input type="file" className="block w-full text-sm text-gray-600" onChange={(e) => setRfqForm({ ...rfqForm, file: e.target.files?.[0] || null })} />
            </FormField>
          </div>
          <FormField label="Комментарий">
            <textarea className={inputCls} rows={2} value={rfqForm.notes} onChange={(e) => setRfqForm({ ...rfqForm, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setRfqOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={createRfqMutation.isPending || !rfqForm.supplierIds.length}>
              <Send className="w-4 h-4" /> {createRfqMutation.isPending ? 'Отправка...' : existingRfq ? 'Добавить и зафиксировать отправку' : 'Создать и зафиксировать отправку'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={quoteOpen}
        title={editingQuote ? 'Редактировать коммерческое предложение' : 'Новое коммерческое предложение'}
        onClose={() => { setQuoteOpen(false); setEditingQuote(null); setError(null) }}
        wide
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            if (!quoteForm.supplierId || !quoteForm.quotationNumber.trim() || !quoteForm.quotationDate) {
              setError('Укажите производителя, номер и дату КП')
              return
            }
            createQuoteMutation.mutate()
          }}
          className="space-y-4"
        >
          <ErrorBox message={error} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Производитель / исполнитель" required>
              <select className={inputCls} value={quoteForm.supplierId} onChange={(e) => setQuoteForm({ ...quoteForm, supplierId: e.target.value })}>
                <option value="">— выберите производителя —</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </FormField>
            <FormField label="По рассылке">
              <select className={inputCls} value={quoteForm.quoteRequestId} onChange={(e) => setQuoteForm({ ...quoteForm, quoteRequestId: e.target.value })}>
                <option value="">Без привязки к рассылке</option>
                {partList.quoteRequests.map((rq) => <option key={rq.id} value={rq.id}>{rq.number}</option>)}
              </select>
            </FormField>
            <FormField label="Номер КП" required>
              <input className={inputCls} value={quoteForm.quotationNumber} onChange={(e) => setQuoteForm({ ...quoteForm, quotationNumber: e.target.value })} />
            </FormField>
            <FormField label="Дата КП" required>
              <input type="date" className={inputCls} value={quoteForm.quotationDate} onChange={(e) => setQuoteForm({ ...quoteForm, quotationDate: e.target.value })} />
            </FormField>
            <FormField label="Статус согласования">
              <select className={inputCls} value={quoteForm.status} onChange={(e) => setQuoteForm({ ...quoteForm, status: e.target.value })}>
                {toOptions(QUOTATION_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
            <FormField label="Действует до">
              <input type="date" className={inputCls} value={quoteForm.validUntil} onChange={(e) => setQuoteForm({ ...quoteForm, validUntil: e.target.value })} />
            </FormField>
            <FormField label="Валюта суммы КП">
              <select className={inputCls} value={quoteForm.currency} onChange={(e) => handleQuoteCurrencyChange(e.target.value)}>
                <option value="RUB">RUB — Российский рубль</option>
                <option value="USD">USD — Доллар США</option>
                <option value="EUR">EUR — Евро</option>
                <option value="CNY">CNY — Юань</option>
              </select>
            </FormField>
            <FormField label="Lead time, дн.">
              <input type="number" min={0} className={inputCls} value={quoteForm.deliveryDays} onChange={(e) => setQuoteForm({ ...quoteForm, deliveryDays: e.target.value })} />
            </FormField>
            <FormField label={`Сумма (если указана в КП), ${quoteForm.currency}`}>
              <input type="number" min={0} step="0.01" className={inputCls} value={quoteForm.totalAmount} onChange={(e) => setQuoteForm({ ...quoteForm, totalAmount: e.target.value })} />
              <div className="mt-1 text-[11px] text-gray-500">
                {quoteForm.totalAmount.trim() !== '' && Number.isFinite(Number(quoteForm.totalAmount)) ? (
                  quoteForm.currency === 'RUB' ? (
                    <>Сумма в рублях: <b>{formatMoney(Number(quoteForm.totalAmount), 'RUB')}</b></>
                  ) : (
                    <>≈ <b>{formatMoney(convertAmount(Number(quoteForm.totalAmount), quoteForm.currency, 'RUB'), 'RUB')}</b> по курсу 1 {quoteForm.currency} = {rates[quoteForm.currency] ?? 1} ₽ (будет зафиксирован при создании КП). При смене валюты сумма пересчитывается по курсу.</>
                  )
                ) : (
                  <>Курсы системы: 1 USD = {rates.USD ?? 1} ₽ · 1 EUR = {rates.EUR ?? 1} ₽ · 1 CNY = {rates.CNY ?? 1} ₽. Курс фиксируется в момент создания КП.</>
                )}
              </div>
            </FormField>
            <FormField label={editingQuote ? 'Прикрепить файл КП (PDF/скан/Excel/CSV, необязательно)' : 'Файл КП (PDF/скан/Excel/CSV)'}>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg"
                className="block w-full text-sm text-gray-600"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null
                  setQuoteForm((prev) => ({ ...prev, file, fileMapping: null }))
                  if (file && isSpreadsheetQuoteFile(file)) {
                    setImportError(null)
                    setImportTarget({ quotation: null, file })
                  }
                }}
              />
              {editingQuote && (
                <p className="mt-1 text-[11px] text-gray-500">Существующие файлы КП сохраняются; новый файл будет добавлен к карточке.</p>
              )}
              {quoteForm.file && isSpreadsheetQuoteFile(quoteForm.file) && (
                <div className="mt-2 text-[11px] rounded border border-blue-200 bg-blue-50 px-2.5 py-2 text-blue-900 space-y-1">
                  {quoteForm.fileMapping ? (
                    <p>
                      Сопоставление полей настроено ({Object.values(quoteForm.fileMapping).filter((v) => v !== null && v !== undefined).length} полей).
                      Лишние строки, которых нет в Part List: <b>{quoteForm.skipUnmatched ? 'удаляются' : 'остаются'}</b>.
                    </p>
                  ) : (
                    <p>Для файла Excel/CSV настройте, какие колонки файла соответствуют полям КП.</p>
                  )}
                  <div className="flex gap-2 flex-wrap">
                    <button
                      type="button"
                      className="text-blue-700 hover:underline font-medium"
                      onClick={() => {
                        if (!quoteForm.file) return
                        setImportError(null)
                        setImportTarget({ quotation: null, file: quoteForm.file })
                      }}
                    >
                      {quoteForm.fileMapping ? 'Изменить сопоставление' : 'Настроить сопоставление'}
                    </button>
                    {quoteForm.fileMapping && (
                      <button
                        type="button"
                        className="text-gray-600 hover:underline"
                        onClick={() => setQuoteForm((prev) => ({ ...prev, fileMapping: null }))}
                      >
                        Сбросить
                      </button>
                    )}
                  </div>
                </div>
              )}
            </FormField>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={quoteForm.fillItems} onChange={(e) => setQuoteForm({ ...quoteForm, fillItems: e.target.checked })} className="accent-blue-600" />
            {editingQuote
              ? 'Перезаполнить позиции КП строками Part List (текущие позиции и цены будут заменены)'
              : 'Заполнить позиции КП строками Part List (итоговое количество из Part List, цены в валюте КП заполните вручную)'}
          </label>
          <FormField label="Комментарий">
            <textarea className={inputCls} rows={2} value={quoteForm.notes} onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => { setQuoteOpen(false); setEditingQuote(null); setError(null) }}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={createQuoteMutation.isPending}>
              {createQuoteMutation.isPending ? 'Сохранение...' : editingQuote ? 'Сохранить изменения' : 'Добавить КП'}
            </button>
          </div>
        </form>
      </Modal>

      <RfqDocumentVersionsModal
        open={!!docHistory}
        requestId={docHistory?.requestId || ''}
        requestNumber={docHistory?.requestNumber}
        initialVersionId={docHistory?.versionId}
        initialMode={docHistory?.mode || 'compare'}
        onClose={() => setDocHistory(null)}
      />

      <QuoteImportModal
        open={!!importTarget}
        file={importTarget?.file || null}
        title={importTarget?.quotation ? `Импорт позиций в КП ${importTarget.quotation.quotationNumber}` : 'Сопоставление полей КП'}
        confirmLabel={importTarget?.quotation ? 'Импортировать позиции' : 'Сохранить сопоставление'}
        onClose={() => { setImportTarget(null); setImportError(null) }}
        pending={importQuoteItemsMutation.isPending}
        error={importError}
        onConfirm={({ mapping, skipUnmatched }) => {
          if (!importTarget) return
          if (importTarget.quotation) {
            importQuoteItemsMutation.mutate({
              quotationId: importTarget.quotation.id,
              file: importTarget.file,
              mapping,
              skipUnmatched,
            })
            return
          }
          setQuoteForm((prev) => ({ ...prev, file: importTarget.file, fileMapping: mapping, skipUnmatched, fillItems: false }))
          setImportTarget(null)
          setImportError(null)
        }}
      />

      <Modal
        open={!!quoteItemsFor}
        title={quoteItemsFor ? `Позиции КП ${quoteItemsFor.quotationNumber}` : 'Позиции КП'}
        onClose={() => { setQuoteItemsFor(null); setQuoteItemsFullscreen(false) }}
        xwide
        fullscreen={quoteItemsFullscreen}
        headerActions={
          <button
            type="button"
            onClick={() => setQuoteItemsFullscreen((v) => !v)}
            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
            title={quoteItemsFullscreen ? 'Свернуть окно' : 'Развернуть на весь экран'}
          >
            {quoteItemsFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </button>
        }
      >
        {quoteItemsFor && (
          <div className={`space-y-4 ${quoteItemsFullscreen ? 'flex flex-col flex-1 min-h-0' : ''}`}>
            <ErrorBox message={quoteItemsError} />
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <p className="text-sm text-gray-600">
                Производитель: <b>{quoteItemsFor.supplier?.name || '—'}</b>. Сопоставьте строки КП со строками Part List и заполните цены.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={`${btnSecondary} px-3 py-1.5 text-xs`} onClick={fillQuoteItemsFromPartList}>
                  <RefreshCw className="w-3.5 h-3.5" /> Заполнить из Part List
                </button>
                <button
                  type="button"
                  className={`${btnSecondary} px-3 py-1.5 text-xs`}
                  onClick={() => setQuoteItemsFullscreen((v) => !v)}
                >
                  {quoteItemsFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  {quoteItemsFullscreen ? 'Свернуть таблицу' : 'Развернуть на весь экран'}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 shrink-0">
              <span>
                Показано: <b className="text-gray-700">{quoteItemDisplayRows.length}</b> из {quoteItemRows.length}
              </span>
              {(Object.keys(quoteItemsFilters).length > 0 || quoteItemsSort) && (
                <button
                  type="button"
                  onClick={() => { setQuoteItemsFilters({}); setQuoteItemsSort(null) }}
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                >
                  <X className="w-3 h-3" /> Сбросить фильтры и сортировку
                </button>
              )}
              {quoteItemsSort && (
                <span>
                  Сортировка: {QUOTE_ITEM_COLUMNS.find((c) => c.key === quoteItemsSort.key)?.label || quoteItemsSort.key}{' '}
                  {quoteItemsSort.direction === 'asc' ? 'А > Я' : 'Я > А'}
                </span>
              )}
            </div>
            <div className={`border border-gray-200 rounded-lg overflow-auto ${quoteItemsFullscreen ? 'flex-1 min-h-0' : 'max-h-[60vh]'}`}>
              <table className="w-full text-xs min-w-[1260px]">
                <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                  <tr>
                    {QUOTE_ITEM_COLUMNS.map((col) => (
                      <th
                        key={col.key}
                        className={`px-2 py-2 whitespace-nowrap ${col.numeric ? 'text-right' : 'text-left'}`}
                      >
                        <div className={`flex items-center gap-1 ${col.numeric ? 'justify-end' : ''}`}>
                          <span>{col.label}</span>
                          <ColumnFilterMenu
                            label={col.label}
                            values={quoteItemColumnValues[col.key] || []}
                            filter={quoteItemsFilters[col.key]}
                            numeric={col.numeric}
                            sortDirection={quoteItemsSort?.key === col.key ? quoteItemsSort.direction : null}
                            onSort={(direction) => setQuoteItemsSort({ key: col.key, direction })}
                            onChange={(filter) =>
                              setQuoteItemsFilters((prev) => {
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
                    <th className="px-2 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {quoteItemDisplayRows.length === 0 ? (
                    <tr>
                      <td colSpan={QUOTE_ITEM_COLUMNS.length + 1} className="px-4 py-6 text-center text-sm text-gray-500">
                        {quoteItemRows.length === 0 ? 'Позиций пока нет' : 'Нет строк по заданным фильтрам'}
                      </td>
                    </tr>
                  ) : (
                    quoteItemDisplayRows.map(({ row, index }) => {
                      const cost = row.unitCost !== '' ? Number(row.unitCost) : 0
                      const total = cost * (Number(row.quantity) || 0)
                      return (
                        <tr key={index} className="align-top">
                          <td className="px-2 py-1.5">
                            <select
                              className="w-full min-w-[220px] px-1.5 py-1 border border-gray-300 rounded text-xs bg-white"
                              value={row.partListLineId}
                              onChange={(e) => handleQuoteLineSelect(index, e.target.value)}
                            >
                              <option value="">— свободная строка —</option>
                              {partList.lines.map((line) => (
                                <option key={line.id} value={line.id}>{line.decimalNumber} — {line.name}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-1.5">
                            <input className="w-full min-w-[170px] px-1.5 py-1 border border-gray-300 rounded text-xs" value={row.decimalNumber} onChange={(e) => updateQuoteRow(index, { decimalNumber: e.target.value })} />
                          </td>
                          <td className="px-2 py-1.5">
                            <input className="w-full min-w-[70px] px-1.5 py-1 border border-gray-300 rounded text-xs" value={row.revision} onChange={(e) => updateQuoteRow(index, { revision: e.target.value })} />
                          </td>
                          <td className="px-2 py-1.5">
                            <input className="w-full min-w-[220px] px-1.5 py-1 border border-gray-300 rounded text-xs" value={row.name} onChange={(e) => updateQuoteRow(index, { name: e.target.value })} />
                          </td>
                          <td className="px-2 py-1.5">
                            <input type="number" min={1} className="w-full min-w-[70px] px-1.5 py-1 border border-gray-300 rounded text-xs text-right" value={row.quantity} onChange={(e) => updateQuoteRow(index, { quantity: Number(e.target.value) })} />
                          </td>
                          <td className="px-2 py-1.5">
                            <input type="number" min={0} step="0.01" className="w-full min-w-[120px] px-1.5 py-1 border border-gray-300 rounded text-xs text-right" value={row.unitCost} onChange={(e) => updateQuoteRow(index, { unitCost: e.target.value })} />
                          </td>
                          <td className="px-2 py-1.5 text-right text-gray-700 whitespace-nowrap">{row.unitCost !== '' && !Number.isNaN(cost) ? total.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) : '—'}</td>
                          <td className="px-2 py-1.5">
                            <input className="w-full min-w-[160px] px-1.5 py-1 border border-gray-300 rounded text-xs" value={row.remarks} onChange={(e) => updateQuoteRow(index, { remarks: e.target.value })} />
                          </td>
                          <td className="px-2 py-1.5">
                            <button type="button" onClick={() => setQuoteItemRows((prev) => prev.filter((_, i) => i !== index))} className="text-gray-400 hover:text-red-600" title="Удалить строку">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className={`${btnSecondary} px-3 py-1.5 text-xs self-start shrink-0`}
              onClick={() => setQuoteItemRows((prev) => [...prev, { partListLineId: '', decimalNumber: '', revision: '', name: '', quantity: 1, unitCost: '', remarks: '' }])}
            >
              <Plus className="w-3.5 h-3.5" /> Добавить строку
            </button>
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100 shrink-0">
              <button type="button" className={btnSecondary} onClick={() => { setQuoteItemsFor(null); setQuoteItemsFullscreen(false) }}>Отмена</button>
              <button type="button" className={btnPrimary} onClick={() => saveQuoteItemsMutation.mutate()} disabled={saveQuoteItemsMutation.isPending}>
                {saveQuoteItemsMutation.isPending ? 'Сохранение...' : 'Сохранить позиции КП'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!recipientAction}
        title={recipientAction?.status === 'received' ? 'Ответ исполнителя получен' : 'Отказ исполнителя'}
        onClose={() => { setRecipientAction(null); setRecipientComment('') }}
      >
        {recipientAction && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              recipientMutation.mutate({
                recipientId: recipientAction.recipientId,
                status: recipientAction.status,
                comment: recipientComment.trim() || undefined,
              })
            }}
            className="space-y-4"
          >
            <ErrorBox message={error} />
            <p className="text-sm text-gray-600">
              Исполнитель: <b className="text-gray-900">{recipientAction.supplierName || '—'}</b>
            </p>
            <FormField label="Комментарий к ответу (необязательно)">
              <textarea className={inputCls} rows={3} value={recipientComment} onChange={(e) => setRecipientComment(e.target.value)} autoFocus />
            </FormField>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className={btnSecondary} onClick={() => { setRecipientAction(null); setRecipientComment('') }}>Отмена</button>
              <button
                type="submit"
                className={recipientAction.status === 'received' ? btnPrimary : 'inline-flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm font-medium disabled:opacity-50'}
                disabled={recipientMutation.isPending}
              >
                {recipientMutation.isPending ? 'Сохранение...' : recipientAction.status === 'received' ? 'Зафиксировать «Ответ получен»' : 'Зафиксировать отказ'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </Layout>
  )
}