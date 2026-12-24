export const PROCUREMENT_SLA_KEY = 'procurement.sla.v1';
export const PROCUREMENT_METHODS = [
  { value: 'contest', label: 'Конкурс' },
  { value: 'auction', label: 'Аукцион' },
  { value: 'request_proposals', label: 'Запрос предложений' },
  { value: 'request_quotations', label: 'Запрос котировок' },
  { value: 'sole_supplier', label: 'Единственный производитель' },
  { value: 'address_request', label: 'Адресный запрос' },
  { value: 'other', label: 'Иное' },
];
export const DECISION_TYPES = [
  { value: 'collegial', label: 'Коллегиальное решение (КК)' },
  { value: 'personal', label: 'Персональное решение (УЛ)' },
];

export const PART_LIST_TYPE_HINTS = [
  { value: 'details', label: 'Детали' },
  { value: 'standard', label: 'Стандартные изделия' },
  { value: 'purchased', label: 'Покупные изделия' },
  { value: 'assembly', label: 'Сборочные единицы' },
  { value: 'mixed', label: 'Смешанный' },
  { value: 'other', label: 'Прочее' },
];

export const EXTERNAL_CS_STATUSES = [
  { value: 'not_started', label: 'Не начато' },
  { value: '01_initiation', label: '01 Инициация' },
  { value: '02_preparation', label: '02 Подготовка' },
  { value: '03_procedure', label: '03 Процедура' },
  { value: '04_contract', label: '04 Договор' },
  { value: '05_acceptance', label: '05 Приёмка' },
  { value: '06_payment', label: '06 Оплата' },
  { value: '07_closed', label: '07 Закрытие' },
];

export const CONTRACT_STATUSES = [
  { value: 'not_started', label: 'Не начат' },
  { value: 'preparing', label: 'Подготовка' },
  { value: 'signed', label: 'Подписан' },
  { value: 'registered_eis', label: 'Зарегистрирован в ЕИС' },
];

export const PRODUCTION_STATUSES = [
  { value: 'not_started', label: 'Не начато' },
  { value: 'planned', label: 'Запланировано' },
  { value: 'in_production', label: 'В производстве' },
  { value: 'produced', label: 'Произведено' },
];

export const PAYMENT_STATUSES = [
  { value: 'not_paid', label: 'Не оплачено' },
  { value: 'planned', label: 'Запланировано' },
  { value: 'processing', label: 'В обработке' },
  { value: 'partially_paid', label: 'Частично оплачено' },
  { value: 'paid', label: 'Оплачено' },
];

export const LOGISTICS_STATUSES = [
  { value: 'awaiting_shipment', label: 'Ожидает отгрузки' },
  { value: 'shipped', label: 'Отгружено' },
  { value: 'received_by_agent', label: 'Получено агентом' },
  { value: 'in_transit', label: 'В пути' },
  { value: 'arrived_office', label: 'Прибыло в офис' },
  { value: 'transferred', label: 'Передано на приёмку' },
];

export const ACCEPTANCE_STATUSES = [
  { value: 'not_arrived', label: 'Товар не прибыл' },
  { value: 'arrived', label: 'Товар прибыл' },
  { value: 'reconciliation', label: 'Сверка накладной' },
  { value: 'accepted', label: 'Принято' },
  { value: 'discrepancy', label: 'Несоответствие' },
  { value: 'rework', label: 'Устранение замечаний' },
  { value: 'repeated_acceptance', label: 'Повторная приёмка' },
];

export const AGENT_BATCH_STATUSES = [
  { value: 'forming', label: 'Формируется' },
  { value: 'formed', label: 'Сформирована' },
  { value: 'shipped', label: 'Отправлена' },
  { value: 'in_transit', label: 'В пути' },
  { value: 'arrived_office', label: 'Прибыла в офис' },
  { value: 'closed', label: 'Закрыта' },
  { value: 'cancelled', label: 'Отменена' },
];

