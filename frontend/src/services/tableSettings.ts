import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from './api'

export interface TableColumn {
  key: string
  label: string
  visible: boolean
}

export const PROJECTS_SETTINGS_KEY = 'projects.table.projects'
export const SPEC_SETTINGS_KEY = 'projects.table.spec'

export const DEFAULT_PROJECT_COLUMNS: TableColumn[] = [
  { key: 'code', label: 'Код', visible: true },
  { key: 'name', label: 'Название', visible: true },
  { key: 'status', label: 'Статус', visible: true },
  { key: 'models', label: 'Модели', visible: true },
  { key: 'lifespan', label: 'Срок жизни проекта', visible: true },
]

export const DEFAULT_SPEC_COLUMNS: TableColumn[] = [
  { key: 'order', label: '№', visible: true },
  { key: 'decimalNumber', label: 'ID элемента', visible: true },
  { key: 'name', label: 'Имя ревизии', visible: true },
  { key: 'revision', label: 'Ревизия', visible: true },
  { key: 'quantity', label: 'Кол-во', visible: true },
  { key: 'itemType', label: 'Тип элемента', visible: true },
  { key: 'material', label: 'Материал', visible: true },
  { key: 'finish', label: 'Покрытие', visible: true },
  { key: 'status', label: 'Статус ревизии', visible: true },
  { key: 'level', label: 'Ур.', visible: true },
  { key: 'revisionApplicability', label: 'Применяемость', visible: true },
  { key: 'unitMass', label: 'Масса ед.', visible: true },
  { key: 'assemblyMass', label: 'Масса сб.', visible: true },
  { key: 'isComposite', label: 'Составное', visible: true },
  { key: 'overallLength', label: 'Длина', visible: true },
  { key: 'overallWidth', label: 'Ширина', visible: true },
  { key: 'overallHeight', label: 'Высота', visible: true },
  { key: 'lastModifiedAt', label: 'Дата изм.', visible: true },
  { key: 'link', label: 'Ссылка', visible: true },
  { key: 'comment', label: 'Комментарий', visible: true },
  { key: 'systemDate', label: 'Дата выгрузки', visible: true },
]

export function mergeColumns(defaults: TableColumn[], saved: unknown): TableColumn[] {
  if (!saved || typeof saved !== 'object') return defaults
  const raw = (saved as { columns?: unknown }).columns
  if (!Array.isArray(raw) || raw.length === 0) return defaults

  const merged: TableColumn[] = []
  const seen = new Set<string>()

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const col = item as Partial<TableColumn>
    if (typeof col.key !== 'string' || seen.has(col.key)) continue
    const def = defaults.find((d) => d.key === col.key)
    merged.push({
      key: col.key,
      label: typeof col.label === 'string' && col.label.trim() ? col.label : def?.label || col.key,
      visible: col.visible !== false,
    })
    seen.add(col.key)
  }

  for (const def of defaults) {
    if (!seen.has(def.key)) merged.push(def)
  }

  return merged
}

export async function fetchTableColumns(key: string): Promise<{ columns?: TableColumn[] } | null> {
  try {
    const res = await api.get(`/api/settings/${key}`)
    return res.data?.value ?? null
  } catch {
    return null
  }
}

export function useTableColumns(key: string, defaults: TableColumn[]): { columns: TableColumn[]; isLoading: boolean } {
  const query = useQuery({
    queryKey: ['table-settings', key],
    queryFn: () => fetchTableColumns(key),
    staleTime: 30_000,
  })

  const columns = useMemo(() => mergeColumns(defaults, query.data), [defaults, query.data])
  return { columns, isLoading: query.isLoading }
}