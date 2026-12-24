import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowLeft, ArrowUp, RefreshCw, RotateCcw, Save } from 'lucide-react'
import Layout from '../components/Layout'
import { PageHeader, ErrorBox, LoadingBlock, inputCls, btnPrimary, btnSecondary } from '../components/ui'
import { api, getErrorMessage } from '../services/api'
import type { CurrencyRates } from '../types'
import {
  DEFAULT_PROJECT_COLUMNS,
  DEFAULT_SPEC_COLUMNS,
  PROJECTS_SETTINGS_KEY,
  SPEC_SETTINGS_KEY,
  TableColumn,
  fetchTableColumns,
  mergeColumns,
} from '../services/tableSettings'

function formatCbrDate(value?: string | null) {
  if (!value) return ''
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value
}

function formatRateDateTime(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function moveColumn(list: TableColumn[], index: number, direction: -1 | 1): TableColumn[] {
  const target = index + direction
  if (target < 0 || target >= list.length) return list
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item)
  return next
}

function ColumnsEditor({
  title,
  description,
  columns,
  onChange,
}: {
  title: string
  description: string
  columns: TableColumn[]
  onChange: (next: TableColumn[]) => void
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
      <h3 className="font-semibold text-gray-900">{title}</h3>
      <p className="text-sm text-gray-500 mt-1 mb-4">{description}</p>
      <div className="space-y-2">
        {columns.map((col, index) => (
          <div key={col.key} className="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2">
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => onChange(moveColumn(columns, index, -1))}
                disabled={index === 0}
                className="p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-30"
                title="Выше"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChange(moveColumn(columns, index, 1))}
                disabled={index === columns.length - 1}
                className="p-0.5 text-gray-400 hover:text-gray-700 disabled:opacity-30"
                title="Ниже"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs text-gray-500 w-20 shrink-0 cursor-pointer">
              <input
                type="checkbox"
                checked={col.visible}
                onChange={(e) =>
                  onChange(columns.map((c, i) => (i === index ? { ...c, visible: e.target.checked } : c)))
                }
                className="rounded border-gray-300"
              />
              Показ.
            </label>
            <input
              className={`${inputCls} flex-1`}
              value={col.label}
              onChange={(e) =>
                onChange(columns.map((c, i) => (i === index ? { ...c, label: e.target.value } : c)))
              }
              placeholder="Название столбца"
            />
            <span className="text-[11px] font-mono text-gray-400 w-44 shrink-0 truncate" title={col.key}>
              {col.key}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function TableSettingsPage() {
  const qc = useQueryClient()
  const [projectColumns, setProjectColumns] = useState<TableColumn[]>(DEFAULT_PROJECT_COLUMNS)
  const [specColumns, setSpecColumns] = useState<TableColumn[]>(DEFAULT_SPEC_COLUMNS)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [ratesForm, setRatesForm] = useState({ USD: '80', EUR: '95', CNY: '12' })
  const [ratesNotice, setRatesNotice] = useState<string | null>(null)
  const [slaForm, setSlaForm] = useState({
    initiationBeforeContractDays: '60',
    contractMinDaysAfterResults: '10',
    contractMaxDaysAfterResults: '20',
    eisDays: '3',
    paymentDaysAfterAcceptance: '7',
    collegialThresholdAmount: '5000000',
    calendarText: '',
  })
  const [slaNotice, setSlaNotice] = useState<string | null>(null)

  const projectsQuery = useQuery({
    queryKey: ['table-settings', PROJECTS_SETTINGS_KEY],
    queryFn: () => fetchTableColumns(PROJECTS_SETTINGS_KEY),
  })
  const specQuery = useQuery({
    queryKey: ['table-settings', SPEC_SETTINGS_KEY],
    queryFn: () => fetchTableColumns(SPEC_SETTINGS_KEY),
  })

  useEffect(() => {
    if (!projectsQuery.isLoading) {
      setProjectColumns(mergeColumns(DEFAULT_PROJECT_COLUMNS, projectsQuery.data))
    }
  }, [projectsQuery.data, projectsQuery.isLoading])

  useEffect(() => {
    if (!specQuery.isLoading) {
      setSpecColumns(mergeColumns(DEFAULT_SPEC_COLUMNS, specQuery.data))
    }
  }, [specQuery.data, specQuery.isLoading])

  const ratesQuery = useQuery({
    queryKey: ['currency-rates'],
    queryFn: async () => (await api.get<CurrencyRates>('/api/currencies/rates')).data,
  })

  const slaQuery = useQuery({
    queryKey: ['procurement-sla-settings'],
    queryFn: async () => (await api.get<any>('/api/procurement/sla-settings')).data,
  })

  useEffect(() => {
    const data = slaQuery.data
    if (!data) return
    setSlaForm({
      initiationBeforeContractDays: String(data.initiationBeforeContractDays ?? 60),
      contractMinDaysAfterResults: String(data.contractMinDaysAfterResults ?? 10),
      contractMaxDaysAfterResults: String(data.contractMaxDaysAfterResults ?? 20),
      eisDays: String(data.eisDays ?? 3),
      paymentDaysAfterAcceptance: String(data.paymentDaysAfterAcceptance ?? 7),
      collegialThresholdAmount: String(data.collegialThresholdAmount ?? 5000000),
      calendarText: Array.isArray(data.calendar)
        ? data.calendar.map((row: any) => `${row.date}=${row.working ? 'work' : 'holiday'}${row.note ? ` # ${row.note}` : ''}`).join('\n')
        : '',
    })
  }, [slaQuery.data])

  const saveSlaMutation = useMutation({
    mutationFn: async () => {
      const calendar = slaForm.calendarText
        .split(/\r?\n/)
        .map((line) => line.split('#')[0].trim())
        .filter(Boolean)
        .map((line) => {
          const [date, kind] = line.split('=').map((part) => part.trim().toLowerCase())
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
          return { date, working: kind === 'work' || kind === 'рабочий' }
        })
        .filter(Boolean)
      const res = await api.put('/api/procurement/sla-settings', {
        initiationBeforeContractDays: Number(slaForm.initiationBeforeContractDays),
        contractMinDaysAfterResults: Number(slaForm.contractMinDaysAfterResults),
        contractMaxDaysAfterResults: Number(slaForm.contractMaxDaysAfterResults),
        eisDays: Number(slaForm.eisDays),
        paymentDaysAfterAcceptance: Number(slaForm.paymentDaysAfterAcceptance),
        collegialThresholdAmount: Number(slaForm.collegialThresholdAmount),
        eisDayType: 'working',
        paymentDayType: 'working',
        calendar,
      })
      return res.data
    },
    onSuccess: () => {
      setSlaNotice('Правила сроков и производственный календарь сохранены.')
      setError(null)
      qc.invalidateQueries({ queryKey: ['procurement-sla-settings'] })
    },
    onError: (err) => {
      setSlaNotice(null)
      setError(getErrorMessage(err))
    },
  })

  useEffect(() => {
    if (ratesQuery.data?.rates) {
      setRatesForm({
        USD: String(ratesQuery.data.rates.USD ?? ''),
        EUR: String(ratesQuery.data.rates.EUR ?? ''),
        CNY: String(ratesQuery.data.rates.CNY ?? ''),
      })
    }
  }, [ratesQuery.data])

  const ratesMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put('/api/currencies/rates', {
        rates: {
          RUB: 1,
          USD: Number(ratesForm.USD),
          EUR: Number(ratesForm.EUR),
          CNY: Number(ratesForm.CNY),
        },
      })
      return res.data as CurrencyRates
    },
    onSuccess: (data) => {
      if (data?.rates) {
        setRatesForm({
          USD: String(data.rates.USD ?? ''),
          EUR: String(data.rates.EUR ?? ''),
          CNY: String(data.rates.CNY ?? ''),
        })
      }
      setRatesNotice('Курсы валют сохранены. Ручные корректировки будут сохраняться при автоматическом обновлении.')
      setError(null)
      qc.invalidateQueries({ queryKey: ['currency-rates'] })
    },
    onError: (err) => {
      setRatesNotice(null)
      setError(getErrorMessage(err))
    },
  })

  const refreshRatesMutation = useMutation({
    mutationFn: async () => (await api.post<CurrencyRates>('/api/currencies/rates/refresh')).data,
    onSuccess: (data) => {
      if (data?.rates) {
        setRatesForm({
          USD: String(data.rates.USD ?? ''),
          EUR: String(data.rates.EUR ?? ''),
          CNY: String(data.rates.CNY ?? ''),
        })
      }
      setRatesNotice('Курсы загружены с официального сайта ЦБ РФ и сохранены.')
      setError(null)
      qc.invalidateQueries({ queryKey: ['currency-rates'] })
    },
    onError: (err) => {
      setRatesNotice(null)
      setError(getErrorMessage(err))
    },
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      await api.put(`/api/settings/${PROJECTS_SETTINGS_KEY}`, { value: { columns: projectColumns } })
      await api.put(`/api/settings/${SPEC_SETTINGS_KEY}`, { value: { columns: specColumns } })
    },
    onSuccess: () => {
      setError(null)
      setSaved(true)
      qc.invalidateQueries({ queryKey: ['table-settings'] })
    },
    onError: (err) => {
      setSaved(false)
      setError(getErrorMessage(err))
    },
  })

  const loading = projectsQuery.isLoading || specQuery.isLoading

  return (
    <Layout>
      <PageHeader
        title="Настройки блока «Закупки и производство»"
        subtitle="Курсы валют и форма таблиц блока «Проекты»: порядок, названия и видимость столбцов."
        actions={
          <Link to="/projects" className={btnSecondary}>
            <ArrowLeft className="w-4 h-4" /> К проектам
          </Link>
        }
      />

      <ErrorBox message={error} />
      {saved && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm">
          Настройки сохранены. Новый порядок и названия столбцов уже действуют в таблицах блока.
        </div>
      )}
      {loading && <LoadingBlock />}

      {!loading && (
        <>
          <div className="space-y-6">
            <ColumnsEditor
              title="Таблица «Проекты»"
              description="Столбцы списка проектов: код, название, статус, количество моделей, срок жизни проекта."
              columns={projectColumns}
              onChange={(next) => { setProjectColumns(next); setSaved(false) }}
            />
            <ColumnsEditor
              title="Таблица спецификации (позиции в моделях)"
              description="Столбцы таблиц позиций во всех моделях проектов: подписи, порядок и видимость. Ссылка и комментарий доступны как столбцы."
              columns={specColumns}
              onChange={(next) => { setSpecColumns(next); setSaved(false) }}
            />

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900">Курсы валют</h3>
              <p className="text-sm text-gray-500 mt-1 mb-3">
                Курсы загружаются автоматически с официального сайта ЦБ РФ (cbr.ru). Сколько рублей стоит 1 единица валюты. Курс фиксируется в момент создания КП и далее не меняется при изменении настроек. При необходимости значение можно скорректировать вручную — ручная корректировка сохраняется и не перезаписывается автоматическим обновлением.
              </p>
              <div className="mb-4 space-y-1 text-xs">
                {ratesQuery.data?.cbrError && (
                  <p className="text-amber-700">
                    Не удалось автоматически обновить курс ЦБ РФ: {ratesQuery.data.cbrError}. Используются сохранённые значения.
                  </p>
                )}
                {ratesQuery.data?.cbrDate && (
                  <p className="text-gray-500">
                    Курс ЦБ РФ на <b className="text-gray-700">{formatCbrDate(ratesQuery.data.cbrDate)}</b>
                    {ratesQuery.data.fetchedAt ? ` · загружен ${formatRateDateTime(ratesQuery.data.fetchedAt)}` : ''}
                  </p>
                )}
                {ratesQuery.data?.source === 'default' && (
                  <p className="text-gray-500">Курс ЦБ РФ ещё не загружен — используются базовые значения.</p>
                )}
                {(ratesQuery.data?.manualOverrides?.length || 0) > 0 && (
                  <p className="text-blue-700">
                    Ручная коррекция: <b>{ratesQuery.data?.manualOverrides?.join(', ')}</b>. Кнопка «Обновить из ЦБ РФ» заменит ручные значения официальным курсом.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(['USD', 'EUR', 'CNY'] as const).map((code) => (
                  <label key={code} className="block">
                    <span className="block text-sm font-medium text-gray-700 mb-1">
                      1 {code} = … ₽
                      {ratesQuery.data?.manualOverrides?.includes(code) && (
                        <span className="ml-1.5 text-[11px] font-normal text-blue-600">ручная коррекция</span>
                      )}
                    </span>
                    <input
                      type="number"
                      min={0.0001}
                      step={0.01}
                      className={inputCls}
                      value={ratesForm[code]}
                      onChange={(e) => { setRatesForm((prev) => ({ ...prev, [code]: e.target.value })); setRatesNotice(null) }}
                    />
                  </label>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-gray-500">1 RUB = 1 ₽ (базовая валюта)</span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() => refreshRatesMutation.mutate()}
                    disabled={refreshRatesMutation.isPending || ratesMutation.isPending}
                  >
                    <RefreshCw className={`w-4 h-4 ${refreshRatesMutation.isPending ? 'animate-spin' : ''}`} />
                    {refreshRatesMutation.isPending ? 'Загрузка...' : 'Обновить из ЦБ РФ'}
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    onClick={() => ratesMutation.mutate()}
                    disabled={ratesMutation.isPending || refreshRatesMutation.isPending}
                  >
                    <Save className="w-4 h-4" /> {ratesMutation.isPending ? 'Сохранение...' : 'Сохранить курсы'}
                  </button>
                </div>
              </div>
              {ratesNotice && <p className="mt-2 text-xs text-green-700">{ratesNotice}</p>}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5 mb-5">
            <h3 className="font-semibold text-gray-900 mb-1">Контрольные сроки закупок и производственный календарь</h3>
            <p className="text-xs text-gray-500 mb-3">
              Инициирование — календарные дни до плановой даты договора; заключение договора — окно календарных дней после итогов;
              ЕИС и оплата — рабочие дни. Особые дни указывайте построчно: <code>2027-01-09=work</code> (рабочий) или <code>2027-12-31=holiday</code> (нерабочий).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="block text-sm">
                <span className="block text-gray-700 mb-1">Инициирование, дней до договора</span>
                <input type="number" min={0} className={inputCls} value={slaForm.initiationBeforeContractDays} onChange={(e) => setSlaForm({ ...slaForm, initiationBeforeContractDays: e.target.value })} />
              </label>
              <label className="block text-sm">
                <span className="block text-gray-700 mb-1">Договор после итогов: от, дней</span>
                <input type="number" min={0} className={inputCls} value={slaForm.contractMinDaysAfterResults} onChange={(e) => setSlaForm({ ...slaForm, contractMinDaysAfterResults: e.target.value })} />
              </label>
              <label className="block text-sm">
                <span className="block text-gray-700 mb-1">Договор после итогов: до, дней</span>
                <input type="number" min={0} className={inputCls} value={slaForm.contractMaxDaysAfterResults} onChange={(e) => setSlaForm({ ...slaForm, contractMaxDaysAfterResults: e.target.value })} />
              </label>
              <label className="block text-sm">
                <span className="block text-gray-700 mb-1">ЕИС, рабочих дней</span>
                <input type="number" min={1} className={inputCls} value={slaForm.eisDays} onChange={(e) => setSlaForm({ ...slaForm, eisDays: e.target.value })} />
              </label>
              <label className="block text-sm">
                <span className="block text-gray-700 mb-1">Оплата после приёмки, рабочих дней</span>
                <input type="number" min={1} className={inputCls} value={slaForm.paymentDaysAfterAcceptance} onChange={(e) => setSlaForm({ ...slaForm, paymentDaysAfterAcceptance: e.target.value })} />
              </label>
              <label className="block text-sm">
                <span className="block text-gray-700 mb-1">Порог КК (коллегиальное решение), ₽</span>
                <input type="number" min={0} className={inputCls} value={slaForm.collegialThresholdAmount} onChange={(e) => setSlaForm({ ...slaForm, collegialThresholdAmount: e.target.value })} />
              </label>
            </div>
            <label className="block text-sm mt-3">
              <span className="block text-gray-700 mb-1">Особые рабочие/нерабочие дни (по одному в строке)</span>
              <textarea className={inputCls} rows={3} value={slaForm.calendarText} onChange={(e) => setSlaForm({ ...slaForm, calendarText: e.target.value })} placeholder="2027-01-09=work&#10;2027-12-31=holiday" />
            </label>
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-xs text-gray-500">Базово: пн–пт рабочие, суббота/воскресенье и государственные праздники РФ — нерабочие.</span>
              <button type="button" className={btnPrimary} onClick={() => saveSlaMutation.mutate()} disabled={saveSlaMutation.isPending}>
                <Save className="w-4 h-4" /> {saveSlaMutation.isPending ? 'Сохранение...' : 'Сохранить сроки и календарь'}
              </button>
            </div>
            {slaNotice && <p className="mt-2 text-xs text-green-700">{slaNotice}</p>}
          </div>

          <div className="sticky bottom-4 mt-6 bg-white border border-gray-200 rounded-xl shadow-md p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={btnSecondary}
                onClick={() => { setProjectColumns(DEFAULT_PROJECT_COLUMNS); setSaved(false) }}
              >
                <RotateCcw className="w-4 h-4" /> Сбросить таблицу проектов
              </button>
              <button
                type="button"
                className={btnSecondary}
                onClick={() => { setSpecColumns(DEFAULT_SPEC_COLUMNS); setSaved(false) }}
              >
                <RotateCcw className="w-4 h-4" /> Сбросить таблицу спецификации
              </button>
            </div>
            <button
              type="button"
              className={btnPrimary}
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
            >
              <Save className="w-4 h-4" /> {saveMutation.isPending ? 'Сохранение...' : 'Сохранить настройки'}
            </button>
          </div>
        </>
      )}
    </Layout>
  )
}