export interface ProcurementSlaSettings {
  initiationBeforeContractDays: number;
  contractMinDaysAfterResults: number;
  contractMaxDaysAfterResults: number;
  eisDays: number;
  eisDayType: 'calendar' | 'working';
  paymentDaysAfterAcceptance: number;
  paymentDayType: 'calendar' | 'working';
  collegialThresholdAmount: number;
  internalPaymentDays: number;
  calendar: { date: string; working: boolean; note?: string }[];
}

export const DEFAULT_PROCUREMENT_SLA: ProcurementSlaSettings = {
  initiationBeforeContractDays: 60,
  contractMinDaysAfterResults: 10,
  contractMaxDaysAfterResults: 20,
  eisDays: 3,
  eisDayType: 'working',
  paymentDaysAfterAcceptance: 7,
  paymentDayType: 'working',
  collegialThresholdAmount: 5000000,
  internalPaymentDays: 7,
  calendar: [],
};

export const dateOnly = (date: Date) => {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

export const toDateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const addCalendarDays = (date: Date, days: number) => {
  const result = dateOnly(date);
  result.setDate(result.getDate() + days);
  return result;
};

export const isWorkingDay = (date: Date, overrides: ProcurementSlaSettings['calendar']) => {
  const key = toDateKey(date);
  const override = overrides.find((entry) => entry.date === key);
  if (override) return override.working;
  const month = date.getMonth() + 1;
  const dayOfMonth = date.getDate();
  const fixedHoliday =
    (month === 1 && dayOfMonth <= 8) ||
    (month === 2 && dayOfMonth === 23) ||
    (month === 3 && dayOfMonth === 8) ||
    (month === 5 && dayOfMonth === 1) ||
    (month === 5 && dayOfMonth === 9) ||
    (month === 6 && dayOfMonth === 12) ||
    (month === 11 && dayOfMonth === 4);
  if (fixedHoliday) return false;
  const day = date.getDay();
  return day !== 0 && day !== 6;
};

export const addWorkingDays = (date: Date, days: number, overrides: ProcurementSlaSettings['calendar']) => {
  const result = dateOnly(date);
  let added = 0;
  let guard = 0;
  while (added < days && guard < 3660) {
    result.setDate(result.getDate() + 1);
    guard++;
    if (isWorkingDay(result, overrides)) added++;
  }
  return result;
};

export const addDaysByType = (
  date: Date,
  days: number,
  type: 'calendar' | 'working',
  overrides: ProcurementSlaSettings['calendar'],
) => (type === 'working' ? addWorkingDays(date, days, overrides) : addCalendarDays(date, days));

export const normalizeSlaSettings = (raw: unknown): ProcurementSlaSettings => {
  const source = raw && typeof raw === 'object' ? (raw as Partial<ProcurementSlaSettings>) : {};
  return {
    ...DEFAULT_PROCUREMENT_SLA,
    ...source,
    calendar: Array.isArray(source.calendar) ? source.calendar : [],
  };
};

export const computeProcurementDeadlines = (
  order: any,
  slaInput?: unknown,
): Array<{
  code: string;
  label: string;
  plannedDate: string | null;
  actualDate: string | null;
  status: 'ok' | 'approaching' | 'overdue' | 'not_applicable' | 'pending';
  deviationDays: number | null;
  note?: string;
}> => {
  const sla = normalizeSlaSettings(slaInput);
  const asDate = (value: unknown): Date | null => {
    if (!value) return null;
    const date = new Date(value as string);
    return Number.isNaN(date.getTime()) ? null : dateOnly(date);
  };
  const today = dateOnly(new Date());
  const diffDays = (a: Date, b: Date) => Math.round((a.getTime() - b.getTime()) / 86400000);
  const statusFor = (planned: Date | null, actual: Date | null): 'ok' | 'approaching' | 'overdue' | 'pending' => {
    if (!planned) return 'pending';
    if (actual) return actual.getTime() <= planned.getTime() ? 'ok' : 'overdue';
    const delta = diffDays(planned, today);
    if (delta > 2) return 'pending';
    return delta >= 0 ? 'approaching' : 'overdue';
  };
  const out: Array<{
    code: string;
    label: string;
    plannedDate: string | null;
    actualDate: string | null;
    status: 'ok' | 'approaching' | 'overdue' | 'not_applicable' | 'pending';
    deviationDays: number | null;
    note?: string;
  }> = [];
  const push = (
    code: string,
    label: string,
    planned: Date | null,
    actual: Date | null,
    note?: string,
  ) => {
    out.push({
      code,
      label,
      plannedDate: planned ? planned.toISOString() : null,
      actualDate: actual ? actual.toISOString() : null,
      status: statusFor(planned, actual),
      deviationDays: planned && actual ? diffDays(actual, planned) : null,
      ...(note ? { note } : {}),
    });
  };

  const plannedContract = asDate(order.plannedContractDate);
  const initiationActual = asDate(order.initiationDate) || asDate(order.createdAt);
  const initiationPlanned = plannedContract
    ? addCalendarDays(plannedContract, -Number(sla.initiationBeforeContractDays || 0))
    : null;
  push('initiation', `Инициирование (не позднее ${sla.initiationBeforeContractDays} дн. до договора)`, initiationPlanned, initiationActual);

  const resultsDate = asDate(order.resultsDate) || asDate(order.protocolDate);
  const contractDate = asDate(order.contractDate);
  if (resultsDate) {
    const minDate = addCalendarDays(resultsDate, sla.contractMinDaysAfterResults);
    const maxDate = addCalendarDays(resultsDate, sla.contractMaxDaysAfterResults);
    const actual = contractDate;
    let status: 'ok' | 'approaching' | 'overdue' | 'pending' = statusFor(maxDate, actual);
    if (actual && actual.getTime() >= minDate.getTime() && actual.getTime() <= maxDate.getTime()) status = 'ok';
    out.push({
      code: 'contract',
      label: `Заключение договора (${sla.contractMinDaysAfterResults}–${sla.contractMaxDaysAfterResults} дн. после итогов)`,
      plannedDate: maxDate.toISOString(),
      actualDate: actual ? actual.toISOString() : null,
      status,
      deviationDays: actual ? diffDays(actual, maxDate) : null,
      note: `Окно: ${toDateKey(minDate)} — ${toDateKey(maxDate)}`,
    });
  } else {
    out.push({
      code: 'contract',
      label: `Заключение договора (${sla.contractMinDaysAfterResults}–${sla.contractMaxDaysAfterResults} дн. после итогов)`,
      plannedDate: null,
      actualDate: contractDate ? contractDate.toISOString() : null,
      status: 'not_applicable',
      deviationDays: null,
      note: 'Не указана дата итогов',
    });
  }

  const protocolDate = asDate(order.protocolDate);
  const eisProtocol = asDate(order.eisProtocolDate);
  const eisContract = asDate(order.eisContractDate);
  const eisPlanned = protocolDate
    ? addDaysByType(protocolDate, Number(sla.eisDays || 0), sla.eisDayType, sla.calendar)
    : null;
  push('eis_protocol', `Протокол в ЕИС (${sla.eisDays} раб. дн.)`, eisPlanned, eisProtocol);
  push('eis_contract', `Договор в ЕИС (${sla.eisDays} раб. дн.)`, eisPlanned, eisContract);

  const acceptanceDate = asDate(order.acceptanceDate);
  const paymentDue =
    asDate(order.paymentDueDate) ||
    (acceptanceDate ? addDaysByType(acceptanceDate, Number(sla.paymentDaysAfterAcceptance || 0), sla.paymentDayType, sla.calendar) : null);
  const paymentDate = asDate(order.paymentDate);
  push('payment', `Оплата после приёмки (${sla.paymentDaysAfterAcceptance} раб. дн.)`, paymentDue, paymentDate);

  return out;
};
