import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Search,
  XCircle,
  History,
  ClipboardList,
  FileText,
} from 'lucide-react'
import Layout from '../components/Layout'
import SpecHistoryModal from '../components/SpecHistoryModal'
import SpecJournalModal from '../components/SpecJournalModal'
import ReadinessModal from '../components/ReadinessModal'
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
import { formatDate, formatDateTime } from '../services/labels'

interface CoverageOrder {
  id: string
  orderNumber: string
  status: string
  supplierName?: string | null
  quantity: number
  waveId?: string | null
  waveNumber?: number | null
  isSupplementary?: boolean
}

interface CoveragePartList {
  id: string
  number: string
  status: string
  waveId?: string | null
  waveNumber?: number | null
  isSupplementary?: boolean
  quantity: number
  totalQuantity: number
  rfqNumbers: string[]
  quotationNumber?: string | null
  quotationStatus?: string | null
}

interface CoverageOccurrence {
  itemId: string
  nodeId: string
  nodeName: string
  subnodeId?: string | null
  subnodeCode: string
  subnodeName: string
  path: string
  quantityPerModel: number
}

interface FieldChange {
  label?: string
  oldValue?: string | number | boolean | null
  newValue?: string | number | boolean | null
}

interface SpecChange {
  type: 'added' | 'changed' | 'revision_changed' | 'removed'
  fields?: string[]
  fieldLabels?: string[]
  fieldChanges?: Record<string, FieldChange> | null
  message: string
  previousRevision?: string | null
  reason?: string | null
  changedAt?: string | null
  fileName?: string | null
  source?: 'import' | 'snapshot' | string
  changeVersion?: string | null
  review?: {
    id: string
    decision: 'accepted' | 'rejected'
    comment?: string | null
    reviewedAt: string
    reviewerName?: string | null
  } | null
}

interface AffectedPartList {
  id: string
  number: string
  status: string
  waveNumber?: number | null
  quantity: number
  totalQuantity: number
  quotationNumber?: string | null
  quotationStatus?: string | null
}

interface AffectedOrder {
  id: string
  orderNumber: string
  status: string
  supplierName?: string | null
  quantity: number
  expectedDeliveryDate?: string | null
  isOverdue?: boolean
}

interface CoverageItem {
  key: string
  decimalNumber: string
  revision: string
  name: string
  itemType?: string | null
  material?: string | null
  finish?: string | null
  quantityPerModel: number
  requiredQuantity: number
  orderedQuantity: number
  receivedQuantity?: number
  coveredInstances: number
  remainingQuantity: number
  status: string
  removed?: boolean
  excluded: boolean
  exclusion?: { id: string; reason: string; createdAt: string; updatedAt?: string } | null
  specChange?: SpecChange | null
  uploadedAt?: string | null
  changedAt?: string | null
  occurrences: CoverageOccurrence[]
  itemIds: string[]
  paths: string[]
  orders: CoverageOrder[]
  partLists: CoveragePartList[]
  affectedPartLists?: AffectedPartList[]
  affectedOrders?: AffectedOrder[]
  impactHint?: string | null
}

interface CoverageWave {
  id: string
  waveNumber: number
  instancesCount: number
  status: string
  isSupplementary: boolean
  createdAt: string
}

interface ModelCoverage {
  model: {
    id: string
    code: string
    fullCode?: string
    name: string
    instancesCount?: number
    project: { id: string; name: string; code: string }
    generation?: { id?: string; code: string; name?: string } | null
  }
  totals: {
    totalInstances: number
    regularWavesCount: number
    supplementaryWavesCount: number
    itemsTotal: number
    itemsExcluded: number
    itemsCovered: number
    itemsPartial: number
    itemsInProgress: number
    itemsRequiresReview: number
    itemsChangeRejected?: number
    itemsRemoved?: number
    itemsNotStarted: number
    itemsNoDemand: number
  }
  waves: CoverageWave[]
  exclusions: { id: string; decimalNumber: string; revision: string; reason: string; createdAt: string }[]
  specChanges: {
    hasSnapshot: boolean
    capturedAt?: string | null
    source?: string | null
    added: any[]
    changed: any[]
    removed: any[]
  }
  lastImport?: {
    id: string
    fileName?: string | null
    sourceSheet?: string | null
    importedAt: string
    stats?: any
    changes?: {
      baseline?: boolean
      added?: any[]
      changed?: any[]
      removed?: any[]
    } | null
  } | null
  partLists: {
    id: string
    number: string
    status: string
    batchSize: number
    waveId?: string | null
    waveNumber?: number | null
    isSupplementary?: boolean
    createdAt: string
  }[]
  items: CoverageItem[]
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  covered: { label: 'Отработано', className: 'bg-green-100 text-green-700' },
  partial: { label: 'Заказано частично', className: 'bg-amber-100 text-amber-800' },
  in_rfq: { label: 'В рассылке', className: 'bg-blue-100 text-blue-700' },
  quote_accepted: { label: 'КП согласовано', className: 'bg-purple-100 text-purple-700' },
  not_started: { label: 'Не отработано', className: 'bg-gray-100 text-gray-600' },
  excluded: { label: 'Исключено', className: 'bg-gray-200 text-gray-600' },
  requires_review: { label: 'Требует пересмотра', className: 'bg-red-100 text-red-700' },
  change_rejected: { label: 'Изменение отклонено', className: 'bg-rose-100 text-rose-700' },
  removed: { label: 'Удалена из спецификации', className: 'bg-gray-200 text-gray-600' },
  no_demand: { label: 'Нет волн', className: 'bg-gray-100 text-gray-500' },
}

const STATUS_ORDER = [
  'not_started',
  'requires_review',
  'change_rejected',
  'partial',
  'in_rfq',
  'quote_accepted',
  'covered',
  'excluded',
  'removed',
  'no_demand',
]

const formatQty = (value: number) => {
  if (!Number.isFinite(value)) return '0'
  return Number.isInteger(value) ? String(value) : value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
}

const ceilQty = (value: number) => Math.ceil(value - 1e-9)

type CoverageColumnKey =
  | 'status'
  | 'decimalNumber'
  | 'name'
  | 'revision'
  | 'changedAt'
  | 'itemType'
  | 'quantityPerModel'
  | 'requiredQuantity'
  | 'orderedQuantity'
  | 'coveredInstances'
  | 'remainingQuantity'
  | 'occurrences'

const COVERAGE_COLUMNS: { key: CoverageColumnKey; label: string; numeric?: boolean; align: 'left' | 'right' | 'center' }[] = [
  { key: 'status', label: 'Статус', align: 'left' },
  { key: 'decimalNumber', label: 'ID элемента', align: 'left' },
  { key: 'name', label: 'Наименование', align: 'left' },
  { key: 'revision', label: 'Ревизия', align: 'left' },
  { key: 'changedAt', label: 'Дата изменения', align: 'left' },
  { key: 'itemType', label: 'Тип элемента', align: 'left' },
  { key: 'quantityPerModel', label: 'Норма на 1 компл.', numeric: true, align: 'right' },
  { key: 'requiredQuantity', label: 'Требуется', numeric: true, align: 'right' },
  { key: 'orderedQuantity', label: 'Заказано', numeric: true, align: 'right' },
  { key: 'coveredInstances', label: 'Хватает на компл.', numeric: true, align: 'right' },
  { key: 'remainingQuantity', label: 'Остаток', numeric: true, align: 'right' },
  { key: 'occurrences', label: 'Вхождений', numeric: true, align: 'center' },
]

const columnTextAlign = (align: 'left' | 'right' | 'center') =>
  align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
const columnJustify = (align: 'left' | 'right' | 'center') =>
  align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : ''

function coverageCellText(item: CoverageItem, key: CoverageColumnKey): string {
  switch (key) {
    case 'status':
      return STATUS_META[item.status]?.label || item.status
    case 'decimalNumber':
      return item.decimalNumber || ''
    case 'name':
      return item.name || ''
    case 'revision':
      return item.revision || ''
    case 'changedAt': {
      const changedAt = item.specChange?.changedAt || item.changedAt
      return changedAt ? formatDateTime(changedAt) : ''
    }
    case 'itemType':
      return item.itemType || ''
    case 'quantityPerModel':
      return String(item.quantityPerModel ?? '')
    case 'requiredQuantity':
      return String(item.requiredQuantity ?? '')
    case 'orderedQuantity':
      return String(item.orderedQuantity ?? '')
    case 'coveredInstances':
      return String(item.coveredInstances ?? '')
    case 'remainingQuantity':
      return String(item.remainingQuantity ?? '')
    case 'occurrences':
      return String(item.occurrences?.length ?? 0)
    default:
      return ''
  }
}

const formatChangeValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет'
  const text = String(value)
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const parsed = new Date(text)
    if (!Number.isNaN(parsed.getTime())) return formatDateTime(text)
  }
  return text
}

const getChangeNote = (item: CoverageItem, keys: string[]): string | null => {
  const fieldChanges = item.specChange?.fieldChanges
  if (fieldChanges) {
    for (const key of keys) {
      const change = fieldChanges[key]
      if (!change) continue
      const oldValue = formatChangeValue(change.oldValue)
      const newValue = formatChangeValue(change.newValue)
      if (oldValue !== newValue) return `${oldValue} → ${newValue}`
    }
  }
  if (keys.includes('revision') && item.specChange?.previousRevision && item.specChange.previousRevision !== item.revision) {
    return `${item.specChange.previousRevision} → ${item.revision}`
  }
  return null
}

const hasItemChanges = (item: CoverageItem) => Boolean(item.specChange)

const buildPartListLine = (item: CoverageItem, batchSize: number, safetyFactor = 1) => {
  const quantity = Math.max(1, Math.round(item.quantityPerModel * batchSize))
  const factor = Number.isFinite(safetyFactor) && safetyFactor > 0 ? safetyFactor : 1
  const sourceId = item.occurrences.length === 1 ? item.occurrences[0].itemId : undefined
  const sourcePath = item.paths.join('; ').slice(0, 1000) || undefined
  return {
    sourceType: 'item',
    sourceId,
    sourcePath,
    decimalNumber: item.decimalNumber,
    name: item.name,
    revision: item.revision || undefined,
    itemType: item.itemType || undefined,
    material: item.material || undefined,
    finish: item.finish || undefined,
    quantity,
    specQuantityPerInstance: item.quantityPerModel,
    safetyFactor: factor,
    totalQuantity: Math.max(1, ceilQty(quantity * factor)),
    comment: item.specChange?.message || undefined,
  }
}

