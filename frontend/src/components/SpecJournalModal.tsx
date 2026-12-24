import { useEffect, useState } from 'react'
import { Modal, ErrorBox, LoadingBlock } from './ui'
import { api, getErrorMessage } from '../services/api'
import { formatDateTime } from '../services/labels'

interface JournalData {
  imports: {
    id: string
    fileName?: string | null
    importedAt: string
    importedByName?: string | null
    stats?: any
    changes?: any
    hasSnapshot?: boolean
  }[]
  reviews: {
    id: string
    changeKey: string
    decimalNumber: string
    decision: string
    comment?: string | null
    reviewedAt: string
    reviewedByName?: string | null
  }[]
  manualEdits: {
    id: string
    decimalNumber: string
    name: string
    fieldLabel?: string | null
    oldValue?: string | null
    newValue?: string | null
    createdAt: string
    userName?: string | null
  }[]
}

const decisionLabel = (value: string) => (value === 'accepted' ? 'Принято' : 'Отклонено')

export default function SpecJournalModal({
  modelId,
  open,
  onClose,
}: {
  modelId: string
  open: boolean
  onClose: () => void
}) {
  const [data, setData] = useState<JournalData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .get<JournalData>(`/api/models/${modelId}/spec-journal`)
      .then((res) => {
        if (!cancelled) setData(res.data)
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
  }, [open, modelId])

  const renderImport = (item: JournalData['imports'][number]) => {
    const changes = item.changes || {}
    const added = changes.added || []
    const changed = changes.changed || []
    const removed = changes.removed || []
    return (
      <div key={item.id} className="rounded-lg border border-gray-200 p-3 text-xs">
        <p className="font-semibold text-gray-800">
          {formatDateTime(item.importedAt)} · {item.fileName || 'без файла'} · {item.importedByName || 'пользователь не указан'}
        </p>
        <p className="text-gray-500 mt-0.5">Источник: выгрузка спецификации. Добавлено {added.length}, изменено {changed.length}, удалено {removed.length}</p>
        {added.map((change: any) => (
          <p key={`a-${change.key}`} className="text-green-700 mt-1">
            + {change.decimalNumber} · {change.name} · рев. {change.revision}
          </p>
        ))}
        {changed.map((change: any) => (
          <div key={`c-${change.key}`} className="mt-1 text-amber-800">
            <p>~ {change.decimalNumber} · {change.name} · рев. {change.revision} — {change.message}</p>
            {Object.entries(change.fieldChanges || {}).map(([field, detail]) => {
              const entry = detail as { label?: string; oldValue?: any; newValue?: any }
              return (
                <p key={field} className="pl-4 text-gray-600">
                  {entry.label || field}: {String(entry.oldValue ?? '—')} → {String(entry.newValue ?? '—')}
                </p>
              )
            })}
          </div>
        ))}
        {removed.map((change: any) => (
          <p key={`r-${change.key}`} className="text-red-700 mt-1">
            − {change.decimalNumber} · {change.name} · рев. {change.revision}
          </p>
        ))}
      </div>
    )
  }

  return (
    <Modal open={open} title="Журнал изменений спецификации" onClose={onClose} xwide>
      {error && <ErrorBox message={error} />}
      {loading ? (
        <LoadingBlock />
      ) : !data ? (
        <p className="text-sm text-gray-500">Нет данных</p>
      ) : (
        <div className="space-y-6 max-h-[70vh] overflow-y-auto pr-1">
          <section>
            <h4 className="font-semibold text-gray-900 mb-2">Выгрузки и изменения ({data.imports.length})</h4>
            {data.imports.length === 0 ? (
              <p className="text-sm text-gray-500">Выгрузок пока нет.</p>
            ) : (
              <div className="space-y-2">{data.imports.map(renderImport)}</div>
            )}
          </section>
          <section>
            <h4 className="font-semibold text-gray-900 mb-2">Решения по изменениям ({data.reviews.length})</h4>
            {data.reviews.length === 0 ? (
              <p className="text-sm text-gray-500">Решений пока нет.</p>
            ) : (
              <div className="space-y-1.5">
                {data.reviews.map((review) => (
                  <div key={review.id} className="rounded-lg border border-gray-200 p-2.5 text-xs">
                    <p className="text-gray-800 font-medium">
                      {review.decimalNumber || review.changeKey} · {decisionLabel(review.decision)} · {formatDateTime(review.reviewedAt)} · {review.reviewedByName || 'пользователь не указан'}
                    </p>
                    {review.comment && <p className="text-gray-500 mt-0.5">Комментарий: {review.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
          <section>
            <h4 className="font-semibold text-gray-900 mb-2">Ручные правки ({data.manualEdits.length})</h4>
            {data.manualEdits.length === 0 ? (
              <p className="text-sm text-gray-500">Ручных правок позиций пока нет.</p>
            ) : (
              <div className="space-y-1.5">
                {data.manualEdits.map((edit) => (
                  <div key={edit.id} className="rounded-lg border border-gray-200 p-2.5 text-xs">
                    <p className="text-gray-800 font-medium">
                      {formatDateTime(edit.createdAt)} · {edit.decimalNumber} · {edit.name}
                    </p>
                    <p className="text-gray-500 mt-0.5">
                      {edit.fieldLabel || 'значение'}: {edit.oldValue || '—'} → {edit.newValue || '—'}
                      {edit.userName ? ` · ${edit.userName}` : ''} · источник: ручной ввод
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </Modal>
  )
}
