import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export const CURRENCY_RATES_KEY = 'currency-rates';
export const CURRENCY_CODES = ['USD', 'EUR', 'CNY'] as const;
const ALL_CURRENCY_CODES = ['RUB', ...CURRENCY_CODES] as const;
const DEFAULT_CURRENCY_RATES: Record<string, number> = { RUB: 1, USD: 80, EUR: 95, CNY: 12 };
const CBR_RATES_URL = 'https://www.cbr.ru/scripts/XML_daily.asp';
const round4 = (value: number) => Math.round(value * 10000) / 10000;

type StoredCurrencySettings = {
  rates: Record<string, number>;
  cbrRates?: Record<string, number> | null;
  cbrDate?: string | null;
  fetchedAt?: string | null;
  lastAttemptAt?: string | null;
  lastError?: string | null;
  manualOverrides?: string[];
};

@Injectable()
export class CurrencyService {
  private readonly logger = new Logger(CurrencyService.name);
  private refreshInFlight: Promise<void> | null = null;

  constructor(private prisma: PrismaService) {}

  private moscowDateKey(date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(date);
  }

  private normalizeRates(raw: unknown) {
    const stored = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const rates: Record<string, number> = {};
    for (const code of ALL_CURRENCY_CODES) {
      if (code === 'RUB') {
        rates.RUB = 1;
        continue;
      }
      const value = Number(stored[code]);
      rates[code] = Number.isFinite(value) && value > 0 ? value : DEFAULT_CURRENCY_RATES[code];
    }
    return rates;
  }

  private normalizeStored(value: unknown): StoredCurrencySettings {
    const raw = value && typeof value === 'object' ? (value as Record<string, any>) : {};
    const manualOverrides = Array.isArray(raw.manualOverrides)
      ? Array.from(
          new Set(
            raw.manualOverrides
              .map((code: unknown) => String(code).toUpperCase())
              .filter((code: string) => (CURRENCY_CODES as readonly string[]).includes(code)),
          ),
        )
      : [];

    let cbrRates: Record<string, number> | null = null;
    if (raw.cbrRates && typeof raw.cbrRates === 'object') {
      cbrRates = {};
      for (const code of CURRENCY_CODES) {
        const value = Number(raw.cbrRates[code]);
        if (Number.isFinite(value) && value > 0) cbrRates[code] = value;
      }
    }

    return {
      rates: this.normalizeRates(raw.rates),
      cbrRates,
      cbrDate: typeof raw.cbrDate === 'string' ? raw.cbrDate : null,
      fetchedAt: typeof raw.fetchedAt === 'string' ? raw.fetchedAt : null,
      lastAttemptAt: typeof raw.lastAttemptAt === 'string' ? raw.lastAttemptAt : null,
      lastError: typeof raw.lastError === 'string' ? raw.lastError : null,
      manualOverrides,
    };
  }

  private async readStored(): Promise<{ stored: StoredCurrencySettings; updatedAt: Date }> {
    let row = await this.prisma.appSetting.findUnique({ where: { key: CURRENCY_RATES_KEY } });
    if (!row) {
      row = await this.prisma.appSetting.create({
        data: {
          key: CURRENCY_RATES_KEY,
          value: { rates: DEFAULT_CURRENCY_RATES, manualOverrides: [] } as any,
        },
      });
    }
    return { stored: this.normalizeStored(row.value), updatedAt: row.updatedAt };
  }

  private async persistStored(stored: StoredCurrencySettings) {
    return this.prisma.appSetting.upsert({
      where: { key: CURRENCY_RATES_KEY },
      create: { key: CURRENCY_RATES_KEY, value: stored as any },
      update: { value: stored as any },
    });
  }

  private toResponse(stored: StoredCurrencySettings, updatedAt: Date | null, cbrError?: string | null) {
    const manualOverrides = stored.manualOverrides || [];
    return {
      base: 'RUB',
      rates: stored.rates,
      updatedAt,
      source: stored.fetchedAt ? (manualOverrides.length ? 'mixed' : 'cbr') : manualOverrides.length ? 'manual' : 'default',
      cbrDate: stored.cbrDate || null,
      fetchedAt: stored.fetchedAt || null,
      manualOverrides,
      cbrRates: stored.cbrRates || null,
      cbrError: cbrError ?? stored.lastError ?? null,
    };
  }

  private parseCbrXml(xml: string) {
    const dateMatch = xml.match(/<ValCurs[^>]*\bDate="([^"]+)"/i);
    let cbrDate: string | null = null;
    if (dateMatch) {
      const parts = dateMatch[1].match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
      if (parts) cbrDate = `${parts[3]}-${parts[2]}-${parts[1]}`;
    }

    const rates: Record<string, number> = {};
    for (const match of xml.matchAll(/<Valute\b[^>]*>([\s\S]*?)<\/Valute>/gi)) {
      const block = match[1];
      const charCode = block.match(/<CharCode>\s*([^<]+?)\s*<\/CharCode>/i)?.[1]?.trim().toUpperCase();
      if (!charCode || !(CURRENCY_CODES as readonly string[]).includes(charCode)) continue;
      const nominal = Number((block.match(/<Nominal>\s*([^<]+?)\s*<\/Nominal>/i)?.[1] || '1').replace(',', '.'));
      const value = Number((block.match(/<Value>\s*([^<]+?)\s*<\/Value>/i)?.[1] || '').replace(',', '.'));
      if (Number.isFinite(nominal) && nominal > 0 && Number.isFinite(value) && value > 0) {
        rates[charCode] = round4(value / nominal);
      }
    }

