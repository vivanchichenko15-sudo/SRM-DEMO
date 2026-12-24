import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import { Modal, ErrorBox, LoadingBlock, btnSecondary } from './ui'
import { api, getErrorMessage } from '../services/api'
import { formatDateTime } from '../services/labels'

interface VersionRow {
  id: string
  version: number
  reason?: string | null
  createdByName?: string | null
  createdAt: string
  snapshot?: any
}

export default function DocumentVersionsModal({
  title,
  url,
  open,
  onClose,
}: {
  title: string
  url: string
  open: boolean
  onClose: () => void
}) {
  const [versions, setVersions] = useState<VersionRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .get<VersionRow[]>(url)
      .then((res) => {
        if (!cancelled) setVersions(res.data)
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, url])

  return (
    <Modal open={open} title={title} onClose={onClose} xwide>
      {error && <ErrorBox message={error} />}
      {loading ? (
        <LoadingBlock />
      ) : versions.length === 0 ? (
        <p className="text-sm text-gray-500">Версии пока не зафиксированы.</p>
      ) : (
        <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
          {versions.map((version) => {
            const snapshot = version.snapshot || {}
            const lines = Array.isArray(snapshot.lines) ? snapshot.lines : []
            const items = Array.isArray(snapshot.items) ? snapshot.items : []
            const rows = lines.length ? lines : items
            return (
              <div key={version.id} className="rounded-lg border border-gray-200 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-gray-900">Версия {version.version}</p>
                  <span className="text-gray-500">{formatDateTime(version.createdAt)} · {version.createdByName || 'система'}</span>
                </div>
                {version.reason && <p className="text-gray-600 mt-1">{version.reason}</p>}
                <p className="text-gray-500 mt-1">
                  Позиций в снимке: {rows.length}
                  {snapshot.number ? ` · номер: ${snapshot.number}` : ''}
                  {snapshot.procurementStatus ? ` · статус: ${snapshot.procurementStatus}` : ''}
                  {snapshot.status ? ` · статус: ${snapshot.status}` : ''}
                  {snapshot.totalAmount ? ` · сумма: ${snapshot.totalAmount}` : ''}
                </p>
                {rows.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-blue-700 select-none">Состав версии</summary>
                    <div className="mt-2 overflow-auto max-h-56 border border-gray-100 rounded">
                      <table className="min-w-full text-[11px]">
                        <thead className="bg-gray-50 text-gray-500">
                          <tr>
                            <th className="px-2 py-1 text-left">ID</th>
                            <th className="px-2 py-1 text-left">Наименование</th>
                            <th className="px-2 py-1 text-left">Ревизия</th>
                            <th className="px-2 py-1 text-right">Кол-во</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((line: any, index: number) => (
                            <tr key={`${line.id || index}`} className="border-t border-gray-100">
                              <td className="px-2 py-1 font-mono">{line.decimalNumber || '—'}</td>
                              <td className="px-2 py-1">{line.name || '—'}</td>
                              <td className="px-2 py-1">{line.revision || '—'}</td>
                              <td className="px-2 py-1 text-right">{line.totalQuantity ?? line.quantityOrdered ?? line.quantity ?? '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </div>
            )
          })}
        </div>
      )}
      <div className="mt-4 flex items-center justify-between gap-2 text-xs text-gray-500">
        <span className="inline-flex items-center gap-1"><Lock className="w-3.5 h-3.5" /> Снимки фиксируются автоматически при изменении статуса</span>
        <button className={btnSecondary} onClick={onClose}>Закрыть</button>
      </div>
    </Modal>
  )
}
