import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Trash2, Pencil, ChevronRight, Settings, Maximize2, Minimize2, X } from 'lucide-react'
import Layout from '../components/Layout'
import {
  PageHeader,
  StatusBadge,
  Modal,
  FormField,
  ErrorBox,
  LoadingBlock,
  EmptyState,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../components/ui'
import { api, getErrorMessage } from '../services/api'
import { PROJECT_STATUSES, statusOf, formatLifespan, toOptions } from '../services/labels'
import { DEFAULT_PROJECT_COLUMNS, PROJECTS_SETTINGS_KEY, TableColumn, useTableColumns } from '../services/tableSettings'
import ColumnFilterMenu, {
  ColumnFilter,
  ColumnSort,
  compareTableValues,
  matchesColumnFilter,
} from '../components/ColumnFilterMenu'
import type { Project } from '../types'

const emptyForm = { name: '', code: '', description: '', customer: '', team: '', status: 'active', startDate: '', deadlineDate: '' }

export default function ProjectsPage() {
  const qc = useQueryClient()
  const { columns } = useTableColumns(PROJECTS_SETTINGS_KEY, DEFAULT_PROJECT_COLUMNS)
  const [search, setSearch] = useState('')
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilter>>({})
  const [columnSort, setColumnSort] = useState<ColumnSort | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Project | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState<string | null>(null)

  const { data: projects = [], isLoading, error: loadError } = useQuery({
    queryKey: ['projects'],
    queryFn: async () => (await api.get<Project[]>('/api/projects')).data,
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['projects'] })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim(),
        description: form.description.trim() || undefined,
        customer: form.customer.trim() || null,
        team: form.team.trim() || null,
        status: form.status,
        startDate: form.startDate || undefined,
        deadlineDate: form.deadlineDate || undefined,
      }
      if (editing) return api.put(`/api/projects/${editing.id}`, payload)
      return api.post('/api/projects', payload)
    },
    onSuccess: () => {
      setModalOpen(false)
      setEditing(null)
      setForm(emptyForm)
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/projects/${id}`),
    onSuccess: invalidate,
    onError: (err) => setError(getErrorMessage(err)),
  })

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (p: Project) => {
    setEditing(p)
    setError(null)
    setForm({
      name: p.name,
      code: p.code,
      description: p.description || '',
      customer: p.customer || '',
      team: p.team || '',
      status: p.status,
      startDate: p.startDate ? p.startDate.slice(0, 10) : '',
      deadlineDate: p.deadlineDate ? p.deadlineDate.slice(0, 10) : '',
    })
    setModalOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.code.trim()) {
      setError('Заполните название и код проекта')
      return
    }
    if (!/^[A-Za-zА-Яа-яЁё]+$/.test(form.code.trim())) {
      setError('Код проекта должен состоять только из букв (например, AR)')
      return
    }
    saveMutation.mutate()
  }

  const handleDelete = (p: Project) => {
    if (window.confirm(`Удалить проект «${p.name}»? Все модели, версии, узлы, экземпляры и спецификации будут удалены.`)) {
      deleteMutation.mutate(p.id)
    }
  }

  const cellText = (p: Project, key: string): string => {
    switch (key) {
      case 'code': return p.code
      case 'name': return `${p.name} ${p.description || ''}`
      case 'status': return statusOf(PROJECT_STATUSES, p.status).label
      case 'models': return String(p.modelGenerations?.length ?? 0)
      case 'lifespan': return p.startDate || p.deadlineDate ? formatLifespan(p.startDate, p.deadlineDate) : ''
      default: return ''
    }
  }

  const visibleColumns = useMemo(() => columns.filter((c) => c.visible), [columns])

  const columnValues = useMemo(() => {
    const map: Record<string, string[]> = {}
    for (const col of visibleColumns) {
      map[col.key] = projects.map((p) => cellText(p, col.key))
    }
    return map
  }, [projects, visibleColumns])

  const setColumnFilter = (key: string, filter: ColumnFilter | undefined) => {
    setColumnFilters((prev) => {
      const next = { ...prev }
      if (filter) next[key] = filter
      else delete next[key]
      return next
    })
  }

  const filtered = useMemo(() => {
    const active = Object.entries(columnFilters)
    let result = projects.filter((p) => {
      const okSearch = `${p.name} ${p.code} ${p.description || ''}`.toLowerCase().includes(search.toLowerCase())
      const okCols = active.every(([key, filter]) => matchesColumnFilter(cellText(p, key), filter))
      return okSearch && okCols
    })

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
    }
    return result
  }, [projects, search, columnFilters, columnSort])

  const sortLabel = columnSort
    ? visibleColumns.find((c) => c.key === columnSort.key)?.label || columnSort.key
    : null

  const renderCell = (p: Project, col: TableColumn) => {
    if (col.key === 'code') {
      return (
        <td key={col.key} className="px-5 py-3">
          <Link to={`/projects/${p.id}`} className="font-mono text-xs bg-gray-100 px-2 py-1 rounded">{p.code}</Link>
        </td>
      )
    }
    if (col.key === 'name') {
      return (
        <td key={col.key} className="px-3 py-3">
          <Link to={`/projects/${p.id}`} className="font-medium text-gray-900 hover:text-blue-600">{p.name}</Link>
          {p.description && <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{p.description}</p>}
        </td>
      )
    }
    if (col.key === 'status') {
      const st = statusOf(PROJECT_STATUSES, p.status)
      return <td key={col.key} className="px-3 py-3"><StatusBadge label={st.label} className={st.className} /></td>
    }
    if (col.key === 'models') {
      return (
        <td key={col.key} className="px-3 py-3 text-gray-600">
          <span className="font-medium text-gray-800">{p.modelGenerations?.length ?? 0}</span>
          <span className="text-xs text-gray-400"> · версий: {p.models?.length ?? 0}</span>
        </td>
      )
    }
    if (col.key === 'lifespan') {
      return <td key={col.key} className="px-3 py-3 text-gray-600 whitespace-nowrap">{formatLifespan(p.startDate, p.deadlineDate)}</td>
    }
    return <td key={col.key} className="px-3 py-3 text-gray-600">—</td>
  }

  const renderTable = () => (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-auto">
      {isLoading ? (
        <LoadingBlock />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Нет проектов"
          description={projects.length === 0 ? 'Начните с создания первого проекта робота' : 'Нет проектов по заданным фильтрам'}
          action={
            projects.length === 0 ? (
              <button className={btnPrimary} onClick={openCreate}>
                <Plus className="w-4 h-4" /> Создать проект
              </button>
            ) : undefined
          }
        />
      ) : (
        <table className="w-full text-sm min-w-[760px]">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              {visibleColumns.map((col) => (
                <th key={col.key} className="px-3 py-3 text-left whitespace-nowrap first:pl-5">
                  <div className="flex items-center gap-1.5">
                    <span>{col.label}</span>
                    <ColumnFilterMenu
                      label={col.label}
                      values={columnValues[col.key] || []}
                      filter={columnFilters[col.key]}
                      numeric={col.key === 'models'}
                      sortDirection={columnSort?.key === col.key ? columnSort.direction : null}
                      onSort={(direction) => setColumnSort({ key: col.key, direction })}
                      onChange={(filter) => setColumnFilter(col.key, filter)}
                    />
                  </div>
                </th>
              ))}
              <th className="px-5 py-3 text-right">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-gray-50">
                {visibleColumns.map((col) => renderCell(p, col))}
                <td className="px-5 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <Link to={`/projects/${p.id}`} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Открыть">
                      <ChevronRight className="w-4 h-4" />
                    </Link>
                    <button onClick={() => openEdit(p)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Редактировать">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(p)} className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded" title="Удалить">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )

  return (
    <Layout>
      <PageHeader
        title="Проекты"
        subtitle="Управление проектами роботов, моделями (поколениями), версиями и спецификациями"
        actions={
          <>
            <Link to="/settings/projects" className={btnSecondary}>
              <Settings className="w-4 h-4" /> Настройки блока
            </Link>
            <button className={btnPrimary} onClick={openCreate}>
              <Plus className="w-4 h-4" /> Создать проект
            </button>
          </>
        }
      />

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-6 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative max-w-md flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Поиск по названию или коду..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} pl-9`}
          />
        </div>
        <span className="text-xs text-gray-500 whitespace-nowrap">
          Показано: <b className="text-gray-700">{filtered.length}</b> из {projects.length}
        </span>
        {Object.keys(columnFilters).length > 0 && (
          <button type="button" onClick={() => setColumnFilters({})} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
            <X className="w-3.5 h-3.5" /> Сбросить фильтры столбцов
          </button>
        )}
        {columnSort && sortLabel && (
          <button type="button" onClick={() => setColumnSort(null)} className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline" title="Сбросить сортировку">
            Сортировка: {sortLabel} {columnSort.direction === 'asc' ? 'А > Я' : 'Я > А'} <X className="w-3.5 h-3.5" />
          </button>
        )}
        <div className="sm:ml-auto">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className={btnSecondary}
            title="Развернуть таблицу"
          >
            <Maximize2 className="w-4 h-4" /> Развернуть таблицу
          </button>
        </div>
      </div>

      {(loadError || error) && <ErrorBox message={error || getErrorMessage(loadError)} />}

      {!expanded && renderTable()}

      {expanded && (
        <div className="fixed inset-0 z-[70] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-semibold text-gray-900">Проекты</h3>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700"
            >
              <Minimize2 className="w-3.5 h-3.5" /> Свернуть
            </button>
          </div>
          <div className="flex-1 overflow-auto">{renderTable()}</div>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Редактировать проект' : 'Новый проект'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBox message={error} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Код проекта" required>
              <input className={inputCls} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="AR" />
              <p className="text-xs text-gray-500 mt-1">Буквенный код проекта, например AR. Коды моделей и версий — цифрами (AR → модель 4 → версия 1 → экземпляр 001).</p>
            </FormField>
            <FormField label="Статус">
              <select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {toOptions(PROJECT_STATUSES).map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField label="Название" required>
            <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Заказчик">
              <input className={inputCls} value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} />
            </FormField>
            <FormField label="Команда">
              <input className={inputCls} value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Описание">
            <textarea className={inputCls} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Дата создания проекта">
              <input type="date" className={inputCls} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </FormField>
            <FormField label="Дата окончания проекта">
              <input type="date" className={inputCls} value={form.deadlineDate} onChange={(e) => setForm({ ...form, deadlineDate: e.target.value })} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setModalOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Сохранение...' : 'Сохранить'}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  )
}