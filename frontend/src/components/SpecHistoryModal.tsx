import { useEffect, useState } from 'react'
import { Download, GitCompare, History, RotateCcw } from 'lucide-react'
import { Modal, btnPrimary, btnSecondary, ErrorBox, LoadingBlock, inputCls } from './ui'
import { api, getErrorMessage } from '../services/api'
import { formatDateTime } from '../services/labels'

interface ImportRow {
  id: string
  fileName?: string | null
  sourceSheet?: string | null
  importedAt: string
  importedByName?: string | null
  stats?: any
  changes?: any
  hasSnapshot: boolean
  rowsCount: number
}

interface CompareResult {
  base: { id: string; fileName?: string | null; importedAt: string }
  target: { id: string; fileName?: string | null; importedAt: string }
  stats: { added: number; changed: number; removed: number; unchanged: number }
  added: any[]
  changed: any[]
  removed: any[]
}

async function downloadBlob(url: string, fileName: string) {
  const response = await api.get(url, { responseType: 'blob' })
  const blobUrl = URL.createObjectURL(new Blob([response.data]))
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(blobUrl)
}

export default function SpecHistoryModal({
  modelId,
  open,
  onClose,
  onRestored,
}: {
  modelId: string
  open: boolean
  onClose: () => void
  onRestored?: () => void
}) {
  const [imports, setImports] = useState<ImportRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [baseId, setBaseId] = useState('')
  const [targetId, setTargetId] = useState('')
  const [comparison, setComparison] = useState<CompareResult | null>(null)
  const [comparing, setComparing] = useState(false)
  const [restoringId, setRestoringId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get<ImportRow[]>(`/api/models/${modelId}/spec-imports`)
      setImports(res.data)
      if (res.data.length >= 2) {
        setTargetId((prev) => prev || res.data[0].id)
        setBaseId((prev) => prev || res.data[1].id)
      } else if (res.data.length === 1) {
        setTargetId(res.data[0].id)
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      setNotice(null)
      setComparison(null)
      setBaseId('')
      setTargetId('')
      load()
    }
  }, [open, modelId])

  const compare = async () => {
    if (!baseId || !targetId) {
      setError('Выберите две выгрузки для сравнения')
      return
    }
    if (baseId === targetId) {
      setError('Выберите разные выгрузки')
      return
    }
    setComparing(true)
    setError(null)
    try {
      const res = await api.get<CompareResult>(`/api/models/${modelId}/spec-imports/compare`, {
        params: { baseId, targetId },
      })
      setComparison(res.data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setComparing(false)
    }
  }

  const restore = async (item: ImportRow) => {
    if (!window.confirm(`Восстановить спецификацию из выгрузки «${item.fileName || item.id}» от ${formatDateTime(item.importedAt)}? Текущие ручные комментарии, ссылки, исключения и ручные позиции сохранятся.`)) return
    setRestoringId(item.id)
    setError(null)
    setNotice(null)
    try {
      await api.post(`/api/models/${modelId}/spec-imports/${item.id}/restore`)
      setNotice(`Спецификация восстановлена из выгрузки «${item.fileName || item.id}»`)
      await load()
      onRestored?.()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setRestoringId(null)
    }
  }

  const exportImport = async (item: ImportRow) => {
    try {
      const name = `spec-changes-${(item.fileName || item.id).replace(/\.[^.]+$/, '').replace(/[^\wА-Яа-яЁё.-]+/g, '_')}.xlsx`
      await downloadBlob(`/api/models/${modelId}/spec-imports/${item.id}/export`, name)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const exportCompare = async () => {
    if (!baseId || !targetId) return
    try {
      await downloadBlob(
        `/api/models/${modelId}/spec-imports/compare/export?baseId=${encodeURIComponent(baseId)}&targetId=${encodeURIComponent(targetId)}`,
        'spec-compare.xlsx',
      )
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const renderChanges = () => {
    if (!comparison) return null
    return (
      <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-gray-800">
            Сравнение: добавлено {comparison.stats.added}, изменено {comparison.stats.changed}, удалено {comparison.stats.removed}
          </p>
          <button className={btnSecondary} onClick={exportCompare}>
            <Download className="w-4 h-4" /> Экспорт сравнения
          </button>
        </div>
        <p className="text-xs text-gray-500">
          {comparison.base.fileName || comparison.base.id} → {comparison.target.fileName || comparison.target.id}
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <p className="font-semibold text-green-700 mb-1">Добавлено ({comparison.added.length})</p>
            {comparison.added.length === 0 && <p className="text-gray-400">Нет</p>}
            {comparison.added.map((item) => (
              <p key={item.key} className="text-gray-700">{item.decimalNumber} · {item.name} · рев. {item.revision}</p>
            ))}
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <p className="font-semibold text-amber-700 mb-1">Изменено ({comparison.changed.length})</p>
            {comparison.changed.length === 0 && <p className="text-gray-400">Нет</p>}
            {comparison.changed.map((item) => (
              <div key={item.key} className="mb-1.5">
                <p className="text-gray-700 font-medium">{item.decimalNumber} · {item.name}</p>
                {Object.entries(item.fieldChanges || {}).map(([field, change]) => {
                  const detail = change as { label?: string; oldValue?: any; newValue?: any }
                  return (
                    <p key={field} className="text-gray-500">
                      {detail.label || field}: {String(detail.oldValue ?? '—')} → {String(detail.newValue ?? '—')}
                    </p>
                  )
                })}
              </div>
            ))}
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <p className="font-semibold text-red-700 mb-1">Удалено ({comparison.removed.length})</p>
            {comparison.removed.length === 0 && <p className="text-gray-400">Нет</p>}
            {comparison.removed.map((item) => (
              <p key={item.key} className="text-gray-700">{item.decimalNumber} · {item.name} · рев. {item.revision}</p>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <Modal open={open} title="История выгрузок спецификации" onClose={onClose} xwide>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="min-w-[220px] flex-1">
            <label className="block text-xs font-medium text-gray-600 mb-1">Базовая выгрузка</label>
            <select className={inputCls} value={baseId} onChange={(e) => setBaseId(e.target.value)}>
              <option value="">— выберите —</option>
              {imports.map((item) => (
                <option key={item.id} value={item.id} disabled={!item.hasSnapshot}>
                  {formatDateTime(item.importedAt)} · {item.fileName || 'без файла'}{item.hasSnapshot ? '' : ' (нет снимка)'}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-[220px] flex-1">
            <label className="block text-xs font-medium text-gray-600 mb-1">Новая выгрузка</label>
            <select className={inputCls} value={targetId} onChange={(e) => setTargetId(e.target.value)}>
              <option value="">— выберите —</option>
              {imports.map((item) => (
                <option key={item.id} value={item.id} disabled={!item.hasSnapshot}>
                  {formatDateTime(item.importedAt)} · {item.fileName || 'без файла'}{item.hasSnapshot ? '' : ' (нет снимка)'}
                </option>
              ))}
            </select>
          </div>
          <button className={btnPrimary} onClick={compare} disabled={comparing || imports.length < 2}>
            <GitCompare className="w-4 h-4" /> {comparing ? 'Сравниваю...' : 'Сравнить'}
          </button>
        </div>

        {error && <ErrorBox message={error} />}
        {notice && (
          <div className="px-3 py-2 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm flex items-center gap-2">
            <History className="w-4 h-4" /> {notice}
          </div>
        )}
        {loading ? (
          <LoadingBlock />
        ) : imports.length === 0 ? (
          <p className="text-sm text-gray-500">История выгрузок пока пуста.</p>
        ) : (
          <div className="space-y-2">
            {imports.map((item) => {
              const stats = item.stats || {}
              const changes = item.changes || {}
              return (
                <div key={item.id} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-gray-900">{item.fileName || 'Файл без имени'}</p>
                      <p className="text-xs text-gray-500">
                        {formatDateTime(item.importedAt)} · {item.importedByName || 'пользователь не указан'} · строк: {item.rowsCount}
                      </p>
                      <p className="text-xs text-gray-600 mt-1">
                        Добавлено: {stats.added ?? (changes.added || []).length}, изменено: {stats.changed ?? (changes.changed || []).length}, удалено: {stats.removed ?? (changes.removed || []).length}
                        {stats.baseline ? ' · первичная загрузка' : ''}
                        {stats.preservedManualItems ? ` · сохранено ручных позиций: ${stats.preservedManualItems}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button className={btnSecondary} onClick={() => exportImport(item)}>
                        <Download className="w-4 h-4" /> Отчёт Excel
                      </button>
                      <button
                        className={btnSecondary}
                        onClick={() => restore(item)}
                        disabled={!item.hasSnapshot || restoringId === item.id}
                        title={item.hasSnapshot ? 'Восстановить спецификацию из этой выгрузки' : 'Для этой выгрузки нет сохранённого снимка'}
                      >
                        <RotateCcw className="w-4 h-4" />
                        {restoringId === item.id ? 'Восстановление...' : 'Восстановить'}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        {renderChanges()}
      </div>
    </Modal>
  )
}
