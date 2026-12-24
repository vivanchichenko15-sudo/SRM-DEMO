export interface LabelConfig {
  label: string
  className: string
}

export const PROJECT_STATUSES: Record<string, LabelConfig> = {
  active: { label: 'Активный', className: 'bg-green-100 text-green-700' },
  paused: { label: 'Приостановлен', className: 'bg-yellow-100 text-yellow-700' },
  inactive: { label: 'Неактивный', className: 'bg-gray-100 text-gray-600' },
}

export const MODEL_STATUSES: Record<string, LabelConfig> = {
  planning: { label: 'Планирование', className: 'bg-indigo-100 text-indigo-700' },
  in_development: { label: 'В разработке', className: 'bg-blue-100 text-blue-700' },
  development_completed: { label: 'Разработка завершена', className: 'bg-cyan-100 text-cyan-700' },
  assembly: { label: 'Сборка', className: 'bg-amber-100 text-amber-700' },
  testing: { label: 'Тестирование', className: 'bg-purple-100 text-purple-700' },
  ready: { label: 'Готово', className: 'bg-green-100 text-green-700' },
}

export const INSTANCE_STATUSES: Record<string, LabelConfig> = {
  planned: { label: 'Запланирован', className: 'bg-gray-100 text-gray-700' },
  in_production: { label: 'В производстве', className: 'bg-blue-100 text-blue-700' },
  assembled: { label: 'Собран', className: 'bg-cyan-100 text-cyan-700' },
  in_operation: { label: 'Передан в эксплуатацию', className: 'bg-green-100 text-green-700' },
  decommissioned: { label: 'Списан', className: 'bg-red-100 text-red-700' },
}

export const WAVE_STATUSES: Record<string, LabelConfig> = {
  planned: { label: 'Запланирована', className: 'bg-gray-100 text-gray-700' },
  in_progress: { label: 'В работе', className: 'bg-blue-100 text-blue-700' },
  completed: { label: 'Завершена', className: 'bg-green-100 text-green-700' },
}

export const QUOTATION_STATUSES: Record<string, LabelConfig> = {
  requested: { label: 'Запрошено', className: 'bg-gray-100 text-gray-600' },
  received: { label: 'КП получено', className: 'bg-purple-100 text-purple-700' },
  negotiating: { label: 'На согласовании', className: 'bg-orange-100 text-orange-700' },
  accepted: { label: 'Согласовано', className: 'bg-green-100 text-green-700' },
  rejected: { label: 'Отклонено', className: 'bg-red-100 text-red-700' },
}

export const PART_LIST_STATUSES: Record<string, LabelConfig> = {
  draft: { label: 'Черновик', className: 'bg-gray-100 text-gray-700' },
  sent: { label: 'Отправлено исполнителям', className: 'bg-blue-100 text-blue-700' },
  quotes: { label: 'Получены КП', className: 'bg-purple-100 text-purple-700' },
  ordered: { label: 'Заказы сформированы', className: 'bg-green-100 text-green-700' },
  paused: { label: 'На паузе', className: 'bg-yellow-100 text-yellow-800' },
  completed: { label: 'Завершено', className: 'bg-emerald-100 text-emerald-700' },
  cancelled: { label: 'Отменено', className: 'bg-red-100 text-red-700' },
}

export const RFQ_STATUSES: Record<string, LabelConfig> = {
  sent: { label: 'Отправлено', className: 'bg-blue-100 text-blue-700' },
  completed: { label: 'Завершено', className: 'bg-green-100 text-green-700' },
  cancelled: { label: 'Отменено', className: 'bg-red-100 text-red-700' },
}

export const RFQ_RECIPIENT_STATUSES: Record<string, LabelConfig> = {
  sent: { label: 'Отправлено', className: 'bg-blue-100 text-blue-700' },
  received: { label: 'Ответ получен', className: 'bg-green-100 text-green-700' },
  declined: { label: 'Отказ', className: 'bg-red-100 text-red-700' },
}

export const BATCH_ITEM_STATUSES: Record<string, LabelConfig> = {
  pending: { label: 'Ожидается', className: 'bg-gray-100 text-gray-600' },
  received: { label: 'Получено', className: 'bg-green-100 text-green-700' },
  partial: { label: 'Частично', className: 'bg-yellow-100 text-yellow-700' },
  missing: { label: 'Недоставлено', className: 'bg-red-100 text-red-700' },
  defective: { label: 'Брак', className: 'bg-orange-100 text-orange-700' },
}

