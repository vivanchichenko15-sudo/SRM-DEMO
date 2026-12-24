import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  addWorkingDays,
  computeProcurementDeadlines,
  DEFAULT_PROCUREMENT_SLA,
  normalizeSlaSettings,
  PROCUREMENT_SLA_KEY,
  ProcurementSlaSettings,
} from './procurement-pipeline';

@Injectable()
export class ProcurementSettingsService {
  constructor(private prisma: PrismaService) {}

  async getSlaSettings(): Promise<ProcurementSlaSettings> {
    const setting = await this.prisma.appSetting.findUnique({ where: { key: PROCUREMENT_SLA_KEY } });
    return normalizeSlaSettings(setting?.value);
  }

  async updateSlaSettings(patch: Partial<ProcurementSlaSettings>): Promise<ProcurementSlaSettings> {
    const current = await this.getSlaSettings();
    const next = normalizeSlaSettings({
      ...current,
      ...patch,
      calendar: patch.calendar !== undefined ? patch.calendar : current.calendar,
    });
    await this.prisma.appSetting.upsert({
      where: { key: PROCUREMENT_SLA_KEY },
      create: { key: PROCUREMENT_SLA_KEY, value: next as any },
      update: { value: next as any },
    });
    return next;
  }

  async calculateOrderSla(order: any) {
    const settings = await this.getSlaSettings();
    return computeProcurementDeadlines(order, settings);
  }

  async addWorkingDaysFrom(date: Date, days: number): Promise<Date> {
    const settings = await this.getSlaSettings();
    return addWorkingDays(date, days, settings.calendar);
  }

  async defaults() {
    return { ...DEFAULT_PROCUREMENT_SLA };
  }
}
