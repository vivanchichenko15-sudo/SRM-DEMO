import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Download, Search } from 'lucide-react'
import Layout from '../components/Layout'
import ContractPanel from '../components/ContractPanel'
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
import { CONTRACT_WORKFLOW_STATUSES, statusOf, formatDate } from '../services/labels'
import { downloadProcurementFile } from '../services/download'
import type { Contract } from '../types'

type PartListOption = {
  id: string
  number: string
  project?: { id: string; name: string; code: string } | null
}

export default function ContractsPage() {
  const qc = useQueryClient()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Contract | null>(null)
  const [partListId, setPartListId] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState<string | null>(null)

  const { data: contracts = [], isLoading, error: loadError } = useQuery({
    queryKey: ['contracts'],
    queryFn: async () => (await api.get<Contract[]>('/api/contracts')).data,
  })
  const { data: partLists = [] } = useQuery({
    queryKey: ['part-lists'],
    queryFn: async () => (await api.get<PartListOption[]>('/api/part-lists')).data,
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return contracts
    return contracts.filter((c) =>
      [
        c.number,
        c.supplier?.name,
        c.quotation?.supplier?.name,
        c.quotation?.quotationNumber,
        c.partList?.number,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    )
  }, [contracts, search])

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/contracts/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contracts'] })
      qc.invalidateQueries({ queryKey: ['purchase-orders'] })
      qc.invalidateQueries({ queryKey: ['part-lists'] })
      qc.invalidateQueries({ queryKey: ['part-list'] })
      qc.invalidateQueries({ queryKey: ['part-list-workflow'] })
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const openCreate = () => {
    setEditing(null)
    setPartListId('')
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (contract: Contract) => {
    setEditing(contract)
    setPartListId(contract.partListId || '')
    setError(null)
    setModalOpen(true)
  }

  const closeModal = () => {
    setModalOpen(false)
    setEditing(null)
  }

  return (
    <Layout>
      <PageHeader
        title="Договоры"
        subtitle="Отработка договоров: номер, дата получения, файлы (Excel/PDF) и статусы"
        actions={
          <button className={btnPrimary} onClick={openCreate}>
            <Plus className="w-4 h-4" /> Добавить договор
          </button>
        }
      />

      {(loadError || error) && <ErrorBox message={error || getErrorMessage(loadError)} />}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            className={`${inputCls} pl-9`}
            placeholder="Поиск по номеру, производителю, Part List или КП..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
        {isLoading ? (
          <LoadingBlock />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Договоров пока нет"
            description="Добавьте договор или зафиксируйте решение КК/УЛ по Part List — черновик договора создастся автоматически"
            action={
              <button className={btnPrimary} onClick={openCreate}>
                <Plus className="w-4 h-4" /> Добавить договор
              </button>
            }
          />
        ) : (
          <table className="w-full text-sm min-w-[1000px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="px-5 py-3 text-left">Номер договора</th>
                <th className="px-3 py-3 text-left">Производитель</th>
                <th className="px-3 py-3 text-left">Part List</th>
                <th className="px-3 py-3 text-left">КП</th>
                <th className="px-3 py-3 text-left">Дата получения</th>
                <th className="px-3 py-3 text-left">Статус</th>
                <th className="px-3 py-3 text-left">Файлы</th>
                <th className="px-5 py-3 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((c) => {
                const st = statusOf(CONTRACT_WORKFLOW_STATUSES, c.status)
                const supplierName = c.supplier?.name || c.quotation?.supplier?.name || '—'
                const files = c.files || []
                return (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 font-medium text-gray-900">{c.number || '—'}</td>
                    <td className="px-3 py-3 text-gray-700">{supplierName}</td>
                    <td className="px-3 py-3 text-gray-600">
                      {c.partList ? (
                        <Link to={`/procurement/${c.partList.id}`} className="text-blue-700 hover:underline">
                          Part List {c.partList.number}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-3 text-gray-600">{c.quotation?.quotationNumber || '—'}</td>
                    <td className="px-3 py-3 text-gray-600">
                      {c.receivedAt ? formatDate(c.receivedAt) : '—'}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge label={st.label} className={st.className} />
                    </td>
                    <td className="px-3 py-3">
                      {files.length === 0 ? (
                        <span className="text-gray-400">—</span>
                      ) : (
                        <div className="flex flex-col gap-1">
                          {files.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => downloadProcurementFile(f)}
                              className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline max-w-[180px]"
                              title={f.originalName || f.fileName}
                            >
                              <Download className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{f.originalName || f.fileName}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                          title="Редактировать договор"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const label = c.number || c.partList?.number || c.id
                            if (window.confirm(`Удалить договор «${label}»?`)) deleteMutation.mutate(c.id)
                          }}
                          className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                          title="Удалить договор"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editing ? 'Редактировать договор' : 'Новый договор'}
        onClose={closeModal}
        wide
      >
        <div className="space-y-4">
          <ErrorBox message={error} />
          {editing ? (
            <div className="text-xs text-gray-500">
              Part List: {editing.partList ? `Part List ${editing.partList.number}` : '—'} · Производитель:{' '}
              {editing.supplier?.name || editing.quotation?.supplier?.name || '—'}
              {editing.quotation?.quotationNumber ? ` · КП ${editing.quotation.quotationNumber}` : ''}
            </div>
          ) : (
            <FormField label="Part List">
              <select
                className={inputCls}
                value={partListId}
                onChange={(e) => setPartListId(e.target.value)}
              >
                <option value="">— без привязки к Part List —</option>
                {partLists.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.number}
                    {p.project?.code ? ` · ${p.project.code}` : ''}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">
                При привязке к Part List производитель и КП подставятся из зафиксированного решения.
              </p>
            </FormField>
          )}
          <ContractPanel
            key={editing?.id || partListId || 'new-contract'}
            partListId={editing?.partListId || partListId || undefined}
            contract={editing}
            onSaved={closeModal}
          />
        </div>
      </Modal>
    </Layout>
  )
}