export default function ModelCoveragePage() {
  const { modelId } = useParams<{ modelId: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [view, setView] = useState<'summary' | 'tree'>('summary')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [nodeFilter, setNodeFilter] = useState('')
  const [onlyChanged, setOnlyChanged] = useState(false)
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilter>>({})
  const [coverageSort, setCoverageSort] = useState<ColumnSort | null>(null)
  const [tableFullscreen, setTableFullscreen] = useState(false)
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({})
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [journalOpen, setJournalOpen] = useState(false)
  const [readinessOpen, setReadinessOpen] = useState(false)
  const [reviewTarget, setReviewTarget] = useState<{ item: CoverageItem; decision: 'accepted' | 'rejected' } | null>(null)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState<string | null>(null)

  const [excludeOpen, setExcludeOpen] = useState(false)
  const [excludeTargets, setExcludeTargets] = useState<CoverageItem[]>([])
  const [excludeReason, setExcludeReason] = useState('')
  const [excludeError, setExcludeError] = useState<string | null>(null)

  const [addOpen, setAddOpen] = useState(false)
  const [addMode, setAddMode] = useState<'existing' | 'new'>('existing')
  const [targetPartListId, setTargetPartListId] = useState('')
  const [waveChoice, setWaveChoice] = useState<string>('__new__')
  const [newWaveNumber, setNewWaveNumber] = useState(1)
  const [newWaveInstances, setNewWaveInstances] = useState(1)
  const [newWaveSupplementary, setNewWaveSupplementary] = useState(false)
  const [batchSize, setBatchSize] = useState(1)
  const [addItems, setAddItems] = useState<CoverageItem[]>([])
  const [addTypeFactors, setAddTypeFactors] = useState<Record<string, number>>({})
  const [addError, setAddError] = useState<string | null>(null)

  const queryKey = ['model-coverage', modelId]
  const { data: coverage, isLoading, error: loadError } = useQuery({
    queryKey,
    queryFn: async () => (await api.get<ModelCoverage>(`/api/models/${modelId}/coverage`)).data,
    enabled: !!modelId,
  })

  useEffect(() => {
    if (!coverage) return
    const keys = new Set(coverage.items.map((item) => item.key))
    setSelectedKeys((prev) => {
      const next: Record<string, boolean> = {}
      for (const [key, value] of Object.entries(prev)) {
        if (value && keys.has(key)) next[key] = true
      }
      return next
    })
  }, [coverage])

  const invalidate = () => qc.invalidateQueries({ queryKey })

  const setExclusionMutation = useMutation({
    mutationFn: async ({ items, reason }: { items: CoverageItem[]; reason: string }) => {
      for (const item of items) {
        await api.put(`/api/models/${modelId}/coverage/exclusions`, {
          decimalNumber: item.decimalNumber,
          revision: item.revision,
          reason,
        })
      }
    },
    onSuccess: () => {
      setExcludeOpen(false)
      setExcludeTargets([])
      setExcludeReason('')
      setExcludeError(null)
      setError(null)
      setNotice('Позиции исключены из закупки')
      invalidate()
    },
    onError: (err) => setExcludeError(getErrorMessage(err)),
  })

  const removeExclusionMutation = useMutation({
    mutationFn: async (exclusionId: string) => {
      await api.delete(`/api/models/${modelId}/coverage/exclusions/${exclusionId}`)
    },
    onSuccess: () => {
      setError(null)
      setNotice('Исключение снято')
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const reviewMutation = useMutation({
    mutationFn: async ({
      item,
      decision,
      comment,
    }: {
      item: CoverageItem
      decision: 'accepted' | 'rejected'
      comment?: string
    }) => {
      const res = await api.post(`/api/models/${modelId}/coverage/reviews`, {
        key: item.key,
        changeVersion: item.specChange?.changeVersion || undefined,
        decision,
        comment: comment?.trim() || undefined,
      })
      return res.data
    },
    onSuccess: (_data, variables) => {
      setReviewTarget(null)
      setReviewComment('')
      setReviewError(null)
      setError(null)
      setNotice(
        variables.decision === 'accepted'
          ? 'Изменение принято'
          : 'Изменение отклонено — решение сохранено в журнале',
      )
      invalidate()
    },
    onError: (err) => setReviewError(getErrorMessage(err)),
  })

  const typeKeyForItem = (item: CoverageItem) => item.itemType || 'Без типа'
  const factorForAddItem = (item: CoverageItem) => {
    const type = typeKeyForItem(item)
    const value = Number(addTypeFactors[type])
    return Number.isFinite(value) && value > 0 ? value : 1
  }

  const addToPartListMutation = useMutation({
    mutationFn: async () => {
      if (!coverage) throw new Error('Нет данных о покрытии')
      const items = addItems
      if (!items.length) throw new Error('Выберите позиции')
      if (batchSize < 1) throw new Error('Количество комплектов должно быть больше 0')
      const lines = items.map((item) => buildPartListLine(item, batchSize, factorForAddItem(item)))

      if (addMode === 'existing') {
        if (!targetPartListId) throw new Error('Выберите Part List')
        const res = await api.post(`/api/part-lists/${targetPartListId}/lines`, { lines })
        return res.data
      }

      let waveId = waveChoice
      if (waveChoice === '__new__') {
        const waveRes = await api.post('/api/waves', {
          modelId: coverage.model.id,
          waveNumber: newWaveNumber,
          instancesCount: batchSize,
          status: 'planned',
          isSupplementary: newWaveSupplementary,
        })
        waveId = waveRes.data.id
      }
      const res = await api.post('/api/part-lists', {
        projectId: coverage.model.project.id,
        modelId: coverage.model.id,
        waveId: waveId || undefined,
        batchSize,
        notes: newWaveSupplementary ? 'Дополнительная закупка по изменениям спецификации' : undefined,
        lines,
      })
      return res.data
    },
    onSuccess: (data) => {
      setAddOpen(false)
      setAddError(null)
      setAddItems([])
      setAddTypeFactors({})
      setSelectedKeys({})
      invalidate()
      qc.invalidateQueries({ queryKey: ['part-lists'] })
      qc.invalidateQueries({ queryKey: ['waves'] })
      if (data?.id) navigate(`/procurement/${data.id}`)
    },
    onError: (err) => setAddError(getErrorMessage(err)),
  })

  const createSupplementaryMutation = useMutation({
    mutationFn: async () => {
      if (!coverage) throw new Error('Нет данных о покрытии')
      const items = coverage.items.filter(
        (item) => item.specChange && ['added', 'changed', 'revision_changed'].includes(item.specChange.type),
      )
      if (!items.length) throw new Error('Нет новых или изменённых позиций')
      const instances = coverage.totals.totalInstances > 0 ? coverage.totals.totalInstances : 1
      const maxWaveNumber = coverage.waves.reduce((max, wave) => Math.max(max, wave.waveNumber), 0)
      const waveRes = await api.post('/api/waves', {
        modelId: coverage.model.id,
        waveNumber: maxWaveNumber + 1,
        instancesCount: instances,
        status: 'planned',
        isSupplementary: true,
      })
      const lines = items.map((item) => buildPartListLine(item, instances))
      const res = await api.post('/api/part-lists', {
        projectId: coverage.model.project.id,
        modelId: coverage.model.id,
        waveId: waveRes.data.id,
        batchSize: instances,
        notes: 'Дополнительная закупка по изменениям спецификации',
        lines,
      })
      return res.data
    },
    onSuccess: (data) => {
      setError(null)
      invalidate()
      qc.invalidateQueries({ queryKey: ['part-lists'] })
      qc.invalidateQueries({ queryKey: ['waves'] })
      if (data?.id) navigate(`/procurement/${data.id}`)
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const items = coverage?.items || []
  const types = useMemo(
    () => Array.from(new Set(items.map((item) => item.itemType).filter(Boolean))) as string[],
    [items],
  )
  const nodes = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of items) {
      for (const occurrence of item.occurrences) {
        map.set(occurrence.nodeId, occurrence.nodeName)
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [items])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    const activeColumnFilters = Object.entries(columnFilters)
    let result = items.filter((item) => {
      if (onlyChanged && !hasItemChanges(item)) return false
      if (statusFilter && item.status !== statusFilter) return false
      if (typeFilter && (item.itemType || '') !== typeFilter) return false
      if (nodeFilter && !item.occurrences.some((occ) => occ.nodeId === nodeFilter)) return false
      if (q) {
        const text = [
          item.decimalNumber,
          item.name,
          item.revision,
          item.material,
          item.finish,
          item.itemType,
          ...item.paths,
          item.exclusion?.reason,
            item.specChange?.message,
            item.specChange?.reason,
          ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!text.includes(q)) return false
      }
      return activeColumnFilters.every(([key, filter]) =>
        matchesColumnFilter(coverageCellText(item, key as CoverageColumnKey), filter),
      )
    })
    if (coverageSort) {
      const sortKey = coverageSort.key as CoverageColumnKey
      result = [...result].sort((a, b) => {
        const cmp = compareTableValues(coverageCellText(a, sortKey), coverageCellText(b, sortKey))
        return coverageSort.direction === 'asc' ? cmp : -cmp
      })
    }
    return result
  }, [items, search, statusFilter, typeFilter, nodeFilter, onlyChanged, columnFilters, coverageSort])

  const coverageColumnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of COVERAGE_COLUMNS) {
      map[col.key] = Array.from(new Set(items.map((item) => coverageCellText(item, col.key))))
    }
    return map
  }, [items])

  const activeTableFilterCount = Object.keys(columnFilters).length
  const hasActiveFilters = Boolean(search || statusFilter || typeFilter || nodeFilter || onlyChanged || activeTableFilterCount || coverageSort)
  const clearAllFilters = () => {
    setSearch('')
    setStatusFilter('')
    setTypeFilter('')
    setNodeFilter('')
    setOnlyChanged(false)
    setColumnFilters({})
    setCoverageSort(null)
  }

  const selectedItemList = useMemo(
    () => filteredItems.filter((item) => selectedKeys[item.key]),
    [filteredItems, selectedKeys],
  )
  const selectedAllItems = useMemo(() => items.filter((item) => selectedKeys[item.key]), [items, selectedKeys])
  const allSelected = filteredItems.length > 0 && filteredItems.every((item) => selectedKeys[item.key])
  const toggleSelectAll = () => {
    setSelectedKeys((prev) => {
      const next = { ...prev }
      for (const item of filteredItems) {
        if (allSelected) delete next[item.key]
        else next[item.key] = true
      }
      return next
    })
  }
  const toggleSelected = (key: string) =>
    setSelectedKeys((prev) => {
      const next = { ...prev }
      if (next[key]) delete next[key]
      else next[key] = true
      return next
    })

  const openAdd = (presetItems?: CoverageItem[], options?: { supplementary?: boolean }) => {
    if (!coverage) return
    const targetItems = presetItems || selectedItemList
    if (!targetItems.length) {
      setError('Выберите позиции для добавления в Part List')
      return
    }
    setError(null)
    setAddError(null)
    setAddItems(targetItems)
    setAddTypeFactors({})
    const drafts = coverage.partLists.filter((partList) => partList.status === 'draft')
    const firstDraft = drafts[0]
    const maxWaveNumber = coverage.waves.reduce((max, wave) => Math.max(max, wave.waveNumber), 0)
    const defaultInstances = coverage.totals.totalInstances > 0 ? coverage.totals.totalInstances : 1
    if (options?.supplementary) {
      setAddMode('new')
      setTargetPartListId('')
      setWaveChoice('__new__')
      setNewWaveNumber(maxWaveNumber + 1)
      setNewWaveInstances(defaultInstances)
      setNewWaveSupplementary(true)
      setBatchSize(defaultInstances)
    } else {
      setAddMode(firstDraft ? 'existing' : 'new')
      setTargetPartListId(firstDraft?.id || '')
      setWaveChoice('__new__')
      setNewWaveNumber(maxWaveNumber + 1)
      setNewWaveInstances(defaultInstances)
      setNewWaveSupplementary(false)
      setBatchSize(firstDraft?.batchSize || defaultInstances)
    }
    setAddOpen(true)
  }

  const openExclude = (targets: CoverageItem[]) => {
    if (!targets.length) {
      setError('Выберите позиции для исключения')
      return
    }
    setError(null)
    setExcludeTargets(targets)
    setExcludeReason('')
    setExcludeError(null)
    setExcludeOpen(true)
  }

  if (isLoading) {
    return (
      <Layout>
        <LoadingBlock text="Расчёт покрытия спецификации..." />
      </Layout>
    )
  }
  if (!coverage) {
    return (
      <Layout>
        <ErrorBox message={error || (loadError ? getErrorMessage(loadError) : 'Нет данных о покрытии')} />
        <Link to="/projects" className={btnSecondary}><ArrowLeft className="w-4 h-4" /> К проектам</Link>
      </Layout>
    )
  }

  const { model, totals, specChanges, lastImport } = coverage
  const addTypes = Array.from(new Set(addItems.map((item) => typeKeyForItem(item)))).sort((a, b) => a.localeCompare(b, 'ru'))
  const itemsByKey = new Map(coverage.items.map((item) => [item.key, item]))
  const isAcceptedChange = (change: any) => {
    if (!change) return false
    if (change.review?.decision === 'accepted') return true
    const item = itemsByKey.get(change.key)
    return item?.specChange?.review?.decision === 'accepted'
  }
  const changeAdded = (specChanges.added || []).filter((change) => !isAcceptedChange(change))
  const changeChanged = (specChanges.changed || []).filter((change) => !isAcceptedChange(change))
  const changeRemoved = (specChanges.removed || []).filter((change) => !isAcceptedChange(change))
  const hasSpecChanges = specChanges.hasSnapshot && (changeAdded.length > 0 || changeChanged.length > 0 || changeRemoved.length > 0)
  const importAdded = (lastImport?.changes?.added || []).filter((change) => !isAcceptedChange(change))
  const importChanged = (lastImport?.changes?.changed || []).filter((change) => !isAcceptedChange(change))
  const importRemoved = (lastImport?.changes?.removed || []).filter((change) => !isAcceptedChange(change))
  const hasImportChanges = importAdded.length > 0 || importChanged.length > 0 || importRemoved.length > 0
  const reviewItemsCount = totals.itemsRequiresReview

  const draftPartLists = coverage.partLists.filter((partList) => partList.status === 'draft')
  const selectedInDraft = draftPartLists.find((partList) => partList.id === targetPartListId)
  const effectiveBatchSize = addMode === 'existing' ? selectedInDraft?.batchSize || batchSize : batchSize

  const renderStatus = (item: CoverageItem) => {
    const meta = STATUS_META[item.status] || STATUS_META.not_started
    return <StatusBadge label={meta.label} className={meta.className} />
  }

  const renderChangeReview = (item: CoverageItem) => {
    if (!item.specChange) return null
    const review = item.specChange.review
    if (review) {
      return (
        <div className="pt-2 border-t border-red-200/70 space-y-0.5">
          <p className={review.decision === 'accepted' ? 'text-green-800 font-semibold' : 'text-rose-800 font-semibold'}>
            Изменение {review.decision === 'accepted' ? 'принято' : 'отклонено'} · {formatDateTime(review.reviewedAt)}
            {review.reviewerName ? ` · ${review.reviewerName}` : ''}
          </p>
          {review.comment && <p className="text-gray-700">Комментарий: {review.comment}</p>}
        </div>
      )
    }
    return (
      <div className="pt-2 border-t border-red-200/70 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="px-2.5 py-1.5 text-xs font-medium text-white bg-green-600 hover:bg-green-700 rounded"
          onClick={(event) => {
            event.stopPropagation()
            setReviewTarget({ item, decision: 'accepted' })
            setReviewComment('')
            setReviewError(null)
          }}
        >
          Принять изменение
        </button>
        <button
          type="button"
          className="px-2.5 py-1.5 text-xs font-medium text-rose-700 border border-rose-300 bg-white hover:bg-rose-50 rounded"
          onClick={(event) => {
            event.stopPropagation()
            setReviewTarget({ item, decision: 'rejected' })
            setReviewComment('')
            setReviewError(null)
          }}
        >
          Отклонить
        </button>
      </div>
    )
  }

  const renderItemDetails = (item: CoverageItem) => (
    <div className="bg-gray-50/70 px-4 py-3 text-xs text-gray-600 space-y-3">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div>
          <p className="font-semibold text-gray-700 mb-1">Вхождения в спецификации</p>
          {item.removed && item.occurrences.length === 0 ? (
            <p className="text-[11px] text-gray-500">Позиция удалена из текущей спецификации при обновлении выгрузки.</p>
          ) : (
            item.occurrences.map((occ, index) => (
              <p key={`${occ.itemId}-${index}`} className="text-[11px] text-gray-500 break-words">
                {occ.path} · кол-во: {formatQty(occ.quantityPerModel)} на модель
              </p>
            ))
          )}
        </div>
        <div>
          <p className="font-semibold text-gray-700 mb-1">Покрытие</p>
            <p>Норма: {formatQty(item.quantityPerModel)} × {totals.totalInstances} экз. (без запаса) = {formatQty(item.requiredQuantity)}</p>
          <p>Заказано по активным не отменённым заказам: {formatQty(item.orderedQuantity)}</p>
          {item.coveredInstances > 0 && <p>Этого хватает на {item.coveredInstances} компл.</p>}
          {item.specChange && (
            <div className="mt-2 rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-800 space-y-1">
              <p><span className="font-semibold">Что изменилось:</span> {item.specChange.message}</p>
              <p>
                <span className="font-semibold">В результате чего:</span>{' '}
                {item.specChange.reason || 'Обновлена спецификация'}
                {item.specChange.fileName && !(item.specChange.reason || '').includes(item.specChange.fileName)
                  ? ` (файл: ${item.specChange.fileName})`
                  : ''}
              </p>
              <p>
                <span className="font-semibold">Дата изменения:</span>{' '}
                {formatDateTime(item.specChange.changedAt || item.changedAt)}
              </p>
              {item.specChange.fieldChanges && Object.keys(item.specChange.fieldChanges).length > 0 && (
                <div className="pt-1 border-t border-red-200/70 space-y-0.5">
                  {Object.entries(item.specChange.fieldChanges).map(([field, change]) => (
                    <p key={field}>
                      <span className="font-semibold">{change.label || field}:</span>{' '}
                      {formatChangeValue(change.oldValue)} → {formatChangeValue(change.newValue)}
                    </p>
                  ))}
                </div>
              )}
              {item.impactHint && (
                <p className="pt-1 border-t border-red-200/70 font-medium text-amber-900">{item.impactHint}</p>
              )}
              {(item.affectedPartLists?.length || item.affectedOrders?.length) ? (
                <div className="pt-1 space-y-0.5 text-gray-700">
                  {(item.affectedPartLists || []).length > 0 && (
                    <p><span className="font-semibold">Затронутые Part List:</span> {(item.affectedPartLists || []).map((pl) => `${pl.number} (${pl.status}, ${pl.totalQuantity} шт.)`).join('; ')}</p>
                  )}
                  {(item.affectedOrders || []).length > 0 && (
                    <p><span className="font-semibold">Затронутые заказы:</span> {(item.affectedOrders || []).map((order) => `${order.orderNumber} (${order.status}, ${order.quantity} шт.)`).join('; ')}</p>
                  )}
                </div>
              ) : null}
              {renderChangeReview(item)}
            </div>
          )}
          {item.exclusion && <p className="text-gray-700 mt-1">Исключено: {item.exclusion.reason} ({formatDateTime(item.exclusion.createdAt)})</p>}
          {item.material || item.finish ? (
            <p className="mt-1">{[item.material, item.finish].filter(Boolean).join(' · ')}</p>
          ) : null}
        </div>
      </div>
      {item.partLists.length > 0 && (
        <div>
          <p className="font-semibold text-gray-700 mb-1">Part List и рассылки</p>
          <div className="space-y-1">
            {item.partLists.map((partList) => (
              <div key={partList.id} className="flex flex-wrap items-center gap-2">
                <Link to={`/procurement/${partList.id}`} className="text-blue-700 hover:underline font-medium">{partList.number}</Link>
                <span className="text-gray-500">волна №{partList.waveNumber ?? '—'}{partList.isSupplementary ? ' (доп.)' : ''}</span>
                <span className="text-gray-500">в Part List: {partList.totalQuantity} шт.</span>
                {partList.rfqNumbers.length > 0 && <span className="text-gray-500">RFQ: {partList.rfqNumbers.join(', ')}</span>}
                {partList.quotationNumber && <span className="text-gray-500">КП: {partList.quotationNumber} ({partList.quotationStatus || '—'})</span>}
              </div>
            ))}
          </div>
        </div>
      )}
      {item.orders.length > 0 && (
        <div>
          <p className="font-semibold text-gray-700 mb-1">Активные заказы</p>
          <div className="space-y-1">
            {item.orders.map((order) => (
              <div key={order.id} className="flex flex-wrap items-center gap-2">
                <Link to={`/purchase-orders?orderId=${order.id}`} className="text-blue-700 hover:underline font-medium">{order.orderNumber}</Link>
                <span className="text-gray-500">{order.supplierName || 'производитель не указан'}</span>
                <span className="text-gray-500">заказано: {formatQty(order.quantity)}</span>
                {order.waveNumber != null && <span className="text-gray-500">волна №{order.waveNumber}{order.isSupplementary ? ' (доп.)' : ''}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )

  const renderCoverageCell = (item: CoverageItem, key: CoverageColumnKey) => {
    const withNote = (content: any, noteKeys: string[] = []) => {
      const note = noteKeys.length > 0 ? getChangeNote(item, noteKeys) : null
      return (
        <div className="leading-tight">
          {content}
          {note && (
            <div className="text-[10px] text-amber-700 mt-0.5 whitespace-nowrap" title="Изменение (справочно)">
              {note}
            </div>
          )}
        </div>
      )
    }

    switch (key) {
      case 'status':
        return renderStatus(item)
      case 'decimalNumber':
        return <span className="font-mono text-gray-700 whitespace-nowrap">{item.decimalNumber}</span>
      case 'name':
        return withNote(<span className="font-medium text-gray-900">{item.name}</span>, ['name'])
      case 'revision':
        return withNote(<span className="text-gray-600 whitespace-nowrap">{item.revision || '—'}</span>, ['revision'])
      case 'changedAt': {
        const changedAt = item.specChange?.changedAt || item.changedAt
        return changedAt ? (
          <span className="text-red-700 whitespace-nowrap">{formatDateTime(changedAt)}</span>
        ) : (
          <span className="text-gray-400">—</span>
        )
      }
      case 'itemType':
        return withNote(
          item.itemType ? (
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 whitespace-nowrap">{item.itemType}</span>
          ) : (
            <span className="text-gray-400">—</span>
          ),
          ['itemType'],
        )
      case 'quantityPerModel':
        return withNote(<span className="text-gray-700">{formatQty(item.quantityPerModel)}</span>, ['quantityPerModel', 'totalQuantity', 'quantity'])
      case 'requiredQuantity':
        return <span className="text-gray-700">{formatQty(item.requiredQuantity)}</span>
      case 'orderedQuantity':
        return (
          <span className={item.requiredQuantity > 0 && item.orderedQuantity >= item.requiredQuantity ? 'text-green-700 font-medium' : 'text-gray-800'}>
            {formatQty(item.orderedQuantity)}
          </span>
        )
      case 'coveredInstances':
        return <span className="text-gray-700">{item.coveredInstances}</span>
      case 'remainingQuantity':
        return item.remainingQuantity > 0 ? (
          <span className="text-red-600 font-medium">{formatQty(item.remainingQuantity)}</span>
        ) : (
          <span className="text-green-700">0</span>
        )
      case 'occurrences':
        return withNote(<span className="text-gray-600">{item.occurrences.length}</span>, ['occurrenceCount'])
      default:
        return null
    }
  }

  const renderItemRow = (item: CoverageItem, indent = 0) => {
    const expanded = !!expandedKeys[item.key]
    const selected = !!selectedKeys[item.key]
    return (
      <div key={item.key} className="border-b border-gray-100 last:border-b-0">
        <div className={`flex flex-wrap items-center gap-2 px-3 py-2.5 text-sm ${selected ? 'bg-blue-50/50' : item.specChange ? 'bg-amber-50/60 hover:bg-amber-50' : 'hover:bg-gray-50'} ${item.removed ? 'line-through text-gray-400' : ''}`} style={{ paddingLeft: indent + 12 }}>
          <input type="checkbox" checked={selected} disabled={item.removed} onChange={() => toggleSelected(item.key)} className="accent-blue-600 shrink-0 disabled:opacity-40" />
          <button type="button" onClick={() => setExpandedKeys((prev) => ({ ...prev, [item.key]: !prev[item.key] }))} className="p-0.5 text-gray-400 hover:text-gray-700 shrink-0">
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">{item.decimalNumber}</span>
              <span className="font-medium text-gray-900">{item.name}</span>
              {getChangeNote(item, ['name']) && (
                <span className="text-[10px] text-amber-700 whitespace-nowrap" title="Изменение (справочно)">
                  {getChangeNote(item, ['name'])}
                </span>
              )}
              <span className="text-xs text-gray-400">рев. {item.revision}</span>
              {getChangeNote(item, ['revision']) && (
                <span className="text-[10px] text-amber-700 whitespace-nowrap" title="Изменение (справочно)">
                  {getChangeNote(item, ['revision'])}
                </span>
              )}
              {item.itemType && <span className="text-[11px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{item.itemType}</span>}
              {renderStatus(item)}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 mt-1">
              <span>
                На 1 компл.: <b className="text-gray-700">{formatQty(item.quantityPerModel)}</b>
                {getChangeNote(item, ['quantityPerModel', 'totalQuantity', 'quantity']) && (
                  <span className="text-[10px] text-amber-700 ml-1" title="Изменение (справочно)">
                    {getChangeNote(item, ['quantityPerModel', 'totalQuantity', 'quantity'])}
                  </span>
                )}
              </span>
              <span>Требуется: <b className="text-gray-700">{formatQty(item.requiredQuantity)}</b></span>
              <span>Заказано: <b className={item.orderedQuantity >= item.requiredQuantity && item.requiredQuantity > 0 ? 'text-green-700' : 'text-gray-700'}>{formatQty(item.orderedQuantity)}</b></span>
              <span>Хватает на комплектов: <b className="text-gray-700">{item.coveredInstances}</b></span>
              {item.remainingQuantity > 0 && <span className="text-red-600">Не хватает: <b>{formatQty(item.remainingQuantity)}</b></span>}
              <span>Вхождений в узлах: <b className="text-gray-700">{item.occurrences.length}</b></span>
              {(item.specChange?.changedAt || item.changedAt) && (
                <span className="text-red-600">Изменено: <b>{formatDateTime(item.specChange?.changedAt || item.changedAt)}</b></span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {item.removed ? (
              <span className="px-2 py-1 text-xs text-gray-400 border border-gray-200 rounded whitespace-nowrap">Удалена</span>
            ) : !item.excluded ? (
              <button type="button" className="px-2 py-1 text-xs text-gray-600 hover:text-red-700 hover:bg-red-50 rounded border border-gray-200" onClick={() => openExclude([item])}>
                Исключить
              </button>
            ) : (
              <button
                type="button"
                className="px-2 py-1 text-xs text-blue-700 hover:bg-blue-50 rounded border border-blue-200"
                onClick={() => item.exclusion && removeExclusionMutation.mutate(item.exclusion.id)}
                disabled={removeExclusionMutation.isPending}
              >
                Вернуть в закупку
              </button>
            )}
          </div>
        </div>
        {expanded && <div className="border-t border-gray-100">{renderItemDetails(item)}</div>}
      </div>
    )
  }

  const treeGroups = (() => {
    const nodeMap = new Map<string, { nodeId: string; nodeName: string; paths: Map<string, Array<{ item: CoverageItem; occurrence: CoverageOccurrence }>> }>()
    for (const item of filteredItems) {
      for (const occurrence of item.occurrences) {
        if (!nodeMap.has(occurrence.nodeId)) {
          nodeMap.set(occurrence.nodeId, { nodeId: occurrence.nodeId, nodeName: occurrence.nodeName, paths: new Map() })
        }
        const node = nodeMap.get(occurrence.nodeId)!
        const pathKey = occurrence.path
        if (!node.paths.has(pathKey)) node.paths.set(pathKey, [])
        node.paths.get(pathKey)!.push({ item, occurrence })
      }
    }
    return Array.from(nodeMap.values())
  })()

  return (
    <Layout>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Link to={`/projects/${model.project.id}`} className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-800">
            <ArrowLeft className="w-4 h-4" /> К проекту
          </Link>
          <span className="text-gray-300">|</span>
          <Link to={`/procurement?projectId=${model.project.id}`} className="text-gray-500 hover:text-gray-800">Закупки проекта</Link>
        </div>
      </div>

      <PageHeader
        title={`Покрытие спецификации: ${model.fullCode || model.code} — ${model.name}`}
        subtitle={`Проект ${model.project.code} — ${model.project.name}. Потребность считается по фактически заведённым экземплярам версии; учтены все волны и исключения.`}
        actions={
          <>
            <button className={btnSecondary} onClick={() => setReadinessOpen(true)} title="Отчёт о дефиците и готовности к сборке">
              <ClipboardList className="w-4 h-4" /> Дефицит к сборке
            </button>
            <button className={btnSecondary} onClick={() => setJournalOpen(true)} title="Журнал изменений спецификации">
              <FileText className="w-4 h-4" /> Журнал изменений
            </button>
            <button className={btnSecondary} onClick={() => setHistoryOpen(true)} title="История выгрузок, сравнение и откат">
              <History className="w-4 h-4" /> История выгрузок
            </button>
            <button className={btnSecondary} onClick={invalidate} title="Обновить данные">
              <RotateCcw className="w-4 h-4" /> Обновить
            </button>
          </>
        }
      />

      {(error || loadError) && <ErrorBox message={error || getErrorMessage(loadError)} />}
      {notice && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {notice}</span>
          <button type="button" className="text-xs hover:underline" onClick={() => setNotice(null)}>Скрыть</button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 mb-5">
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <p className="text-[11px] text-gray-500 uppercase">Экземпляров версии</p>
          <p className="text-xl font-bold text-gray-900 mt-1">{totals.totalInstances}</p>
          <p className="text-[11px] text-gray-400">фактически заведено · волн: {totals.regularWavesCount} · доп.: {totals.supplementaryWavesCount}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <p className="text-[11px] text-gray-500 uppercase">Позиций</p>
          <p className="text-xl font-bold text-gray-900 mt-1">{totals.itemsTotal}</p>
        </div>
        <div className="bg-white rounded-xl border border-green-200 p-3">
          <p className="text-[11px] text-green-700 uppercase">Отработано</p>
          <p className="text-xl font-bold text-green-700 mt-1">{totals.itemsCovered}</p>
        </div>
        <div className="bg-white rounded-xl border border-amber-200 p-3">
          <p className="text-[11px] text-amber-700 uppercase">Частично</p>
          <p className="text-xl font-bold text-amber-700 mt-1">{totals.itemsPartial}</p>
        </div>
        <div className="bg-white rounded-xl border border-blue-200 p-3">
          <p className="text-[11px] text-blue-700 uppercase">В работе</p>
          <p className="text-xl font-bold text-blue-700 mt-1">{totals.itemsInProgress}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <p className="text-[11px] text-gray-500 uppercase">Не отработано</p>
          <p className="text-xl font-bold text-gray-800 mt-1">{totals.itemsNotStarted}</p>
        </div>
        <div className="bg-white rounded-xl border border-red-200 p-3">
          <p className="text-[11px] text-red-700 uppercase">К пересмотру</p>
          <p className="text-xl font-bold text-red-700 mt-1">{totals.itemsRequiresReview}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <p className="text-[11px] text-gray-500 uppercase">Исключено</p>
          <p className="text-xl font-bold text-gray-700 mt-1">{totals.itemsExcluded}</p>
        </div>
      </div>

      {hasSpecChanges && (
        <div className="mb-5 rounded-xl border border-orange-200 bg-orange-50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-orange-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" /> Спецификация изменилась после отправки
              </p>
              <p className="text-xs text-orange-800 mt-1">
                Снимок от {specChanges.capturedAt ? formatDateTime(specChanges.capturedAt) : '—'}. Отправленные документы и заказы не изменяются автоматически — создайте дополнительную закупку.
              </p>
              {lastImport && (
                <p className="text-xs text-orange-800 mt-1">
                  Последняя выгрузка: {formatDateTime(lastImport.importedAt)}
                  {lastImport.fileName ? ` · файл: ${lastImport.fileName}` : ''}.
                  {hasImportChanges ? ` При выгрузке: добавлено ${importAdded.length}, изменено ${importChanged.length}, удалено ${importRemoved.length}.` : ''}
                </p>
              )}
            </div>
            {reviewItemsCount > 0 && (
              <button
                className={btnPrimary}
                onClick={() =>
                  openAdd(
                    coverage.items.filter(
                      (item) => item.specChange && ['added', 'changed', 'revision_changed'].includes(item.specChange.type),
                    ),
                    { supplementary: true },
                  )
                }
              >
                <Plus className="w-4 h-4" /> Создать дополнительную закупку
              </button>
            )}
          </div>
          <div className="mt-3 grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
            {changeAdded.length > 0 && (
              <div className="bg-white/70 rounded-lg border border-orange-200 p-3">
                <p className="font-semibold text-gray-800 mb-1">Добавлено / новая ревизия ({changeAdded.length})</p>
                {changeAdded.map((change) => (
                  <p key={change.key} className="text-gray-700">{change.decimalNumber} · {change.name} — {change.message}</p>
                ))}
              </div>
            )}
            {changeChanged.length > 0 && (
              <div className="bg-white/70 rounded-lg border border-orange-200 p-3">
                <p className="font-semibold text-gray-800 mb-1">Изменено ({changeChanged.length})</p>
                {changeChanged.map((change) => (
                  <p key={change.key} className="text-gray-700">{change.decimalNumber} · {change.name} — {change.message}</p>
                ))}
              </div>
            )}
            {changeRemoved.length > 0 && (
              <div className="bg-white/70 rounded-lg border border-orange-200 p-3">
                <p className="font-semibold text-gray-800 mb-1">Удалено из спецификации ({changeRemoved.length})</p>
                {changeRemoved.map((change) => (
                  <p key={change.key} className="text-gray-700">{change.decimalNumber} · {change.name} — {change.message}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {lastImport && hasImportChanges && !hasSpecChanges && (
        <div className="mb-5 rounded-xl border border-orange-200 bg-orange-50 p-4">
          <p className="font-semibold text-orange-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Спецификация обновлена {formatDateTime(lastImport.importedAt)}
          </p>
          {lastImport.fileName && <p className="text-xs text-orange-800 mt-1">Файл: {lastImport.fileName}</p>}
          <div className="mt-3 grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
            {importAdded.length > 0 && (
              <div className="bg-white/70 rounded-lg border border-orange-200 p-3">
                <p className="font-semibold text-gray-800 mb-1">Добавлено ({importAdded.length})</p>
                {importAdded.map((change) => (
                  <p key={change.key} className="text-gray-700">{change.decimalNumber} · {change.name} — {change.message}</p>
                ))}
              </div>
            )}
            {importChanged.length > 0 && (
              <div className="bg-white/70 rounded-lg border border-orange-200 p-3">
                <p className="font-semibold text-gray-800 mb-1">Изменено ({importChanged.length})</p>
                {importChanged.map((change) => (
                  <p key={change.key} className="text-gray-700">{change.decimalNumber} · {change.name} — {change.message}</p>
                ))}
              </div>
            )}
            {importRemoved.length > 0 && (
              <div className="bg-white/70 rounded-lg border border-orange-200 p-3">
                <p className="font-semibold text-gray-800 mb-1">Удалено ({importRemoved.length})</p>
                {importRemoved.map((change) => (
                  <p key={change.key} className="text-gray-700">{change.decimalNumber} · {change.name} — {change.message}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className={tableFullscreen ? 'fixed inset-0 z-[100] bg-gray-50 p-4 sm:p-6 flex flex-col overflow-hidden' : ''}>
        {tableFullscreen && (
          <div className="flex items-center justify-between gap-3 mb-3 shrink-0">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Покрытие спецификации: {model.fullCode || model.code} — {model.name}</h2>
              <p className="text-xs text-gray-500">Показано {filteredItems.length} из {items.length} позиций · сортировка и фильтрация доступны в заголовках столбцов</p>
            </div>
            <button type="button" className={btnSecondary} onClick={() => setTableFullscreen(false)}>
              <Minimize2 className="w-4 h-4" /> Свернуть таблицу
            </button>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-lg border border-gray-200 overflow-hidden">
              <button
                type="button"
                onClick={() => { setView('summary'); }}
                className={`px-3 py-2 text-sm font-medium ${view === 'summary' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                Сводно по позициям
              </button>
              <button
                type="button"
                onClick={() => { setView('tree'); setTableFullscreen(false); }}
                className={`px-3 py-2 text-sm font-medium ${view === 'tree' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                По узлам
              </button>
            </div>
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                className={`${inputCls} pl-9`}
                placeholder="ID элемента, наименование, материал, путь в спецификации..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select className={`${inputCls} w-52`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Все статусы</option>
              {STATUS_ORDER.map((status) => (
                <option key={status} value={status}>{STATUS_META[status]?.label || status}</option>
              ))}
            </select>
            <select className={`${inputCls} w-48`} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">Все типы</option>
              {types.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
            <select className={`${inputCls} w-56`} value={nodeFilter} onChange={(e) => setNodeFilter(e.target.value)}>
              <option value="">Все узлы</option>
              {nodes.map((node) => <option key={node.id} value={node.id}>{node.name}</option>)}
            </select>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 whitespace-nowrap cursor-pointer">
              <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} className="accent-blue-600" />
              Только с изменениями
            </label>
            {hasActiveFilters && (
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline"
                onClick={clearAllFilters}
              >
                <XCircle className="w-3.5 h-3.5" /> Сбросить
                {activeTableFilterCount > 0 ? ` (${activeTableFilterCount})` : ''}
              </button>
            )}
            {view === 'summary' && !tableFullscreen && (
              <button
                type="button"
                className={`${btnSecondary} ml-auto`}
                onClick={() => setTableFullscreen(true)}
                title="Развернуть таблицу на всё окно"
              >
                <Maximize2 className="w-4 h-4" /> Развернуть таблицу
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="accent-blue-600" />
                Выбрать показанные ({filteredItems.length})
              </label>
              <span className="text-xs text-gray-500">Выбрано: <b className="text-gray-700">{selectedAllItems.length}</b></span>
              <span className="text-xs text-gray-500">Показано: <b className="text-gray-700">{filteredItems.length}</b> из {items.length}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={btnSecondary}
                onClick={() => openExclude(selectedItemList)}
                disabled={!selectedItemList.length}
              >
                Исключить выбранные ({selectedItemList.length})
              </button>
              <button
                type="button"
                className={btnPrimary}
                onClick={() => openAdd()}
                disabled={!selectedItemList.length}
              >
                <Plus className="w-4 h-4" /> Добавить в Part List ({selectedItemList.length})
              </button>
            </div>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-500">
            Позиции по заданным условиям не найдены.
          </div>
        ) : view === 'summary' ? (
          <div className={`bg-white rounded-xl border border-gray-200 ${tableFullscreen ? 'flex-1 min-h-0 overflow-auto' : 'overflow-x-auto'}`}>
            <table className="w-full text-xs" style={{ minWidth: '1760px' }}>
              <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                <tr>
                  <th className="w-8 px-3 py-3"></th>
                  <th className="w-8 px-2 py-3"></th>
                  {COVERAGE_COLUMNS.map((col) => (
                    <th key={col.key} className={`px-3 py-3 whitespace-nowrap ${columnTextAlign(col.align)}`}>
                      <div className={`flex items-center gap-1 ${columnJustify(col.align)}`}>
                        <span>{col.label}</span>
                        <ColumnFilterMenu
                          label={col.label}
                          values={coverageColumnValues[col.key] || []}
                          filter={columnFilters[col.key]}
                          numeric={col.numeric}
                          sortDirection={coverageSort?.key === col.key ? coverageSort.direction : null}
                          onSort={(direction) => setCoverageSort({ key: col.key, direction })}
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
                  ))}
                  <th className="px-4 py-3 text-right whitespace-nowrap">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredItems.map((item) => {
                  const expanded = !!expandedKeys[item.key]
                  const selected = !!selectedKeys[item.key]
                  return (
                    <Fragment key={item.key}>
                      <tr className={selected ? 'bg-blue-50/50' : item.specChange ? 'bg-amber-50/60 hover:bg-amber-50' : 'hover:bg-gray-50'}>
                        <td className="px-3 py-2.5">
                          <input type="checkbox" checked={selected} disabled={item.removed} onChange={() => toggleSelected(item.key)} className="accent-blue-600 disabled:opacity-40" />
                        </td>
                        <td className="px-2 py-2.5">
                          <button
                            type="button"
                            onClick={() => setExpandedKeys((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                            className="p-0.5 text-gray-400 hover:text-gray-700"
                            title={expanded ? 'Свернуть' : 'Подробнее'}
                          >
                            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </button>
                        </td>
                        {COVERAGE_COLUMNS.map((col) => (
                          <td
                            key={col.key}
                            className={`px-3 py-2.5 align-middle ${columnTextAlign(col.align)} ${item.removed && col.key !== 'status' ? 'line-through text-gray-400' : ''}`}
                          >
                            {renderCoverageCell(item, col.key)}
                          </td>
                        ))}
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          {item.removed ? (
                            <span className="px-2 py-1 text-xs text-gray-400 border border-gray-200 rounded whitespace-nowrap">Удалена</span>
                          ) : !item.excluded ? (
                            <button type="button" className="px-2 py-1 text-xs text-gray-600 hover:text-red-700 hover:bg-red-50 rounded border border-gray-200" onClick={() => openExclude([item])}>
                              Исключить
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="px-2 py-1 text-xs text-blue-700 hover:bg-blue-50 rounded border border-blue-200"
                              onClick={() => item.exclusion && removeExclusionMutation.mutate(item.exclusion.id)}
                              disabled={removeExclusionMutation.isPending}
                            >
                              Вернуть в закупку
                            </button>
                          )}
                        </td>
                      </tr>
                      {expanded && (
                        <tr>
                          <td colSpan={COVERAGE_COLUMNS.length + 3} className="bg-gray-50/70 p-0">
                            {renderItemDetails(item)}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-4">
          {treeGroups.map((node) => {
            const nodeKeys = Array.from(new Set(Array.from(node.paths.values()).flat().map(({ item }) => item.key)))
            const nodeSelected = nodeKeys.length > 0 && nodeKeys.every((key) => selectedKeys[key])
            return (
              <div key={node.nodeId} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={nodeSelected}
                      onChange={() => {
                        setSelectedKeys((prev) => {
                          const next = { ...prev }
                          for (const key of nodeKeys) {
                            if (nodeSelected) delete next[key]
                            else next[key] = true
                          }
                          return next
                        })
                      }}
                      className="accent-blue-600"
                    />
                    <Layers className="w-4 h-4 text-blue-600" />
                    <span className="font-semibold text-gray-900">{node.nodeName}</span>
                  </div>
                  <span className="text-xs text-gray-500">позиций: {nodeKeys.length}</span>
                </div>
                <div>
                  {Array.from(node.paths.entries()).map(([path, entries]) => {
                    const uniqueItems = Array.from(new Map(entries.map(({ item }) => [item.key, item])).values())
                    return (
                      <div key={path}>
                        <div className="px-4 py-2 bg-gray-50/60 text-[11px] text-gray-500 border-b border-gray-100">
                          {path}
                        </div>
                        {uniqueItems.map((item) => renderItemRow(item, 12))}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}
      </div>

      <SpecHistoryModal
        modelId={modelId || ''}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onRestored={() => {
          invalidate()
          setNotice('Спецификация восстановлена из выгрузки')
        }}
      />
      <SpecJournalModal modelId={modelId || ''} open={journalOpen} onClose={() => setJournalOpen(false)} />
      <ReadinessModal modelId={modelId || ''} open={readinessOpen} onClose={() => setReadinessOpen(false)} />

      <Modal
        open={!!reviewTarget}
        title={reviewTarget?.decision === 'accepted' ? 'Принять изменение спецификации' : 'Отклонить изменение спецификации'}
        onClose={() => { setReviewTarget(null); setReviewComment(''); setReviewError(null) }}
      >
        {reviewTarget && (
          <div className="space-y-4">
            <ErrorBox message={reviewError} />
            <div className="text-sm text-gray-700 space-y-1">
              <p><b className="font-mono">{reviewTarget.item.decimalNumber}</b> · {reviewTarget.item.name}</p>
              <p className="text-xs text-gray-500">{reviewTarget.item.specChange?.message}</p>
            </div>
            <FormField label="Комментарий (необязательно)">
              <textarea
                className={inputCls}
                rows={3}
                placeholder={reviewTarget.decision === 'accepted' ? 'Например: принято в работу, создать дополнительную закупку' : 'Например: требуется исправить в CAD перед закупкой'}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnSecondary} onClick={() => setReviewTarget(null)}>Отмена</button>
              <button
                type="button"
                className={btnPrimary}
                disabled={reviewMutation.isPending}
                onClick={() =>
                  reviewMutation.mutate({
                    item: reviewTarget.item,
                    decision: reviewTarget.decision,
                    comment: reviewComment,
                  })
                }
              >
                {reviewMutation.isPending
                  ? 'Сохранение...'
                  : reviewTarget.decision === 'accepted'
                    ? 'Принять изменение'
                    : 'Отклонить'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={excludeOpen}
        title={excludeTargets.length > 1 ? `Исключить позиции (${excludeTargets.length})` : 'Исключить позицию из закупки'}
        onClose={() => { setExcludeOpen(false); setExcludeTargets([]); setExcludeReason(''); setExcludeError(null) }}
      >
        <div className="space-y-4">
          <ErrorBox message={excludeError} />
          <div className="text-sm text-gray-600 space-y-1 max-h-40 overflow-y-auto">
            {excludeTargets.map((item) => (
              <p key={item.key}><b className="font-mono">{item.decimalNumber}</b> · {item.name}</p>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            Пометка действует на уровне модели и применяется ко всем одинаковым элементам во всех узлах. Исключённые позиции не учитываются в остатке к закупке.
          </p>
          <FormField label="Причина исключения" required>
            <textarea
              className={inputCls}
              rows={3}
              placeholder="Например: изготавливаем самостоятельно, есть на складе"
              value={excludeReason}
              onChange={(e) => setExcludeReason(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <button type="button" className={btnSecondary} onClick={() => setExcludeOpen(false)}>Отмена</button>
            <button
              type="button"
              className={btnPrimary}
              disabled={!excludeReason.trim() || setExclusionMutation.isPending}
              onClick={() => setExclusionMutation.mutate({ items: excludeTargets, reason: excludeReason.trim() })}
            >
              {setExclusionMutation.isPending ? 'Сохранение...' : 'Исключить'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={addOpen} title="Добавить позиции в Part List" onClose={() => setAddOpen(false)} wide>
        <div className="space-y-4">
          <ErrorBox message={addError} />
          <div className="text-sm text-gray-600">
            Выбрано позиций: <b>{addItems.length}</b>
            {addItems.some((item) => item.status === 'covered' || item.status === 'excluded') && (
              <p className="mt-1 text-amber-700 text-xs">
                Среди выбранных есть уже отработанные или исключённые позиции — они будут добавлены сверх потребности.
              </p>
            )}
          </div>

          <div className="flex rounded-lg border border-gray-200 overflow-hidden w-fit">
            <button
              type="button"
              onClick={() => setAddMode('existing')}
              disabled={!draftPartLists.length}
              className={`px-3 py-2 text-sm font-medium disabled:opacity-40 ${addMode === 'existing' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600'}`}
            >
              В существующий Part List
            </button>
            <button
              type="button"
              onClick={() => setAddMode('new')}
              className={`px-3 py-2 text-sm font-medium ${addMode === 'new' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600'}`}
            >
              Новый Part List
            </button>
          </div>

          {addMode === 'existing' ? (
            <div className="space-y-3">
              {draftPartLists.length === 0 ? (
                <p className="text-sm text-gray-500">Черновиков Part List по модели нет — создайте новый.</p>
              ) : (
                <FormField label="Part List (черновик)" required>
                  <select
                    className={inputCls}
                    value={targetPartListId}
                    onChange={(e) => {
                      const nextId = e.target.value
                      setTargetPartListId(nextId)
                      const draft = draftPartLists.find((partList) => partList.id === nextId)
                      if (draft) setBatchSize(draft.batchSize)
                    }}
                  >
                    <option value="">— выберите Part List —</option>
                    {draftPartLists.map((partList) => (
                      <option key={partList.id} value={partList.id}>
                        {partList.number} · волна №{partList.waveNumber ?? '—'}{partList.isSupplementary ? ' (доп.)' : ''} · {partList.batchSize} компл.
                      </option>
                    ))}
                  </select>
                </FormField>
              )}
              <p className="text-xs text-gray-500">
                Количество строк: норма на 1 компл. × {selectedInDraft?.batchSize || batchSize} компл. Part List. После добавления строки можно отредактировать коэффициент запаса и итоговое количество.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <FormField label="Волна" required>
                <select
                  className={inputCls}
                  value={waveChoice}
                  onChange={(e) => {
                    const value = e.target.value
                    setWaveChoice(value)
                    if (value === '__new__') {
                      const maxWaveNumber = coverage.waves.reduce((max, wave) => Math.max(max, wave.waveNumber), 0)
                      setNewWaveNumber(maxWaveNumber + 1)
                      setNewWaveInstances(totals.totalInstances > 0 ? totals.totalInstances : 1)
                      setBatchSize(totals.totalInstances > 0 ? totals.totalInstances : 1)
                    } else {
                      const wave = coverage.waves.find((item) => item.id === value)
                      if (wave) setBatchSize(wave.instancesCount)
                    }
                  }}
                >
                  <option value="__new__">— новая волна —</option>
                  {coverage.waves.map((wave) => (
                      <option key={wave.id} value={wave.id}>
                        Волна №{wave.waveNumber} · {wave.instancesCount} экз.{wave.isSupplementary ? ' · дополнительная' : ''}
                      </option>
                  ))}
                </select>
              </FormField>
              {waveChoice === '__new__' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField label="Номер новой волны" required>
                    <input type="number" min={1} className={inputCls} value={newWaveNumber} onChange={(e) => setNewWaveNumber(Number(e.target.value))} />
                  </FormField>
                  <FormField label={newWaveSupplementary ? 'Комплектов в доп. закупке' : 'Количество экземпляров'} required>
                    <input
                      type="number"
                      min={1}
                      className={inputCls}
                      value={newWaveInstances}
                      onChange={(e) => {
                        const value = Number(e.target.value)
                        setNewWaveInstances(value)
                        setBatchSize(value)
                      }}
                    />
                  </FormField>
                  <label className="sm:col-span-2 flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
                    <input type="checkbox" className="mt-0.5 accent-blue-600" checked={newWaveSupplementary} onChange={(e) => setNewWaveSupplementary(e.target.checked)} />
                    <span>
                      Дополнительная волна
                      <span className="block text-xs text-gray-500">Не увеличивает общее число экземпляров версии; используется для добора новых или изменённых позиций.</span>
                    </span>
                  </label>
                </div>
              )}
              {waveChoice !== '__new__' && (
                <FormField label="Размер партии (компл.)" required>
                  <input type="number" min={1} className={inputCls} value={batchSize} onChange={(e) => setBatchSize(Number(e.target.value))} />
                </FormField>
              )}
              <p className="text-xs text-gray-500">
                Количество строк: норма на 1 компл. × {batchSize} компл.
              </p>
            </div>
          )}

          <div className="border border-gray-200 rounded-lg p-3 bg-blue-50/40 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-gray-700">Коэффициенты запаса перед добавлением в Part List</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-gray-500">Для всех типов:</span>
                {[1.05, 1.1, 1.2, 1.3, 1.5].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="px-2 py-0.5 text-[11px] rounded border border-gray-300 bg-white text-gray-600 hover:bg-gray-50"
                    onClick={() => setAddTypeFactors(Object.fromEntries(addTypes.map((type) => [type, preset])))}
                  >
                    ×{preset}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              {addTypes.length === 0 ? (
                <span className="text-xs text-gray-400">Нет типов элементов для выбранных позиций</span>
              ) : (
                addTypes.map((type) => {
                  const count = addItems.filter((item) => typeKeyForItem(item) === type).length
                  const value = Number(addTypeFactors[type]) > 0 ? Number(addTypeFactors[type]) : 1
                  return (
                    <label key={type} className="inline-flex items-center gap-2 text-xs text-gray-700">
                      <span>
                        {type} <span className="text-gray-400">({count})</span>
                      </span>
                      <input
                        type="number"
                        min={0.1}
                        step={0.1}
                        className="w-20 px-2 py-1 border border-gray-300 rounded text-xs bg-white text-right"
                        value={value}
                        title={`Коэффициент запаса для типа «${type}»`}
                        onChange={(e) => {
                          const next = Number(e.target.value)
                          setAddTypeFactors((prev) => ({ ...prev, [type]: Number.isFinite(next) && next > 0 ? next : 1 }))
                        }}
                      />
                    </label>
                  )
                })
              )}
            </div>
            <p className="text-[11px] text-gray-500">
              Кол-во в строке = норма на 1 компл. × размер партии. Итого кол-во = Кол-во × коэффициент запаса с округлением вверх до целого (например, 8,1 → 9). После добавления коэффициент и итоговое количество можно менять по каждой строке в Part List.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setAddOpen(false)}>Отмена</button>
            <button
              type="button"
              className={btnPrimary}
              disabled={addToPartListMutation.isPending || (addMode === 'existing' && !targetPartListId)}
              onClick={() => addToPartListMutation.mutate()}
            >
              {addToPartListMutation.isPending ? 'Сохранение...' : addMode === 'new' && newWaveSupplementary ? 'Создать Part List' : 'Добавить в Part List'}
            </button>
          </div>
        </div>
      </Modal>
    </Layout>
  )
}
