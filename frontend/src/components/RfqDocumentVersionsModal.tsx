import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Maximize2, Minimize2 } from 'lucide-react'
import { Modal, ErrorBox, LoadingBlock, btnSecondary } from './ui'
import { api, getErrorMessage } from '../services/api'
import { formatDateTime } from '../services/labels'

type Cell = string | number | null
type VersionRow = Cell[]

interface DocumentVersion {
  id: string
  version: number
  isActive: boolean
  originalName: string
  createdAt: string
  size: number
  rows: VersionRow[]
}

interface DocumentVersionsResponse {
  requestId: string
  number: string
  versions: DocumentVersion[]
}

const DEFAULT_HEADERS = ['id', 'Part name', 'Description', 'Revision', 'total q-ty', 'Weight, kg', 'Length, mm', 'Width, mm', 'Height, mm']

function cellText(value: Cell | undefined) {
  if (value === null || value === undefined) return ''
  return String(value)
}

function isHeaderRow(row: VersionRow | undefined) {
  if (!row) return false
  return cellText(row[0]).trim().toLowerCase() === 'id' && cellText(row[1]).trim().toLowerCase() === 'part name'
}

function dataRows(version: DocumentVersion | undefined) {
  if (!version) return [] as VersionRow[]
  if (version.rows.length > 0 && isHeaderRow(version.rows[0])) return version.rows.slice(1)
  return version.rows
}

function headersOf(version: DocumentVersion | undefined) {
  if (version && version.rows.length > 0 && isHeaderRow(version.rows[0])) {
    const headers = version.rows[0].map((cell) => cellText(cell))
    while (headers.length < DEFAULT_HEADERS.length) headers.push(DEFAULT_HEADERS[headers.length])
    return headers.slice(0, DEFAULT_HEADERS.length)
  }
  return DEFAULT_HEADERS
}

function keyedRows(rows: VersionRow[]) {
  const counts = new Map<string, number>()
  return rows.map((row) => {
    const base = `${cellText(row[1])}||${cellText(row[2])}`
    const count = counts.get(base) || 0
    counts.set(base, count + 1)
    return { key: `${base}#${count}`, row }
  })
}

function sameCell(a: Cell | undefined, b: Cell | undefined) {
  return cellText(a).trim() === cellText(b).trim()
}

type DiffKind = 'added' | 'removed' | 'changed' | 'unchanged'

interface DiffRow {
  key: string
  kind: DiffKind
  current?: VersionRow
  archived?: VersionRow
  changedIndices: number[]
}

const DIFF_META: Record<DiffKind, { label: string; className: string; rowClassName: string }> = {
  added: { label: 'Добавлено', className: 'bg-green-100 text-green-700', rowClassName: 'bg-green-50/50' },
  removed: { label: 'Удалено', className: 'bg-red-100 text-red-700', rowClassName: 'bg-red-50/50' },
  changed: { label: 'Изменено', className: 'bg-amber-100 text-amber-700', rowClassName: 'bg-amber-50/50' },
  unchanged: { label: 'Без изменений', className: 'bg-gray-100 text-gray-600', rowClassName: '' },
}