    for (const code of CURRENCY_CODES) {
      if (!rates[code]) throw new Error(`В ответе ЦБ РФ не найден курс ${code}`);
    }
    return { rates, cbrDate };
  }

  private async fetchCbrRates(): Promise<{ rates: Record<string, number>; cbrDate: string | null }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(CBR_RATES_URL, {
        headers: { Accept: 'application/xml, text/xml, */*', 'User-Agent': 'RoboticsERP/1.0' },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Сайт ЦБ РФ вернул HTTP ${res.status}`);
      const buffer = Buffer.from(await res.arrayBuffer());
      const xml = new TextDecoder('windows-1251').decode(buffer);
      return this.parseCbrXml(xml);
    } catch (error: any) {
      if (error?.name === 'AbortError') throw new Error('Превышено время ожидания ответа от сайта ЦБ РФ');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  private async refreshFromCbr(mode: 'preserve' | 'force') {
    const { stored } = await this.readStored();
    const fetched = await this.fetchCbrRates();
    const manual = new Set(mode === 'preserve' ? stored.manualOverrides || [] : []);
    const rates: Record<string, number> = { RUB: 1 };
    for (const code of CURRENCY_CODES) {
      rates[code] = manual.has(code) ? stored.rates[code] : fetched.rates[code];
    }
    const now = new Date().toISOString();
    const next: StoredCurrencySettings = {
      rates,
      cbrRates: fetched.rates,
      cbrDate: fetched.cbrDate,
      fetchedAt: now,
      lastAttemptAt: now,
      lastError: null,
      manualOverrides: mode === 'force' ? [] : stored.manualOverrides || [],
    };
    const saved = await this.persistStored(next);
    return { stored: next, updatedAt: saved.updatedAt };
  }

  private async autoRefreshIfNeeded() {
    let { stored, updatedAt } = await this.readStored();
    const today = this.moscowDateKey();
    const lastAttemptDate = stored.lastAttemptAt ? this.moscowDateKey(new Date(stored.lastAttemptAt)) : null;
    if (lastAttemptDate === today) {
      return { stored, updatedAt, cbrError: stored.lastError || null };
    }

    if (!this.refreshInFlight) {
      this.refreshInFlight = (async () => {
        try {
          await this.refreshFromCbr('preserve');
        } catch (error: any) {
          const message = error?.message || 'Не удалось получить курс ЦБ РФ';
          this.logger.warn(`Автообновление курса ЦБ РФ не выполнено: ${message}`);
          const current = await this.readStored();
          const failed: StoredCurrencySettings = {
            ...current.stored,
            lastAttemptAt: new Date().toISOString(),
            lastError: message,
          };
          await this.persistStored(failed);
        } finally {
          this.refreshInFlight = null;
        }
      })();
    }

    await this.refreshInFlight;
    const refreshed = await this.readStored();
    stored = refreshed.stored;
    updatedAt = refreshed.updatedAt;
    return { stored, updatedAt, cbrError: stored.lastError || null };
  }

  async getRates() {
    const { stored, updatedAt, cbrError } = await this.autoRefreshIfNeeded();
    return this.toResponse(stored, updatedAt, cbrError);
  }

  async getRateForCurrency(currency: string) {
    const code = String(currency || 'RUB').trim().toUpperCase();
    if (code === 'RUB') return 1;
    const { stored } = await this.autoRefreshIfNeeded();
    return stored.rates[code] || DEFAULT_CURRENCY_RATES[code] || 1;
  }

  async updateRates(input: Record<string, number>) {
    const { stored } = await this.readStored();
    const rates: Record<string, number> = { ...stored.rates, RUB: 1 };
    const manual = new Set(stored.manualOverrides || []);

    for (const code of CURRENCY_CODES) {
      if (input === null || input === undefined || !Object.prototype.hasOwnProperty.call(input, code)) continue;
      const raw = input[code];
      if (raw === undefined || raw === null || String(raw).trim() === '') continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value <= 0) continue;
      rates[code] = round4(value);
      const cbrValue = stored.cbrRates?.[code];
      if (cbrValue) {
        if (Math.abs(rates[code] - cbrValue) > 0.00005) manual.add(code);
        else manual.delete(code);
      } else if (Math.abs(rates[code] - stored.rates[code]) > 0.00005) {
        manual.add(code);
      }
    }

    const next: StoredCurrencySettings = { ...stored, rates, manualOverrides: Array.from(manual) };
    const saved = await this.persistStored(next);
    return this.toResponse(next, saved.updatedAt, null);
  }

  async refreshRates() {
    try {
      const { stored, updatedAt } = await this.refreshFromCbr('force');
      return this.toResponse(stored, updatedAt, null);
    } catch (error: any) {
      throw new BadRequestException(error?.message || 'Не удалось получить курсы ЦБ РФ');
    }
  }
}
