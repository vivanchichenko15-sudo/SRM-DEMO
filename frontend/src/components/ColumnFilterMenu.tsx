import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronRight, Filter, Search } from 'lucide-react'

export type FilterCondition =
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'equals'
  | 'notEquals'
  | 'empty'
  | 'notEmpty'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between'

export type ColumnFilter =
  | { kind: 'values'; selected: string[] }
  | { kind: 'condition'; condition: FilterCondition; value: string; value2?: string }

export interface ColumnSort {
  key: string
  direction: 'asc' | 'desc'
}

const TEXT_CONDITIONS: { value: FilterCondition; label: string }[] = [
  { value: 'contains', label: 'Текст содержит' },
  { value: 'notContains', label: 'Текст не содержит' },
  { value: 'startsWith', label: 'Текст начинается с' },
  { value: 'endsWith', label: 'Текст заканчивается на' },
  { value: 'equals', label: 'Текст совпадает' },
  { value: 'notEquals', label: 'Текст не совпадает' },
  { value: 'empty', label: 'Пустые ячейки' },
  { value: 'notEmpty', label: 'Непустые ячейки' },
]

const NUMBER_CONDITIONS: { value: FilterCondition; label: string }[] = [
  { value: 'equals', label: 'Равно' },
  { value: 'notEquals', label: 'Не равно' },
  { value: 'gt', label: 'Больше' },
  { value: 'gte', label: 'Больше или равно' },
  { value: 'lt', label: 'Меньше' },
  { value: 'lte', label: 'Меньше или равно' },
  { value: 'between', label: 'Между' },
  { value: 'empty', label: 'Пустые ячейки' },
  { value: 'notEmpty', label: 'Непустые ячейки' },
]

function parseNumber(text: string): number | null {
  const cleaned = text.replace(/[\s\u00A0]/g, '').replace(',', '.')
  if (!cleaned) return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

function parseDate(text: string): number | null {
  const match = text.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})(?:,\s*(\d{2}):(\d{2}))?$/)
  if (!match) return null
  const [, day, month, year, hours = '0', minutes = '0'] = match
  const time = new Date(Number(year), Number(month) - 1, Number(day), Number(hours), Number(minutes)).getTime()
  return Number.isNaN(time) ? null : time
}

export function compareTableValues(a: string, b: string): number {
  const numA = parseNumber(a)
  const numB = parseNumber(b)
  if (numA !== null && numB !== null) return numA - numB
  const dateA = parseDate(a)
  const dateB = parseDate(b)
  if (dateA !== null && dateB !== null) return dateA - dateB
  return a.localeCompare(b, 'ru', { numeric: true, sensitivity: 'base' })
}

export function matchesColumnFilter(value: string, filter: ColumnFilter): boolean {
  if (filter.kind === 'values') return filter.selected.includes(value)

  const text = value.trim()
  const lower = text.toLowerCase()
  const target = (filter.value || '').trim().toLowerCase()

  switch (filter.condition) {
    case 'contains':
      return lower.includes(target)
    case 'notContains':
      return !lower.includes(target)
    case 'startsWith':
      return lower.startsWith(target)
    case 'endsWith':
      return lower.endsWith(target)
    case 'equals':
      return lower === target
    case 'notEquals':
      return lower !== target
    case 'empty':
      return text === ''
    case 'notEmpty':
      return text !== ''
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte':
    case 'between': {
      const left = parseNumber(text)
      const right = parseNumber(filter.value || '')
      if (left === null || right === null) return false
      if (filter.condition === 'gt') return left > right
      if (filter.condition === 'gte') return left >= right
      if (filter.condition === 'lt') return left < right
      if (filter.condition === 'lte') return left <= right
      const right2 = parseNumber(filter.value2 || '')
      if (right2 === null) return false
      const min = Math.min(right, right2)
      const max = Math.max(right, right2)
      return left >= min && left <= max
    }
    default:
      return true
  }
}

interface ColumnFilterMenuProps {
  label: string
  values: string[]
  filter?: ColumnFilter
  onChange: (filter: ColumnFilter | undefined) => void
  numeric?: boolean
  sortDirection?: 'asc' | 'desc' | null
  onSort: (direction: 'asc' | 'desc') => void
}

