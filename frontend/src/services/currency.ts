import type { Quotation } from '../types'

export const FALLBACK_CURRENCY_RATES: Record<string, number> = { RUB: 1, USD: 80, EUR: 95, CNY: 12 }

export function quotationCurrencyRate(
  quotation: Pick<Quotation, 'currency' | 'currencyRate'>,
  fallbackRates?: Record<string, number> | null,
) {
  const currency = (quotation.currency || 'RUB').trim().toUpperCase()
  if (currency === 'RUB') return 1
  const fixed = Number(quotation.currencyRate)
  if (Number.isFinite(fixed) && fixed > 0) return fixed
  return fallbackRates?.[currency] || FALLBACK_CURRENCY_RATES[currency] || 1
}

export function hasFixedQuotationRate(quotation: Pick<Quotation, 'currency' | 'currencyRate'>) {
  const currency = (quotation.currency || 'RUB').trim().toUpperCase()
  if (currency === 'RUB') return true
  const fixed = Number(quotation.currencyRate)
  return Number.isFinite(fixed) && fixed > 0
}
