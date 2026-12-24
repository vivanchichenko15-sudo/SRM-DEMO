import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, FileText, Trash2 } from 'lucide-react'
import { api, getErrorMessage } from '../services/api'
import { CONTRACT_WORKFLOW_STATUSES, toOptions } from '../services/labels'
import { downloadProcurementFile } from '../services/download'
import { ErrorBox, FormField, btnPrimary, inputCls } from './ui'
import type { Contract, ProcurementFile } from '../types'

const emptyForm = { number: '', receivedAt: '', status: 'in_progress', notes: '' }

export default function ContractPanel({
  partListId,
  contract,
  onSaved,
}: {
  partListId?: string
  contract: Contract | null
  onSaved?: () => void
}) {
  const qc = useQueryClient()
  const [form, setForm] = useState(emptyForm)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setForm({
      number: contract?.number || '',
      receivedAt: contract?.receivedAt ? String(contract.receivedAt).slice(0, 10) : '',
      status: contract?.status || 'in_progress',
      notes: contract?.notes || '',
    })
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setError(null)
  }, [contract?.id, contract?.number, contract?.receivedAt, contract?.status, contract?.notes])

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['contracts'] })
    qc.invalidateQueries({ queryKey: ['purchase-orders'] })
    qc.invalidateQueries({ queryKey: ['part-lists'] })
    if (partListId) {
      qc.invalidateQueries({ queryKey: ['part-list', partListId] })
      qc.invalidateQueries({ queryKey: ['part-list-workflow', partListId] })
    }
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        number: form.number.trim() || null,
        receivedAt: form.receivedAt || null,
        status: form.status,
        notes: form.notes.trim() || null,
      }
      const saved = contract
        ? (await api.put<Contract>(`/api/contracts/${contract.id}`, payload)).data
        : (
            await api.post<Contract>('/api/contracts', {
              ...payload,
              partListId: partListId || undefined,
            })
          ).data
      if (file) {
        const fd = new FormData()
        fd.append('file', file)
        await api.post(`/api/contracts/${saved.id}/files`, fd)
      }
      return saved
    },
    onSuccess: () => {
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setError(null)
      setNotice('Договор сохранён')
      invalidate()
      onSaved?.()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteFileMutation = useMutation({
    mutationFn: async (fileId: string) => api.delete(`/api/procurement/files/${fileId}`),
    onSuccess: () => {
      setError(null)
      setNotice('Файл договора удалён')
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setNotice(null)
    saveMutation.mutate()
  }

  const files: ProcurementFile[] = contract?.files || []

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <ErrorBox message={error} />}
      {notice && (
        <div className="px-3 py-2 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm">
          {notice}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="Номер договора">
          <input
            className={inputCls}
            value={form.number}
            onChange={(e) => setForm({ ...form, number: e.target.value })}
            placeholder="Например, Д-001/2026"
          />
        </FormField>
        <FormField label="Дата получения договора">
          <input
            type="date"
            className={inputCls}
            value={form.receivedAt}
            onChange={(e) => setForm({ ...form, receivedAt: e.target.value })}
          />
        </FormField>
        <FormField label="Статус договора">
          <select
            className={inputCls}
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            {toOptions(CONTRACT_WORKFLOW_STATUSES).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </FormField>
      </div>
      <FormField label="Примечание">
        <textarea
          className={inputCls}
          rows={2}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </FormField>
      <div>
        <p className="text-sm font-medium text-gray-700 mb-1">Файл договора (Excel или PDF)</p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.xls,.xlsx,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e: ChangeEvent<HTMLInputElement>) => setFile(e.target.files?.[0] || null)}
            className="text-sm text-gray-600"
          />
          {file && <span className="text-xs text-gray-500">{file.name}</span>}
        </div>
        <p className="text-xs text-gray-500 mt-1">
          Файл загрузится при нажатии «Сохранить договор». Допустимы .xls, .xlsx и .pdf.
        </p>
      </div>
      {files.length > 0 && (
        <div className="border border-gray-200 rounded-lg divide-y divide-gray-100">
          {files.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="flex items-center gap-2 min-w-0 text-gray-700">
                <FileText className="w-4 h-4 text-gray-400 shrink-0" />
                <span className="truncate">{f.originalName || f.fileName}</span>
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                  title="Скачать файл"
                  onClick={() => downloadProcurementFile(f)}
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                  title="Удалить файл"
                  onClick={() => {
                    if (window.confirm(`Удалить файл «${f.originalName || f.fileName}»?`)) {
                      deleteFileMutation.mutate(f.id)
                    }
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-end">
        <button type="submit" className={btnPrimary} disabled={saveMutation.isPending}>
          {saveMutation.isPending ? 'Сохранение...' : contract ? 'Сохранить договор' : 'Создать договор'}
        </button>
      </div>
    </form>
  )
}