export const PROCUREMENT_STATUSES: Record<string, LabelConfig> = {
  initiative: { label: 'Инициатива', className: 'bg-gray-100 text-gray-700' },
  preparation: { label: 'Подготовка', className: 'bg-slate-100 text-slate-700' },
  quotation_request: { label: 'Запрос КП', className: 'bg-yellow-100 text-yellow-700' },
  approval: { label: 'Согласование', className: 'bg-amber-100 text-amber-700' },
  paused: { label: 'На паузе', className: 'bg-yellow-100 text-yellow-800' },
  launched: { label: 'Запущен', className: 'bg-blue-100 text-blue-700' },
  in_production: { label: 'В производстве', className: 'bg-indigo-100 text-indigo-700' },
  in_delivery: { label: 'В доставке', className: 'bg-cyan-100 text-cyan-700' },
  arrived: { label: 'Прибыло', className: 'bg-teal-100 text-teal-700' },
  in_stock: { label: 'На складе', className: 'bg-green-100 text-green-700' },
  cancelled: { label: 'Отменён', className: 'bg-red-100 text-red-700' },
}

export const PAYMENT_STATUSES: Record<string, LabelConfig> = {
  not_paid: { label: 'Не оплачен', className: 'bg-gray-100 text-gray-600' },
  planned: { label: 'Запланирован', className: 'bg-blue-100 text-blue-700' },
  processing: { label: 'В обработке', className: 'bg-indigo-100 text-indigo-700' },
  partially_paid: { label: 'Частично оплачен', className: 'bg-yellow-100 text-yellow-700' },
  paid: { label: 'Оплачен', className: 'bg-green-100 text-green-700' },
}

export const PART_LIST_TYPE_LABELS: Record<string, string> = {
  details: 'Детали',
  standard: 'Стандартные изделия',
  purchased: 'Покупные изделия',
  assembly: 'Сборочные единицы',
  mixed: 'Смешанный',
  other: 'Прочее',
}

export const DECISION_TYPES: Record<string, LabelConfig> = {
  collegial: { label: 'Коллегиальное решение (КК)', className: 'bg-purple-100 text-purple-700' },
  personal: { label: 'Персональное решение (УЛ)', className: 'bg-blue-100 text-blue-700' },
}

export const PROCUREMENT_METHODS: Record<string, LabelConfig> = {
  contest: { label: 'Конкурс', className: 'bg-gray-100 text-gray-700' },
  auction: { label: 'Аукцион', className: 'bg-gray-100 text-gray-700' },
  request_proposals: { label: 'Запрос предложений', className: 'bg-gray-100 text-gray-700' },
  request_quotations: { label: 'Запрос котировок', className: 'bg-gray-100 text-gray-700' },
  sole_supplier: { label: 'Единственный производитель', className: 'bg-gray-100 text-gray-700' },
  address_request: { label: 'Адресный запрос', className: 'bg-gray-100 text-gray-700' },
  other: { label: 'Иное', className: 'bg-gray-100 text-gray-700' },
}

export const EXTERNAL_CS_STATUSES: Record<string, LabelConfig> = {
  not_started: { label: 'Не начато', className: 'bg-gray-100 text-gray-600' },
  '01_initiation': { label: '01 Инициация', className: 'bg-blue-100 text-blue-700' },
  '02_preparation': { label: '02 Подготовка', className: 'bg-blue-100 text-blue-700' },
  '03_procedure': { label: '03 Процедура', className: 'bg-indigo-100 text-indigo-700' },
  '04_contract': { label: '04 Договор', className: 'bg-purple-100 text-purple-700' },
  '05_acceptance': { label: '05 Приёмка', className: 'bg-cyan-100 text-cyan-700' },
  '06_payment': { label: '06 Оплата', className: 'bg-amber-100 text-amber-700' },
  '07_closed': { label: '07 Закрытие', className: 'bg-green-100 text-green-700' },
}

export const CONTRACT_WORKFLOW_STATUSES: Record<string, LabelConfig> = {
  in_progress: { label: 'В работе', className: 'bg-blue-100 text-blue-700' },
  received: { label: 'Договор получен', className: 'bg-amber-100 text-amber-700' },
  signed: { label: 'Подписан', className: 'bg-green-100 text-green-700' },
  closed: { label: 'Закрыт', className: 'bg-gray-100 text-gray-600' },
}

export const CONTRACT_STATUSES: Record<string, LabelConfig> = {
  not_started: { label: 'Не начат', className: 'bg-gray-100 text-gray-600' },
  ...CONTRACT_WORKFLOW_STATUSES,
}

export const PRODUCTION_STATUSES: Record<string, LabelConfig> = {
  not_started: { label: 'Не начато', className: 'bg-gray-100 text-gray-600' },
  planned: { label: 'Запланировано', className: 'bg-blue-100 text-blue-700' },
  in_production: { label: 'В производстве', className: 'bg-indigo-100 text-indigo-700' },
  produced: { label: 'Произведено', className: 'bg-green-100 text-green-700' },
}

