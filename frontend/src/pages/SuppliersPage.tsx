import { FormEvent, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, Pencil, Star } from 'lucide-react'
import Layout from '../components/Layout'
import {
  PageHeader,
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
import type { Supplier } from '../types'

const emptyForm = {
  name: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: '',
  rating: '',
  leadTimeDays: '',
  country: '',
  isForeign: false,
  notes: '',
}

export default function SuppliersPage() {
  const qc = useQueryClient()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Supplier | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState<string | null>(null)

  const { data: suppliers = [], isLoading, error: loadError } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => (await api.get<Supplier[]>('/api/suppliers')).data,
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['suppliers'] })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim() || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
        rating: form.rating ? Number(form.rating) : undefined,
        leadTimeDays: form.leadTimeDays !== '' ? Number(form.leadTimeDays) : undefined,
        country: form.country.trim() || undefined,
        isForeign: form.isForeign,
        notes: form.notes.trim() || undefined,
      }
      if (editing) return api.put(`/api/suppliers/${editing.id}`, payload)
      return api.post('/api/suppliers', payload)
    },
    onSuccess: () => { setModalOpen(false); setEditing(null); setForm(emptyForm); setError(null); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/api/suppliers/${id}`),
    onSuccess: invalidate,
    onError: (err) => setError(getErrorMessage(err)),
  })

  const openCreate = () => { setEditing(null); setForm(emptyForm); setError(null); setModalOpen(true) }
  const openEdit = (s: Supplier) => {
    setEditing(s)
    setError(null)
    const extra = s as Supplier & { leadTimeDays?: number | null; country?: string | null; isForeign?: boolean }
    setForm({
      name: s.name,
      contactPerson: s.contactPerson || '',
      email: s.email || '',
      phone: s.phone || '',
      address: s.address || '',
      rating: s.rating != null ? String(s.rating) : '',
      leadTimeDays: extra.leadTimeDays != null ? String(extra.leadTimeDays) : '',
      country: extra.country || '',
      isForeign: !!extra.isForeign,
      notes: s.notes || '',
    })
    setModalOpen(true)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) { setError('Укажите наименование производителя'); return }
    saveMutation.mutate()
  }

  return (
    <Layout>
      <PageHeader
        title="Производители"
        subtitle="Справочник производителей и контактные данные"
        actions={<button className={btnPrimary} onClick={openCreate}><Plus className="w-4 h-4" /> Добавить производителя</button>}
      />

      {(loadError || error) && <ErrorBox message={error || getErrorMessage(loadError)} />}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
        {isLoading ? (
          <LoadingBlock />
        ) : suppliers.length === 0 ? (
          <EmptyState
            title="Производителей пока нет"
            description="Добавьте первого производителя, чтобы создавать коммерческие предложения"
            action={<button className={btnPrimary} onClick={openCreate}><Plus className="w-4 h-4" /> Добавить производителя</button>}
          />
        ) : (
          <table className="w-full text-sm min-w-[760px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="px-5 py-3 text-left">Наименование</th>
                <th className="px-3 py-3 text-left">Контакт</th>
                <th className="px-3 py-3 text-left">Телефон</th>
                <th className="px-3 py-3 text-left">Email</th>
                <th className="px-3 py-3 text-left">Рейтинг</th>
                <th className="px-3 py-3 text-left">Срок поставки</th>
                <th className="px-3 py-3 text-left">Страна</th>
                <th className="px-5 py-3 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-medium text-gray-900">{s.name}</td>
                  <td className="px-3 py-3 text-gray-600">{s.contactPerson || '—'}</td>
                  <td className="px-3 py-3 text-gray-600">{s.phone || '—'}</td>
                  <td className="px-3 py-3 text-gray-600">{s.email || '—'}</td>
                  <td className="px-3 py-3">
                    {s.rating != null ? (
                      <span className="inline-flex items-center gap-1 text-amber-600 font-medium">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> {Number(s.rating).toFixed(1)}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="px-3 py-3 text-gray-600">
                    {(s as Supplier & { leadTimeDays?: number | null }).leadTimeDays != null
                      ? `${(s as Supplier & { leadTimeDays?: number | null }).leadTimeDays} дн.`
                      : '—'}
                  </td>
                  <td className="px-3 py-3 text-gray-600">
                    {(s as Supplier & { country?: string | null }).country || '—'}
                    {(s as Supplier & { isForeign?: boolean }).isForeign && (
                      <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">зарубежный</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => openEdit(s)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Редактировать"><Pencil className="w-4 h-4" /></button>
                      <button
                        onClick={() => { if (window.confirm(`Удалить производителя «${s.name}»?`)) deleteMutation.mutate(s.id) }}
                        className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                        title="Удалить"
                      >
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

      <Modal open={modalOpen} title={editing ? 'Редактировать производителя' : 'Новый производитель'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBox message={error} />
          <FormField label="Наименование" required>
            <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Контактное лицо">
              <input className={inputCls} value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
            </FormField>
            <FormField label="Телефон">
              <input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </FormField>
            <FormField label="Email">
              <input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </FormField>
            <FormField label="Рейтинг (0–5)">
              <input type="number" min={0} max={5} step={0.1} className={inputCls} value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} />
            </FormField>
            <FormField label="Срок поставки по умолчанию (дней)">
              <input
                type="number"
                min={0}
                className={inputCls}
                value={form.leadTimeDays}
                placeholder="Например, 30"
                onChange={(e) => setForm({ ...form, leadTimeDays: e.target.value })}
              />
            </FormField>
            <FormField label="Страна">
              <input
                className={inputCls}
                value={form.country}
                placeholder="Россия / Германия / Китай"
                onChange={(e) => setForm({ ...form, country: e.target.value })}
              />
            </FormField>
            <label className="flex items-center gap-2 text-sm text-gray-700 mt-6">
              <input
                type="checkbox"
                className="accent-blue-600"
                checked={form.isForeign}
                onChange={(e) => setForm({ ...form, isForeign: e.target.checked })}
              />
              Зарубежный производитель (оплата и доставка через агента)
            </label>
          </div>
          <FormField label="Адрес">
            <input className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </FormField>
          <FormField label="Заметки">
            <textarea className={inputCls} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setModalOpen(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveMutation.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>
    </Layout>
  )
}