export default function RfqDocumentVersionsModal({
  open,
  requestId,
  requestNumber,
  initialVersionId,
  initialMode = 'compare',
  onClose,
}: {
  open: boolean
  requestId: string
  requestNumber?: string
  initialVersionId?: string
  initialMode?: 'table' | 'compare'
  onClose: () => void
}) {
  const [selectedId, setSelectedId] = useState('')
  const [mode, setMode] = useState<'table' | 'compare'>(initialMode)
  const [fullscreen, setFullscreen] = useState(false)

  const { data, isLoading, error } = useQuery({
    queryKey: ['rfq-document-versions', requestId],
    queryFn: async () => (await api.get<DocumentVersionsResponse>(`/api/quote-requests/${requestId}/document-versions`)).data,
    enabled: open && !!requestId,
  })

  useEffect(() => {
    if (!open) return
    setMode(initialMode)
    setFullscreen(false)
  }, [open, initialMode, initialVersionId])

  useEffect(() => {
    if (!open || !data?.versions?.length) return
    const versions = data.versions
    const wanted = initialVersionId && versions.some((v) => v.id === initialVersionId) ? initialVersionId : ''
    const archived = versions.find((v) => !v.isActive)
    setSelectedId(wanted || archived?.id || versions[0].id)
  }, [open, data, initialVersionId])

  const versions = data?.versions || []
  const active = versions.find((v) => v.isActive) || versions[0]
  const selected = versions.find((v) => v.id === selectedId) || active
  const archivedVersions = versions.filter((v) => !v.isActive)

  const diff = useMemo<{ rows: DiffRow[]; counts: Record<DiffKind, number> }>(() => {
    const counts: Record<DiffKind, number> = { added: 0, removed: 0, changed: 0, unchanged: 0 }
    if (!active || !selected) return { rows: [], counts }
    const currentEntries = keyedRows(dataRows(active))
    const archivedEntries = keyedRows(dataRows(selected))
    const archiveMap = new Map(archivedEntries.map((entry) => [entry.key, entry.row]))
    const currentKeys = new Set(currentEntries.map((entry) => entry.key))
    const rows: DiffRow[] = []

    for (const entry of currentEntries) {
      const oldRow = archiveMap.get(entry.key)
      if (!oldRow) {
        rows.push({ key: entry.key, kind: 'added', current: entry.row, changedIndices: [] })
        counts.added++
        continue
      }
      const changedIndices: number[] = []
      for (let index = 1; index < Math.max(entry.row.length, oldRow.length, DEFAULT_HEADERS.length); index++) {
        if (!sameCell(entry.row[index], oldRow[index])) changedIndices.push(index)
      }
      const kind: DiffKind = changedIndices.length ? 'changed' : 'unchanged'
      rows.push({ key: entry.key, kind, current: entry.row, archived: oldRow, changedIndices })
      counts[kind]++
    }

    for (const entry of archivedEntries) {
      if (currentKeys.has(entry.key)) continue
      rows.push({ key: entry.key, kind: 'removed', archived: entry.row, changedIndices: [] })
      counts.removed++
    }
    return { rows, counts }
  }, [active, selected])

  const headers = headersOf(active || selected)
  const selectedRows = dataRows(selected || undefined)

  const renderCell = (row: DiffRow, index: number) => {
    const currentValue = row.current?.[index]
    const archivedValue = row.archived?.[index]
    if (row.kind === 'added') {
      return <span className="text-green-800 font-medium">{cellText(currentValue)}</span>
    }
    if (row.kind === 'removed') {
      return <span className="text-red-700 line-through">{cellText(archivedValue)}</span>
    }
    if (row.kind === 'changed' && row.changedIndices.includes(index)) {
      return (
        <span className="inline-flex flex-wrap items-center gap-1">
          <span className="text-gray-400 line-through">{cellText(archivedValue) || '—'}</span>
          <span className="text-amber-600">→</span>
          <span className="text-amber-800 font-medium">{cellText(currentValue) || '—'}</span>
        </span>
      )
    }
    return <span className="text-gray-700">{cellText(currentValue ?? archivedValue)}</span>
  }

  const isComparingActive = !!selected && !!active && selected.id === active.id

  return (
    <Modal
      open={open}
      title={`Документ рассылки ${data?.number || requestNumber || ''}`}
      onClose={onClose}
      xwide
      fullscreen={fullscreen}
      headerActions={
        <button
          type="button"
          onClick={() => setFullscreen((value) => !value)}
          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
          title={fullscreen ? 'Свернуть окно' : 'Развернуть на весь экран'}
        >
          {fullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
        </button>
      }
    >
      <div className={`space-y-4 ${fullscreen ? 'flex flex-col flex-1 min-h-0' : ''}`}>
        {error && <ErrorBox message={getErrorMessage(error)} />}
        {isLoading ? (
          <LoadingBlock text="Загрузка версий документа..." />
        ) : !versions.length ? (
          <p className="text-sm text-gray-500">Сформированных документов по рассылке пока нет.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3 shrink-0">
              <div>
                <p className="text-sm text-gray-700">
                  Текущая версия: <b>v{active?.version}</b>
                  {active?.createdAt && <span className="text-gray-500"> · обновлён {formatDateTime(active.createdAt)}</span>}
                </p>
                <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                  Версия для просмотра:
                  <select
                    className="px-2 py-1 border border-gray-300 rounded text-xs bg-white min-w-[260px]"
                    value={selected?.id || ''}
                    onChange={(e) => {
                      setSelectedId(e.target.value)
                      const next = versions.find((v) => v.id === e.target.value)
                      if (next?.isActive) setMode('table')
                    }}
                  >
                    {versions.map((version) => (
                      <option key={version.id} value={version.id}>
                        v{version.version} {version.isActive ? '(текущая)' : '(архив)'} · {formatDateTime(version.createdAt)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={`${btnSecondary} px-3 py-1.5 text-xs ${mode === 'table' ? 'bg-blue-50 border-blue-300 text-blue-700' : ''}`}
                  onClick={() => setMode('table')}
                >
                  Таблица версии
                </button>
                <button
                  type="button"
                  className={`${btnSecondary} px-3 py-1.5 text-xs ${mode === 'compare' ? 'bg-blue-50 border-blue-300 text-blue-700' : ''}`}
                  onClick={() => setMode('compare')}
                  disabled={isComparingActive || archivedVersions.length === 0}
                  title={isComparingActive ? 'Выберите архивную версию' : archivedVersions.length === 0 ? 'Архивных версий пока нет' : 'Сравнить с текущей версией'}
                >
                  Сравнить с текущей
                </button>
                {!fullscreen && (
                  <button type="button" className={`${btnSecondary} px-3 py-1.5 text-xs`} onClick={() => setFullscreen(true)}>
                    <Maximize2 className="w-3.5 h-3.5" /> На весь экран
                  </button>
                )}
              </div>
            </div>

            {mode === 'table' ? (
              <div className={`border border-gray-200 rounded-lg overflow-auto ${fullscreen ? 'flex-1 min-h-0' : 'max-h-[60vh]'}`}>
                <table className="w-full text-xs min-w-[1100px]">
                  <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                    <tr>
                      {headers.map((header, index) => (
                        <th key={index} className="px-2 py-2 text-left whitespace-nowrap">{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {selectedRows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="hover:bg-gray-50">
                        {headers.map((_, index) => (
                          <td key={index} className={`px-2 py-1.5 ${index === 1 ? 'font-mono text-gray-800 whitespace-nowrap' : 'text-gray-700'}`}>
                            {cellText(row[index])}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {selectedRows.length === 0 && (
                      <tr><td colSpan={headers.length} className="px-3 py-6 text-center text-gray-400">В документе нет строк</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2 text-xs shrink-0">
                  <span className="px-2 py-1 rounded bg-green-100 text-green-700">Добавлено: <b>{diff.counts.added}</b></span>
                  <span className="px-2 py-1 rounded bg-red-100 text-red-700">Удалено: <b>{diff.counts.removed}</b></span>
                  <span className="px-2 py-1 rounded bg-amber-100 text-amber-700">Изменено: <b>{diff.counts.changed}</b></span>
                  <span className="px-2 py-1 rounded bg-gray-100 text-gray-600">Без изменений: <b>{diff.counts.unchanged}</b></span>
                  <span className="ml-auto text-gray-500 self-center">
                    Сравнение: архив v{selected?.version} → текущая v{active?.version}
                  </span>
                </div>
                <div className={`border border-gray-200 rounded-lg overflow-auto ${fullscreen ? 'flex-1 min-h-0' : 'max-h-[60vh]'}`}>
                  <table className="w-full text-xs min-w-[1280px]">
                    <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0 z-10">
                      <tr>
                        <th className="px-2 py-2 text-left whitespace-nowrap">Изменение</th>
                        {headers.map((header, index) => (
                          <th key={index} className="px-2 py-2 text-left whitespace-nowrap">{header}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {diff.rows.map((row) => {
                        const meta = DIFF_META[row.kind]
                        return (
                          <tr key={row.key} className={meta.rowClassName}>
                            <td className="px-2 py-1.5 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${meta.className}`}>{meta.label}</span>
                            </td>
                            {headers.map((_, index) => (
                              <td key={index} className={`px-2 py-1.5 ${index === 1 ? 'font-mono' : ''}`}>
                                {renderCell(row, index)}
                              </td>
                            ))}
                          </tr>
                        )
                      })}
                      {diff.rows.length === 0 && (
                        <tr><td colSpan={headers.length + 1} className="px-3 py-6 text-center text-gray-400">В документе нет строк</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
