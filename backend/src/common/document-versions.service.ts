import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export const PART_LIST_LOCKED_STATUSES = ['sent', 'quotes', 'ordered', 'paused', 'completed', 'cancelled'];
export const PURCHASE_ORDER_LOCKED_STATUSES = ['launched', 'in_production', 'in_delivery', 'arrived', 'in_stock'];
export const QUOTATION_LOCKED_STATUSES = ['accepted', 'rejected'];

const normalizeJson = (value: unknown) => JSON.stringify(value ?? null);

@Injectable()
export class DocumentVersionsService {
  constructor(private prisma: PrismaService) {}

  async ensureVersion(
    entityType: 'part_list' | 'quotation' | 'purchase_order',
    entityId: string,
    snapshot: unknown,
    reason?: string,
    userId?: string | null,
  ) {
    const normalized = JSON.parse(JSON.stringify(snapshot ?? null));
    const last = await this.prisma.documentVersion.findFirst({
      where: { entityType, entityId },
      orderBy: { version: 'desc' },
    });
    if (last && normalizeJson(last.snapshot) === normalizeJson(normalized)) return last;
    return this.prisma.documentVersion.create({
      data: {
        entityType,
        entityId,
        version: (last?.version || 0) + 1,
        snapshot: normalized,
        reason: reason || null,
        createdById: userId || null,
      },
    });
  }

  async listVersions(entityType: 'part_list' | 'quotation' | 'purchase_order', entityId: string) {
    const versions = await this.prisma.documentVersion.findMany({
      where: { entityType, entityId },
      orderBy: { version: 'desc' },
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
    });
    return versions.map((version) => ({
      ...version,
      createdByName:
        [version.createdBy?.firstName, version.createdBy?.lastName].filter(Boolean).join(' ') ||
        version.createdBy?.email ||
        null,
    }));
  }
}