export const LOGISTICS_STATUSES: Record<string, LabelConfig> = {
  awaiting_shipment: { label: 'Ожидает отгрузки', className: 'bg-gray-100 text-gray-600' },
  shipped: { label: 'Отгружено', className: 'bg-blue-100 text-blue-700' },
  received_by_agent: { label: 'Получено агентом', className: 'bg-indigo-100 text-indigo-700' },
  in_transit: { label: 'В пути', className: 'bg-cyan-100 text-cyan-700' },
  arrived_office: { label: 'В офисе', className: 'bg-purple-100 text-purple-700' },
  transferred: { label: 'Передано на приёмку', className: 'bg-green-100 text-green-700' },
}

export const ACCEPTANCE_STATUSES: Record<string, LabelConfig> = {
  not_arrived: { label: 'Не прибыл', className: 'bg-gray-100 text-gray-600' },
  arrived: { label: 'Прибыл', className: 'bg-blue-100 text-blue-700' },
  reconciliation: { label: 'Сверка', className: 'bg-yellow-100 text-yellow-700' },
  accepted: { label: 'Принято', className: 'bg-green-100 text-green-700' },
  discrepancy: { label: 'Несоответствие', className: 'bg-red-100 text-red-700' },
  rework: { label: 'Устранение замечаний', className: 'bg-orange-100 text-orange-700' },
  repeated_acceptance: { label: 'Повторная приёмка', className: 'bg-cyan-100 text-cyan-700' },
}

export const AGENT_BATCH_STATUSES: Record<string, LabelConfig> = {
  forming: { label: 'Формируется', className: 'bg-gray-100 text-gray-600' },
  formed: { label: 'Сформирована', className: 'bg-blue-100 text-blue-700' },
  shipped: { label: 'Отправлена', className: 'bg-indigo-100 text-indigo-700' },
  in_transit: { label: 'В пути', className: 'bg-cyan-100 text-cyan-700' },
  arrived_office: { label: 'Прибыла в офис', className: 'bg-purple-100 text-purple-700' },
  closed: { label: 'Закрыта', className: 'bg-green-100 text-green-700' },
  cancelled: { label: 'Отменена', className: 'bg-red-100 text-red-700' },
}

export const BATCH_STATUSES: Record<string, LabelConfig> = {
  not_shipped: { label: 'Не отгружен', className: 'bg-gray-100 text-gray-700' },
  in_transit: { label: 'В пути', className: 'bg-blue-100 text-blue-700' },
  received: { label: 'Получен', className: 'bg-green-100 text-green-700' },
  partial: { label: 'Частично получен', className: 'bg-yellow-100 text-yellow-700' },
}

export const ITEM_TYPES: Record<string, LabelConfig> = {
  detail: { label: 'Деталь', className: 'bg-gray-100 text-gray-700' },
  standard: { label: 'Стандартное изделие', className: 'bg-sky-100 text-sky-700' },
  purchased: { label: 'Покупное изделие', className: 'bg-violet-100 text-violet-700' },
  assembly: { label: 'Сборочная единица', className: 'bg-amber-100 text-amber-700' },
  'Деталь': { label: 'Деталь', className: 'bg-gray-100 text-gray-700' },
  'Стандартное изделие': { label: 'Стандартное изделие', className: 'bg-sky-100 text-sky-700' },
  'Покупное изделие': { label: 'Покупное изделие', className: 'bg-violet-100 text-violet-700' },
  'Сборочная единица': { label: 'Сборочная единица', className: 'bg-amber-100 text-amber-700' },
}

export const ITEM_STATUSES: Record<string, LabelConfig> = {
  approved: { label: 'Утверждено', className: 'bg-green-100 text-green-700' },
  recommended: { label: 'Рекомендовано', className: 'bg-yellow-100 text-yellow-700' },
  'Утверждено': { label: 'Утверждено', className: 'bg-green-100 text-green-700' },
  'Рекомендовано': { label: 'Рекомендовано', className: 'bg-yellow-100 text-yellow-700' },
}

export function statusOf(dict: Record<string, LabelConfig>, key?: string | null): LabelConfig {
  if (key && dict[key]) return dict[key]
  return { label: key || '—', className: 'bg-gray-100 text-gray-600' }
}

export function formatDate(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('ru-RU')
}

export function formatMoney(value?: number | string | null, currency = 'RUB'): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (Number.isNaN(n)) return '—'
  return `${n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ${currency}`
}

export function formatWeight(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  return `${n.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} кг`
}

export function toOptions(dict: Record<string, LabelConfig>): { value: string; label: string }[] {
  return Object.entries(dict).map(([value, cfg]) => ({ value, label: cfg.label }))
}

export function formatLifespan(startDate?: string | null, endDate?: string | null): string {
  if (!startDate && !endDate) return '—'
  if (startDate && endDate) return `${formatDate(startDate)} — ${formatDate(endDate)}`
  if (startDate) return `с ${formatDate(startDate)}`
  return `до ${formatDate(endDate)}`
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDecimal(value?: string | number | null): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (Number.isNaN(n)) return String(value)
  return n.toLocaleString('ru-RU', { maximumFractionDigits: 6 })
}