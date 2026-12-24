import { useEffect, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Modal, ErrorBox, LoadingBlock, btnPrimary, btnSecondary } from './ui'
import { api, getErrorMessage } from '../services/api'

export interface QuoteImportField {
  key: string
  label: string
}

interface QuoteImportColumn {
  index: number
  name: string
}

interface QuoteImportPreview {
  sourceSheet?: string | null
  columns: QuoteImportColumn[]
  mapping: Record<string, number | null>
  fields: QuoteImportField[]
  rawPreviewRows?: string[][]
  totalRows: number
}

export function isSpreadsheetQuoteFile(file: File | null | undefined) {
  return !!file && /\.(xlsx|xls|csv)$/i.test(file.name)
}

export default function QuoteImportModal({
  open,
  file,
  title = 'Сопоставление полей КП',
  confirmLabel = 'Импортировать позиции',
  onClose,
  onConfirm,
  pending,
  error,
}: {
  open: boolean
  file: File | null
  title?: string
  confirmLabel?: string
  onClose: () => void
  onConfirm: (payload: { mapping: Record<string, number | null>; skipUnmatched: boolean }) => void
  pending?: boolean
  error?: string | null
}) {
  const [preview, setPreview] = useState<QuoteImportPreview | null>(null)
  const [mapping, setMapping] = useState<Record<string, number | null>>({})
  const [skipUnmatched, setSkipUnmatched] = useState(true)
  const [loading, setLoading] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !file) return
    let cancelled = false
    setLoading(true)
    setLocalError(null)
    setPreview(null)
    const fd = new FormData()
    fd.append('file', file)
    api
      .post<QuoteImportPreview>('/api/quotations/preview-file', fd)
      .then((res) => {
        if (cancelled) return
        const data = res.data
        setPreview(data)
        const initial: Record<string, number | null> = {}
        for (const field of data.fields) {
          const raw = data.mapping?.[field.key]
          const value = typeof raw === 'number' ? raw : NaN
          initial[field.key] = Number.isInteger(value) && value >= 0 ? value : null
        }
        setMapping(initial)
      })
      .catch((err) => {
        if (!cancelled) setLocalError(getErrorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, file])

  const fields = preview?.fields || []
  const columns = preview?.columns || []
  const rawRows = preview?.rawPreviewRows || []

  const usedColumns = useMemo(() => {
    const set = new Set<number>()
    for (const value of Object.values(mapping)) {
      if (value !== null && value !== undefined) set.add(value)
    }
    return set
  }, [mapping])

  const mappedFields = fields.filter((field) => mapping[field.key] !== null && mapping[field.key] !== undefined)

  const setFieldColumn = (fieldKey: string, rawValue: string) => {
    const col = rawValue === '' ? null : Number(rawValue)
    setMapping((prev) => {
      const next: Record<string, number | null> = { ...prev }
      if (col !== null) {
        for (const key of Object.keys(next)) {
          if (key !== fieldKey && next[key] === col) next[key] = null
        }
      }
      next[fieldKey] = col
      return next
    })
  }

  const canConfirm = !!mapping.decimalNumber || !!mapping.name

  return (
    <Modal open={open} title={title} onClose={onClose} xwide>
      <div className="space-y-4">
        {(error || localError) && <ErrorBox message={error || localError} />}
        {file && (
          <div className="text-xs text-gray-500">
            Файл: <b className="text-gray-700">{file.name}</b>
            {preview?.sourceSheet ? <> · лист: <b className="text-gray-700">{preview.sourceSheet}</b></> : null}
            {preview ? <> · строк с данными: <b className="text-gray-700">{preview.totalRows}</b></> : null}
          </div>
        )}
        {loading ? (
          <LoadingBlock text="Чтение файла КП..." />
        ) : preview ? (
          <>
            <div className="border border-gray-200 rounded-lg overflow-x-auto">
              <table className="w-full text-xs min-w-[760px]">
                <thead className="bg-gray-50 text-gray-500 uppercase">
                  <tr>
                    <th className="px-3 py-2 text-left">Поле системы</th>
                    <th className="px-3 py-2 text-left">Колонка файла</th>
                    <th className="px-3 py-2 text-left">Пример значения</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {fields.map((field) => {
                    const col = mapping[field.key]
                    const sample = col !== null && col !== undefined ? rawRows[0]?.[col] ?? '' : ''
                    return (
                      <tr key={field.key} className={col === null ? 'bg-amber-50/40' : ''}>
                        <td className="px-3 py-1.5 font-medium text-gray-700">
                          {field.label}
                          {(field.key === 'decimalNumber' || field.key === 'name') && <span className="text-red-500"> *</span>}
                        </td>
                        <td className="px-3 py-1.5">
                          <select
                            className="w-full min-w-[260px] px-2 py-1 border border-gray-300 rounded text-xs bg-white"
                            value={col !== null && col !== undefined ? String(col) : ''}
                            onChange={(e) => setFieldColumn(field.key, e.target.value)}
                          >
                            <option value="">— не сопоставлено —</option>
                            {columns.map((column) => (
                              <option key={column.index} value={String(column.index)}>
                                {column.index + 1}. {column.name || `Колонка ${column.index + 1}`}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-1.5 text-gray-600 max-w-[260px] truncate" title={sample}>{sample || '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-gray-700">
                <input type="checkbox" checked={skipUnmatched} onChange={(e) => setSkipUnmatched(e.target.checked)} className="accent-blue-600" />
                Удалять лишние строки файла, которых нет в Part List (в КП попадут только сопоставленные позиции)
              </label>
              <button
                type="button"
                className={`${btnSecondary} px-3 py-1.5 text-xs`}
                onClick={() => {
                  const auto: Record<string, number | null> = {}
                  for (const field of fields) {
                    const raw = preview.mapping?.[field.key]
                    const value = typeof raw === 'number' ? raw : NaN
                    auto[field.key] = Number.isInteger(value) && value >= 0 ? value : null
                  }
                  setMapping(auto)
                }}
              >
                <RefreshCw className="w-3.5 h-3.5" /> Автосопоставление
              </button>
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-600 mb-1.5">Предпросмотр сопоставленных строк (первые {Math.min(rawRows.length, 5)} из {preview.totalRows})</p>
              {mappedFields.length === 0 ? (
                <p className="text-xs text-gray-400 border border-dashed border-gray-300 rounded-lg p-4 text-center">Выберите колонки файла для полей системы</p>
              ) : (
                <div className="border border-gray-200 rounded-lg overflow-x-auto max-h-64">
                  <table className="w-full text-xs min-w-[720px]">
                    <thead className="bg-gray-50 text-gray-500 uppercase sticky top-0">
                      <tr>
                        <th className="px-2 py-1.5 text-left">#</th>
                        {mappedFields.map((field) => (
                          <th key={field.key} className="px-2 py-1.5 text-left">{field.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {rawRows.map((row, rowIndex) => (
                        <tr key={rowIndex}>
                          <td className="px-2 py-1.5 text-gray-400">{rowIndex + 1}</td>
                          {mappedFields.map((field) => {
                            const col = mapping[field.key]
                            const value = col !== null && col !== undefined ? row[col] ?? '' : ''
                            return <td key={field.key} className="px-2 py-1.5 text-gray-700">{value || '—'}</td>
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {!canConfirm && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                Для импорта сопоставьте хотя бы одно ключевое поле: «ID элемента / обозначение» или «Наименование».
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <button type="button" className={btnSecondary} onClick={onClose}>Отмена</button>
              <button
                type="button"
                className={btnPrimary}
                disabled={!canConfirm || !!pending}
                onClick={() => onConfirm({ mapping, skipUnmatched })}
              >
                {pending ? 'Импорт...' : confirmLabel}
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm text-gray-500">Не удалось прочитать файл</p>
        )}
      </div>
    </Modal>
  )
}

export type { QuoteImportPreview }