export default function ColumnFilterMenu({
  label,
  values,
  filter,
  onChange,
  numeric = false,
  sortDirection = null,
  onSort,
}: ColumnFilterMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ top: 0, left: 0, maxHeight: 560 })
  const [query, setQuery] = useState('')
  const [valuesOpen, setValuesOpen] = useState(true)
  const [conditionOpen, setConditionOpen] = useState(false)
  const [condition, setCondition] = useState<FilterCondition>('contains')
  const [conditionValue, setConditionValue] = useState('')
  const [conditionValue2, setConditionValue2] = useState('')

  const distinct = useMemo(() => Array.from(new Set(values)), [values])
  const sortedDistinct = useMemo(
    () =>
      [...distinct].sort((a, b) => {
        if (a === '' && b === '') return 0
        if (a === '') return 1
        if (b === '') return -1
        return compareTableValues(a, b)
      }),
    [distinct],
  )

  const conditions = numeric ? NUMBER_CONDITIONS : TEXT_CONDITIONS
  const needsValue = condition !== 'empty' && condition !== 'notEmpty'
  const needsSecondValue = condition === 'between'

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const handleResize = () => setOpen(false)
    const handleScroll = (event: Event) => {
      const target = event.target as Node | null
      if (target && menuRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResize)
    window.addEventListener('scroll', handleScroll, true)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('scroll', handleScroll, true)
    }
  }, [open])

  const openMenu = () => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const width = 300
    const maxHeight = Math.max(240, Math.min(580, window.innerHeight - 16))
    let left = rect.left
    if (left + width > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - width - 8)
    }
    let top = rect.bottom + 4
    if (top + maxHeight > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - maxHeight - 8)
    }
    setPosition({ top, left, maxHeight })
    setQuery('')
    setValuesOpen(true)
    if (filter?.kind === 'condition') {
      setConditionOpen(true)
      setCondition(filter.condition)
      setConditionValue(filter.value || '')
      setConditionValue2(filter.value2 || '')
    } else {
      setConditionOpen(false)
      setCondition(numeric ? 'equals' : 'contains')
      setConditionValue('')
      setConditionValue2('')
    }
    setOpen(true)
  }

  const isChecked = (value: string) => {
    if (filter?.kind === 'values') return filter.selected.includes(value)
    return true
  }

  const toggleValue = (value: string) => {
    const next = new Set(distinct.filter((item) => isChecked(item)))
    if (next.has(value)) next.delete(value)
    else next.add(value)
    if (next.size === distinct.length) {
      onChange(undefined)
    } else {
      onChange({ kind: 'values', selected: Array.from(next) })
    }
  }

  const selectedCount = filter?.kind === 'values' ? filter.selected.length : distinct.length
  const normalizedQuery = query.trim().toLowerCase()
  const visibleValues = sortedDistinct.filter((value) => {
    if (!normalizedQuery) return true
    const text = value === '' ? '(Пустые)' : value
    return text.toLowerCase().includes(normalizedQuery)
  })

  const applyCondition = () => {
    if ((needsValue && !conditionValue.trim()) || (needsSecondValue && !conditionValue2.trim())) return
    onChange({
      kind: 'condition',
      condition,
      value: needsValue ? conditionValue.trim() : '',
      value2: needsSecondValue ? conditionValue2.trim() : undefined,
    })
    setOpen(false)
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          if (open) setOpen(false)
          else openMenu()
        }}
        className={`inline-flex items-center justify-center p-0.5 rounded hover:bg-gray-200 ${filter ? 'text-blue-600' : 'text-gray-400 hover:text-gray-600'}`}
        title={`Фильтр и сортировка: ${label}`}
      >
        <Filter className={`w-3.5 h-3.5 ${filter ? 'fill-blue-600' : ''}`} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="fixed z-[120] w-[300px] bg-white rounded-lg shadow-xl border border-gray-200 text-sm text-gray-800 overflow-y-auto"
            style={{ top: position.top, left: position.left, maxHeight: position.maxHeight }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="py-1.5">
              <button
                type="button"
                onClick={() => {
                  onSort('asc')
                  setOpen(false)
                }}
                className="w-full flex items-center justify-between px-4 py-1.5 hover:bg-gray-100 text-left"
              >
                <span>Сортировать А &gt; Я</span>
                {sortDirection === 'asc' && <Check className="w-4 h-4 text-blue-600" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSort('desc')
                  setOpen(false)
                }}
                className="w-full flex items-center justify-between px-4 py-1.5 hover:bg-gray-100 text-left"
              >
                <span>Сортировать Я &gt; А</span>
                {sortDirection === 'desc' && <Check className="w-4 h-4 text-blue-600" />}
              </button>
            </div>

            <div className="border-t border-gray-200 py-1">
              <button
                type="button"
                onClick={() => setConditionOpen((v) => !v)}
                className="w-full flex items-center gap-1.5 px-3 py-2 hover:bg-gray-100 text-left"
              >
                <ChevronRight className={`w-4 h-4 text-gray-500 transition-transform ${conditionOpen ? 'rotate-90' : ''}`} />
                <span>Фильтровать по условию</span>
              </button>
              {conditionOpen && (
                <div className="px-3 pb-3 pt-1 space-y-2">
                  <select
                    value={condition}
                    onChange={(event) => setCondition(event.target.value as FilterCondition)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-transparent"
                  >
                    {conditions.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                  {needsValue && (
                    <input
                      value={conditionValue}
                      onChange={(event) => setConditionValue(event.target.value)}
                      placeholder="Значение"
                      className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-transparent"
                    />
                  )}
                  {needsSecondValue && (
                    <input
                      value={conditionValue2}
                      onChange={(event) => setConditionValue2(event.target.value)}
                      placeholder="И значение"
                      className="w-full px-2 py-1.5 border border-gray-300 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-transparent"
                    />
                  )}
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setConditionOpen(false)}
                      className="px-2.5 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50"
                    >
                      Отмена
                    </button>
                    <button
                      type="button"
                      onClick={applyCondition}
                      disabled={(needsValue && !conditionValue.trim()) || (needsSecondValue && !conditionValue2.trim())}
                      className="px-2.5 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Применить
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-gray-200">
              <button
                type="button"
                onClick={() => setValuesOpen((v) => !v)}
                className="w-full flex items-center gap-1.5 px-3 py-2 hover:bg-gray-100 text-left"
              >
                <ChevronRight className={`w-4 h-4 text-gray-500 transition-transform ${valuesOpen ? 'rotate-90' : ''}`} />
                <span>Фильтровать по значению</span>
              </button>

              {valuesOpen && (
                <>
                  <div className="flex items-center justify-between gap-2 px-3 pb-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => onChange(undefined)}
                      className="text-blue-600 underline hover:text-blue-800"
                    >
                      Выбрать все ({distinct.length})
                    </button>
                    <span className="text-gray-500 whitespace-nowrap">Показано: {selectedCount}</span>
                  </div>
                  <div className="px-3 pb-1.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        onChange(undefined)
                        setQuery('')
                        setOpen(false)
                      }}
                      className="text-xs text-blue-600 underline hover:text-blue-800"
                    >
                      Сбросить
                    </button>
                  </div>
                  <div className="px-3 pb-2">
                    <div className="relative">
                      <input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Поиск"
                        className="w-full pl-2.5 pr-8 py-1.5 border border-gray-300 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-transparent"
                      />
                      <Search className="w-4 h-4 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                  <div className="max-h-56 overflow-y-auto border-t border-gray-100 pb-1">
                    {visibleValues.length === 0 ? (
                      <p className="px-3 py-3 text-xs text-gray-500">Значения не найдены</p>
                    ) : (
                      visibleValues.map((value) => (
                        <label
                          key={value === '' ? '__empty__' : value}
                          className="flex items-start gap-2 px-3 py-1.5 hover:bg-gray-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked(value)}
                            onChange={() => toggleValue(value)}
                            className="mt-0.5 accent-blue-600"
                          />
                          <span className={value === '' ? 'italic text-gray-500' : 'text-gray-800 break-words whitespace-pre-wrap'}>
                            {value === '' ? '(Пустые)' : value}
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}