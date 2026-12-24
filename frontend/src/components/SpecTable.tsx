import { useMemo, useState } from 'react'
import { Maximize2, Minimize2, Pencil, Trash2, X } from 'lucide-react'
import type { Item } from '../types'
import type { TableColumn } from '../services/tableSettings'
import { ITEM_TYPES, ITEM_STATUSES, statusOf, formatDecimal, formatDateTime } from '../services/labels'
import { StatusBadge } from './ui'
import ColumnFilterMenu, {
  ColumnFilter,
  ColumnSort,
  compareTableValues,
  matchesColumnFilter,
} from './ColumnFilterMenu'

export interface SpecTableItem extends Item {
  location?: string
}

interface SpecTableProps {
  items: SpecTableItem[]
  columns: TableColumn[]
  onEdit?: (item: Item) => void
  onDelete?: (item: Item) => void
  showLocation?: boolean
  dateSort?: 'default' | 'new' | 'old'
  title?: string
  emptyText?: string
}

const NUMERIC_COLUMNS = new Set([
  'order',
  'quantity',
  'level',
  'unitMass',
  'assemblyMass',
  'overallLength',
  'overallWidth',
  'overallHeight',
])

function formatDecimalCell(value?: string | number | null): string {
  if (value === null || value === undefined || value === '') return ''
  return formatDecimal(value)
}

function formatDateCell(value?: string | null): string {
  if (!value) return ''
  return formatDateTime(value)
}

const SPEC_CHANGE_FIELDS: Record<string, string[]> = {
  revision: ['revision'],
  name: ['name'],
  quantity: ['quantity', 'totalQuantity'],
  itemType: ['itemType'],
  material: ['material'],
  finish: ['finish'],
  status: ['revisionStatus'],
  revisionApplicability: ['revisionApplicability'],
  unitMass: ['unitMass'],
  assemblyMass: ['assemblyMass'],
  isComposite: ['isComposite'],
  overallLength: ['overallLength'],
  overallWidth: ['overallWidth'],
  overallHeight: ['overallHeight'],
  lastModifiedAt: ['lastModifiedAt'],
  level: ['level'],
  order: ['occurrenceCount'],
}

function formatChangeValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет'
  const text = String(value)
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
    const parsed = new Date(text)
    if (!Number.isNaN(parsed.getTime())) return formatDateTime(text)
  }
  return text
}

function getSpecChangeNote(item: SpecTableItem, columnKey: string): string | null {
  const keys = SPEC_CHANGE_FIELDS[columnKey] || []
  if (columnKey === 'revision' && item.previousRevision && item.previousRevision !== item.revision) {
    const revisionChange = item.changeDetails?.fieldChanges?.revision
    if (revisionChange) {
      return `${formatChangeValue(revisionChange.oldValue ?? item.previousRevision)} → ${formatChangeValue(revisionChange.newValue ?? item.revision)}`
    }
    return `${item.previousRevision} → ${item.revision}`
  }
  const fieldChanges = item.changeDetails?.fieldChanges
  if (!fieldChanges) return null
  for (const key of keys) {
    const change = fieldChanges[key]
    if (!change) continue
    const oldValue = formatChangeValue(change.oldValue)
    const newValue = formatChangeValue(change.newValue)
    if (oldValue !== newValue) return `${oldValue} → ${newValue}`
  }
  return null
}

const hasSpecItemChanges = (item: SpecTableItem) =>
  Boolean(item.changeType || item.previousRevision || (item.changeDetails?.fieldChanges && Object.keys(item.changeDetails.fieldChanges).length > 0))

function cellText(item: SpecTableItem, key: string): string {
  switch (key) {
    case 'order':
      return item.sortOrder !== null && item.sortOrder !== undefined ? String(item.sortOrder) : ''
    case 'decimalNumber':
      return item.decimalNumber || ''
    case 'name':
      return item.name || ''
    case 'revision':
      return item.revision || ''
    case 'quantity':
      return String(item.quantityPerInstance ?? '')
    case 'itemType':
      return statusOf(ITEM_TYPES, item.itemType).label
    case 'material':
      return item.material || ''
    case 'finish':
      return item.finish || ''
    case 'status':
      return statusOf(ITEM_STATUSES, item.status).label
    case 'level':
      return item.level !== null && item.level !== undefined ? String(item.level) : ''
    case 'revisionApplicability':
      return item.revisionApplicability || ''
    case 'unitMass':
      return formatDecimalCell(item.unitMass)
    case 'assemblyMass':
      return formatDecimalCell(item.assemblyMass)
    case 'isComposite':
      return item.isComposite === null || item.isComposite === undefined ? '' : item.isComposite ? 'Да' : 'Нет'
    case 'overallLength':
      return formatDecimalCell(item.overallLength)
    case 'overallWidth':
      return formatDecimalCell(item.overallWidth)
    case 'overallHeight':
      return formatDecimalCell(item.overallHeight)
    case 'lastModifiedAt':
      return formatDateCell(item.lastModifiedAt)
    case 'link':
      return item.link || ''
    case 'comment':
      return item.comment || ''
    case 'systemDate':
      return formatDateCell(item.uploadedAt || item.createdAt)
    case 'location':
      return item.location || ''
    default:
      return String((item as unknown as Record<string, unknown>)[key] ?? '')
  }
}

