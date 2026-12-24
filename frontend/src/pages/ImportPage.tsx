import { FormEvent, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Upload, CheckCircle2, FileSpreadsheet, ArrowLeft, GitCompareArrows } from 'lucide-react'
import Layout from '../components/Layout'
import {
  PageHeader,
  FormField,
  ErrorBox,
  Modal,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../components/ui'
import { api, getErrorMessage } from '../services/api'
import { modelLabel } from '../services/modelCode'
import type { Model, Project } from '../types'

interface PreviewColumn {
  index: number
  name: string
}

interface PreviewField {
  key: string
  label: string
}

interface PreviewData {
  sourceSheet: string
  columns: PreviewColumn[]
  mapping: Record<string, number | null>
  fields: PreviewField[]
  previewRows: Record<string, string>[]
  totalRows: number
}

interface ImportResult {
  modelId: string
  sourceSheet: string
  stats: {
    assemblies: number
    details: number
    nodes: number
    subnodes: number
    created: number
    updated: number
    maxLevel?: number
  }
}

export default function ImportPage() {
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const [projectId, setProjectId] = useState(params.get('projectId') || '')
  const [modelId, setModelId] = useState(params.get('modelId') || '')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<PreviewData | null>(null)
  const [mapping, setMapping] = useState<Record<string, number | null>>({})
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => (await api.get<Project[]>('/api/projects')).data,
  })
  const { data: models = [] } = useQuery({
    queryKey: ['models', projectId],
    queryFn: async () => (await api.get<Model[]>('/api/models', { params: { projectId } })).data,
    enabled: !!projectId,
  })

  useEffect(() => {
    if (projectId && !models.some((m) => m.id === modelId)) {
      setModelId('')
    }
  }, [models, projectId, modelId])

  const normalizeMapping = (data: PreviewData) => {
    const next: Record<string, number | null> = {}
    for (const field of data.fields) {
      const value = data.mapping?.[field.key]
      next[field.key] = typeof value === 'number' && value >= 0 ? value : null
    }
    return next
  }

  const previewMutation = useMutation({
    mutationFn: async () => {
      if (!file || !projectId) throw new Error('Выберите проект и файл')
      const fd = new FormData()
      fd.append('file', file)
      const res = await api.post<PreviewData>(`/api/import/nx/${projectId}/preview`, fd)
      return res.data
    },
    onSuccess: (data) => {
      setPreview(data)
      setMapping(normalizeMapping(data))
      setError(null)
      setResult(null)
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const commitMutation = useMutation({
    mutationFn: async () => {
      if (!file || !projectId || !preview) throw new Error('Нет данных для импорта')
      const fd = new FormData()
      fd.append('file', file)
      fd.append('mapping', JSON.stringify(mapping))
      const res = await api.post<ImportResult>(`/api/import/nx/${projectId}`, fd, {
        params: modelId ? { modelId } : undefined,
      })
      return res.data
    },
    onSuccess: (data) => {
      setResult(data)
      setPreview(null)
      setError(null)
      qc.invalidateQueries({ queryKey: ['projects'] })
      qc.invalidateQueries({ queryKey: ['project', projectId] })
      qc.invalidateQueries({ queryKey: ['models'] })
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!projectId) { setError('Выберите проект'); return }
    if (!file) { setError('Выберите файл Excel или CSV'); return }
    setResult(null)
    previewMutation.mutate()
  }

  const mappingValid =
    typeof mapping.decimalNumber === 'number' && mapping.decimalNumber >= 0 &&
    typeof mapping.name === 'number' && mapping.name >= 0
  const autoMatchedCount = preview
    ? preview.fields.filter((f) => {
        const value = preview.mapping[f.key]
        return typeof value === 'number' && value >= 0
      }).length
    : 0
  const duplicateNames = new Map<string, number>()
  if (preview) {
    for (const col of preview.columns) {
      duplicateNames.set(col.name, (duplicateNames.get(col.name) || 0) + 1)
    }
  }

  return (
    <Layout>
      <PageHeader
        title="Импорт спецификации из NX"
        subtitle="Загрузка выгрузки спецификации (Excel или CSV): сверка заголовков, узлы, подсборки и все поля"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
          <ErrorBox message={error} />
          <FormField label="Проект" required>
            <select className={inputCls} value={projectId} onChange={(e) => { setProjectId(e.target.value); setModelId(''); setPreview(null) }}>
              <option value="">— выберите проект —</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
          </FormField>

          <FormField label="Версия-получатель спецификации">
            <select className={inputCls} value={modelId} onChange={(e) => setModelId(e.target.value)} disabled={!projectId}>
              <option value="">Создать новую версию автоматически</option>
              {models.map((m) => <option key={m.id} value={m.id}>{modelLabel(m)}</option>)}
            </select>
          </FormField>

          <FormField label="Файл спецификации (.xlsx / .csv)" required>
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-blue-400 transition-colors">
              <FileSpreadsheet className="w-8 h-8 text-gray-400 mx-auto mb-2" />
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => { setFile(e.target.files?.[0] || null); setPreview(null); setResult(null) }}
                className="block w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
              {file && <p className="mt-2 text-sm text-gray-600">Выбран: {file.name} ({Math.round(file.size / 1024)} КБ)</p>}
            </div>
          </FormField>

          <div className="flex items-center justify-between pt-2">
            <Link to="/projects" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
              <ArrowLeft className="w-4 h-4" /> К проектам
            </Link>
            <button type="submit" className={btnPrimary} disabled={previewMutation.isPending || !projectId || !file}>
              <GitCompareArrows className="w-4 h-4" /> {previewMutation.isPending ? 'Сверка заголовков...' : 'Загрузить и сверить заголовки'}
            </button>
          </div>
        </form>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 text-sm text-gray-600 space-y-3">
          <h3 className="font-semibold text-gray-900">Как работает импорт</h3>
          <ol className="list-decimal pl-5 space-y-2">
            <li>Выберите проект, версию модели (или создайте новую) и файл выгрузки NX.</li>
            <li>Система прочитает заголовки и автоматически сопоставит их с полями системы.</li>
            <li>В окне «Сличение заголовков» проверьте соответствие, переназначьте колонки при необходимости и подтвердите импорт.</li>
            <li>Поддерживаются все колонки выгрузки: Главная (ссылка), Идентификатор элемента, Имя ревизии, Ревизия, Количество, Тип элемента, Материал, Покрытие, Статус ревизии, Уровень, Применяемость, массы, габариты, Составное?, Дата последнего изменения.</li>
          </ol>
          <p className="text-xs text-gray-500">
            Колонка «Уровень» задаёт вложенность подсборок. При повторном импорте в ту же версию структура
            спецификации заменяется данными из файла (комментарии и ссылки, введённые вручную, будут перезаписаны).
          </p>
        </div>
      </div>

      {result && (
        <div className="mt-6 bg-green-50 border border-green-200 rounded-xl p-6">
          <h3 className="font-semibold text-green-900 flex items-center gap-2 mb-4">
            <CheckCircle2 className="w-5 h-5" /> Импорт завершён
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-center">
            {[
              { label: 'Сборок', value: result.stats.assemblies },
              { label: 'Деталей', value: result.stats.details },
              { label: 'Узлов', value: result.stats.nodes },
              { label: 'Подсборок', value: result.stats.subnodes },
              { label: 'Создано позиций', value: result.stats.created },
              { label: 'Макс. уровень', value: result.stats.maxLevel ?? '—' },
            ].map((item) => (
              <div key={item.label} className="bg-white rounded-lg border border-green-200 p-3">
                <p className="text-2xl font-bold text-gray-900">{item.value}</p>
                <p className="text-xs text-gray-500 mt-1">{item.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-green-800">
            Лист: {result.sourceSheet}. <Link to={`/projects/${projectId}`} className="underline font-medium">Открыть проект</Link>
          </p>
        </div>
      )}

      <Modal
        open={!!preview}
        title="Сличение заголовков"
        onClose={() => { if (!commitMutation.isPending) setPreview(null) }}
        wide
      >
        {preview && (
          <div className="space-y-4">
            <ErrorBox message={error} />
            <div className="text-sm text-gray-600">
              Файл: <b>{preview.sourceSheet}</b>. Строк данных: <b>{preview.totalRows}</b>. Система автоматически
              сопоставила <b>{autoMatchedCount}</b> из {preview.fields.length} полей. Проверьте сопоставление,
              при необходимости измените колонки и подтвердите импорт.
            </div>

            {!mappingValid && (
              <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                Для импорта обязательно должны быть сопоставлены поля «ID элемента» и «Имя ревизии».
              </div>
            )}

            <div className="border border-gray-200 rounded-lg overflow-auto max-h-[55vh]">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left">Поле системы</th>
                    <th className="px-3 py-2 text-left">Колонка в файле</th>
                    <th className="px-3 py-2 text-left">Пример значения</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {preview.fields.map((field) => {
                    const value = mapping[field.key]
                    const sample = preview.previewRows[0]?.[field.key] || ''
                    return (
                      <tr key={field.key} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium text-gray-800 whitespace-nowrap">
                          {field.label}
                          {(field.key === 'decimalNumber' || field.key === 'name') && <span className="text-red-500"> *</span>}
                        </td>
                        <td className="px-3 py-2">
                          <select
                            className={inputCls}
                            value={value === null || value === undefined ? '' : String(value)}
                            onChange={(e) => setMapping((prev) => ({
                              ...prev,
                              [field.key]: e.target.value === '' ? null : Number(e.target.value),
                            }))}
                          >
                            <option value="">— не импортировать —</option>
                            {preview.columns.map((col) => (
                              <option key={col.index} value={col.index}>
                                {col.name}{(duplicateNames.get(col.name) || 0) > 1 ? ` (колонка ${col.index + 1})` : ''}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-gray-600 max-w-[280px] truncate" title={sample}>
                          {sample || '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                className={btnSecondary}
                onClick={() => setMapping(normalizeMapping(preview))}
                disabled={commitMutation.isPending}
              >
                Вернуть автосопоставление
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={btnSecondary}
                  onClick={() => setPreview(null)}
                  disabled={commitMutation.isPending}
                >
                  Отмена
                </button>
                <button
                  type="button"
                  className={btnPrimary}
                  onClick={() => commitMutation.mutate()}
                  disabled={!mappingValid || commitMutation.isPending}
                >
                  <Upload className="w-4 h-4" /> {commitMutation.isPending ? 'Импорт...' : 'Подтвердить и импортировать'}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  )
}