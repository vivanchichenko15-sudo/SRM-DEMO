import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) {}

  async get(key: string) {
    const setting = await this.prisma.appSetting.findUnique({ where: { key } });
    return {
      key,
      value: setting?.value ?? null,
      updatedAt: setting?.updatedAt ?? null,
    };
  }

  async set(key: string, value: Record<string, unknown>) {
    const jsonValue = value as Prisma.InputJsonValue;
    const setting = await this.prisma.appSetting.upsert({
      where: { key },
      create: { key, value: jsonValue },
      update: { value: jsonValue },
    });
    return {
      key: setting.key,
      value: setting.value,
      updatedAt: setting.updatedAt,
    };
  }
}