export default function SpecTable({
  items,
  columns,
  onEdit,
  onDelete,
  showLocation,
  dateSort = 'default',
  title,
  emptyText = 'Позиций нет',
}: SpecTableProps) {
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilter>>({})
  const [columnSort, setColumnSort] = useState<ColumnSort | null>(null)
  const [expanded, setExpanded] = useState(false)

  const visibleColumns = useMemo(() => columns.filter((c) => c.visible), [columns])
  const activeFilterCount = Object.keys(columnFilters).length

  const columnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    if (showLocation) map.location = items.map((item) => cellText(item, 'location'))
    for (const col of visibleColumns) {
      map[col.key] = items.map((item) => cellText(item, col.key))
    }
    return map
  }, [items, visibleColumns, showLocation])

  const setColumnFilter = (key: string, filter: ColumnFilter | undefined) => {
    setColumnFilters((prev) => {
      const next = { ...prev }
      if (filter) next[key] = filter
      else delete next[key]
      return next
    })
  }

  const filteredItems = useMemo(() => {
    const active = Object.entries(columnFilters)
    let result = items.filter((item) =>
      active.every(([key, filter]) => matchesColumnFilter(cellText(item, key), filter)),
    )

    if (columnSort) {
      const { key, direction } = columnSort
      result = [...result].sort((a, b) => {
        const va = cellText(a, key)
        const vb = cellText(b, key)
        if (va === vb) return 0
        if (va === '') return 1
        if (vb === '') return -1
        const cmp = compareTableValues(va, vb)
        return direction === 'asc' ? cmp : -cmp
      })
    } else if (dateSort === 'new' || dateSort === 'old') {
      result = [...result].sort((a, b) => {
        const da = new Date(a.uploadedAt || a.createdAt || a.updatedAt || 0).getTime()
        const db = new Date(b.uploadedAt || b.createdAt || b.updatedAt || 0).getTime()
        return dateSort === 'new' ? db - da : da - db
      })
    }
    return result
  }, [items, columnFilters, columnSort, dateSort])

  const sortLabel = columnSort
    ? columnSort.key === 'location'
      ? 'Расположение'
      : visibleColumns.find((c) => c.key === columnSort.key)?.label || columnSort.key
    : null

  const renderTable = () => (
    <div className="overflow-auto border border-gray-200 rounded-lg flex-1">
      <table className="w-full text-xs" style={{ minWidth: 1200 }}>
        <thead className="bg-gray-50 text-gray-500 uppercase border-b border-gray-200 sticky top-0 z-10">
          <tr>
            {showLocation && (
              <th className="px-2 py-2 text-left whitespace-nowrap">
                <div className="flex items-center gap-1">
                  <span>Расположение</span>
                  <ColumnFilterMenu
                    label="Расположение"
                    values={columnValues.location || []}
                    filter={columnFilters.location}
                    onChange={(filter) => setColumnFilter('location', filter)}
                    sortDirection={columnSort?.key === 'location' ? columnSort.direction : null}
                    onSort={(direction) => setColumnSort({ key: 'location', direction })}
                  />
                </div>
              </th>
            )}
            {visibleColumns.map((col) => (
              <th key={col.key} className="px-2 py-2 text-left whitespace-nowrap">
                <div className="flex items-center gap-1">
                  <span>{col.label}</span>
                  <ColumnFilterMenu
                    label={col.label}
                    values={columnValues[col.key] || []}
                    filter={columnFilters[col.key]}
                    numeric={NUMERIC_COLUMNS.has(col.key)}
                    sortDirection={columnSort?.key === col.key ? columnSort.direction : null}
                    onSort={(direction) => setColumnSort({ key: col.key, direction })}
                    onChange={(filter) => setColumnFilter(col.key, filter)}
                  />
                </div>
              </th>
            ))}
            {(onEdit || onDelete) && <th className="px-2 py-2 text-right whitespace-nowrap"></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {filteredItems.length === 0 ? (
            <tr>
              <td colSpan={visibleColumns.length + (showLocation ? 1 : 0) + 1} className="px-4 py-6 text-center text-gray-500 text-sm">
                {items.length === 0 ? emptyText : 'Нет позиций по заданным фильтрам'}
              </td>
            </tr>
          ) : (
            filteredItems.map((it) => {
              const typeCfg = statusOf(ITEM_TYPES, it.itemType)
              const stCfg = statusOf(ITEM_STATUSES, it.status)
              const rowChanged = hasSpecItemChanges(it)
              const withNote = (key: string, content: any, extraClass = '') => {
                const note = getSpecChangeNote(it, key)
                return (
                  <div className={`leading-tight ${extraClass}`}>
                    <div>{content}</div>
                    {note && (
                      <div className="text-[10px] text-amber-700 mt-0.5 whitespace-nowrap" title="Изменение (справочно)">
                        {note}
                      </div>
                    )}
                  </div>
                )
              }
              return (
                <tr key={it.id} className={`${rowChanged ? 'bg-amber-50/60 hover:bg-amber-50' : 'hover:bg-gray-50'} align-top`}>
                  {showLocation && (
                    <td className="px-2 py-2 text-gray-500 max-w-[240px]">{it.location || '—'}</td>
                  )}
                  {visibleColumns.map((col) => {
                    if (col.key === 'order') {
                      return (
                        <td key={col.key} className="px-2 py-2 text-gray-500 whitespace-nowrap">
                          {it.link ? (
                            <a
                              href={it.link}
                              target="_blank"
                              rel="noreferrer"
                              className="text-blue-600 underline hover:text-blue-800 font-medium"
                              title={it.link}
                            >
                              {it.sortOrder ?? 'ссылка'}
                            </a>
                          ) : (
                            it.sortOrder ?? '—'
                          )}
                        </td>
                      )
                    }
                    if (col.key === 'decimalNumber') {
                      return <td key={col.key} className="px-2 py-2 font-mono text-gray-700 whitespace-nowrap">{it.decimalNumber}</td>
                    }
                    if (col.key === 'revision') {
                      return (
                        <td key={col.key} className="px-2 py-2 whitespace-nowrap text-gray-600">
                          {withNote(col.key, it.revision || '—')}
                        </td>
                      )
                    }
                    if (col.key === 'name') {
                      return (
                        <td key={col.key} className="px-2 py-2 text-gray-800 min-w-[200px]">
                          {withNote(col.key, it.name)}
                        </td>
                      )
                    }
                    if (col.key === 'itemType') {
                      return (
                        <td key={col.key} className="px-2 py-2 whitespace-nowrap">
                          {withNote(col.key, <StatusBadge label={typeCfg.label} className={typeCfg.className} />)}
                        </td>
                      )
                    }
                    if (col.key === 'status') {
                      return (
                        <td key={col.key} className="px-2 py-2 whitespace-nowrap">
                          {withNote(col.key, <StatusBadge label={stCfg.label} className={stCfg.className} />)}
                        </td>
                      )
                    }
                    if (col.key === 'quantity') {
                      return (
                        <td key={col.key} className="px-2 py-2 text-right text-gray-800 font-medium">
                          {withNote(col.key, it.quantityPerInstance)}
                        </td>
                      )
                    }
                    if (col.key === 'link') {
                      return (
                        <td key={col.key} className="px-2 py-2 max-w-[200px] truncate">
                          {it.link ? (
                            <a href={it.link} target="_blank" rel="noreferrer" className="text-blue-600 underline" title={it.link}>
                              {it.link}
                            </a>
                          ) : '—'}
                        </td>
                      )
                    }
                    if (col.key === 'comment') {
                      return <td key={col.key} className="px-2 py-2 text-gray-600 max-w-[240px]" title={it.comment || ''}>{it.comment || '—'}</td>
                    }
                    return (
                      <td key={col.key} className="px-2 py-2 text-gray-600 whitespace-nowrap">
                        {withNote(col.key, cellText(it, col.key) || '—')}
                      </td>
                    )
                  })}
                  {(onEdit || onDelete) && (
                    <td className="px-2 py-2">
                      <div className="flex justify-end gap-0.5">
                        {onEdit && (
                          <button type="button" onClick={() => onEdit(it)} className="p-1 text-gray-500 hover:text-blue-600 rounded" title="Редактировать позицию">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDelete && (
                          <button type="button" onClick={() => onDelete(it)} className="p-1 text-gray-500 hover:text-red-600 rounded" title="Удалить позицию">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )

  const toolbar = (inFullscreen: boolean) => (
    <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
      <div className="flex items-center gap-3 text-xs text-gray-500 flex-wrap">
        <span>Показано: <b className="text-gray-700">{filteredItems.length}</b> из {items.length}</span>
        {activeFilterCount > 0 && (
          <button type="button" onClick={() => setColumnFilters({})} className="inline-flex items-center gap-1 text-blue-600 hover:underline">
            <X className="w-3 h-3" /> Сбросить фильтры
          </button>
        )}
        {columnSort && sortLabel && (
          <button type="button" onClick={() => setColumnSort(null)} className="inline-flex items-center gap-1 text-blue-600 hover:underline" title="Сбросить сортировку">
            Сортировка: {sortLabel} {columnSort.direction === 'asc' ? 'А > Я' : 'Я > А'} <X className="w-3 h-3" />
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        {inFullscreen ? (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700"
            title="Свернуть таблицу"
          >
            <Minimize2 className="w-3.5 h-3.5" /> Свернуть
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700"
            title="Развернуть таблицу"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Развернуть таблицу
          </button>
        )}
      </div>
    </div>
  )

  return (
    <>
      {!expanded && (
        <div className="flex flex-col">
          {toolbar(false)}
          {renderTable()}
        </div>
      )}

      {expanded && (
        <div className="fixed inset-0 z-[70] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-base font-semibold text-gray-900">
              {title || 'Таблица спецификации'}
            </h3>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded"
              title="Закрыть"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          {toolbar(true)}
          {renderTable()}
        </div>
      )}
    </>
  )
}