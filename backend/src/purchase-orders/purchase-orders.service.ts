import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentVersionsService, PURCHASE_ORDER_LOCKED_STATUSES } from '../common/document-versions.service';
import { ProcurementSettingsService } from '../common/procurement-settings.service';
import { CurrencyService } from '../common/currency/currency.service';
import { ensurePrimaryDelivery } from '../common/deliveries';
import { computeExpectedDeliveryDate, isOrderOverdue } from '../coverage/coverage.service';
import { CreatePurchaseOrderDto, TableColumnVisibilityDto, UpdatePurchaseOrderDto } from './dto/purchase-orders.dto';

const orderInclude = {
  wave: {
    include: {
      model: {
        select: {
          id: true,
          name: true,
          code: true,
            generation: { select: { id: true, code: true, name: true } },
          project: { select: { id: true, name: true, code: true, customer: true, team: true } },
        },
      },
    },
  },
  supplier: { select: { id: true, name: true, leadTimeDays: true, country: true, isForeign: true } },
  agent: { select: { id: true, name: true, contactPerson: true, email: true, phone: true } },
  partList: {
    select: {
      id: true,
      number: true,
      status: true,
      typeHint: true,
      selectedQuotationId: true,
      project: { select: { id: true, name: true, code: true, customer: true, team: true } },
      model: {
        select: {
          id: true,
          name: true,
          code: true,
          generation: { select: { id: true, code: true, name: true } },
          project: { select: { id: true, name: true, code: true, customer: true, team: true } },
        },
      },
    },
  },
  decision: { include: { selectedQuotation: { include: { supplier: { select: { id: true, name: true } } } } } },
  agentBatchOrders: {
    include: {
      agentBatch: {
        select: {
          id: true,
          number: true,
          status: true,
          trackingNumber: true,
          arrivalDate: true,
          etaDate: true,
          agent: { select: { id: true, name: true } },
        },
      },
    },
  },
  quotation: {
    include: { supplier: { select: { id: true, name: true } } },
  },
  items: {
    include: {
      item: { select: { id: true, decimalNumber: true, name: true } },
      partListLine: { select: { id: true, decimalNumber: true, name: true, quantity: true } },
    },
    orderBy: { id: 'asc' as const },
  },
  batches: {
    include: {
      items: {
        include: {
          item: { select: { id: true, decimalNumber: true, name: true } },
          purchaseOrderItem: { select: { id: true, decimalNumber: true, name: true } },
        },
        orderBy: { id: 'asc' as const },
      },
    },
    orderBy: { batchNumber: 'asc' as const },
  },
  statusHistory: { orderBy: { createdAt: 'desc' as const } },
  files: { orderBy: { createdAt: 'desc' as const } },
};

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private prisma: PrismaService,
    private versions: DocumentVersionsService,
    private procurementSettings: ProcurementSettingsService,
    private currencyService: CurrencyService,
  ) {}

  private isLocked(status: string) {
    return PURCHASE_ORDER_LOCKED_STATUSES.includes(status);
  }

  private normalizeContractStatus(status?: string | null) {
    if (status === 'preparing') return 'in_progress';
    if (status === 'registered_eis') return 'signed';
    return status || 'not_started';
  }

  private async findLinkedContract(partListId?: string | null, quotationId?: string | null) {
    if (partListId) {
      const byPartList = await this.prisma.contract.findUnique({ where: { partListId } });
      if (byPartList) return byPartList;
    }
    if (quotationId) {
      return this.prisma.contract.findFirst({
        where: { quotationId },
        orderBy: { createdAt: 'desc' },
      });
    }
    return null;
  }

  private contractOrdersWhere(contract: { partListId?: string | null; quotationId?: string | null }) {
    const OR: Array<{ partListId?: string; quotationId?: string }> = [];
    if (contract.partListId) OR.push({ partListId: contract.partListId });
    if (contract.quotationId) OR.push({ quotationId: contract.quotationId });
    return OR.length ? { OR } : null;
  }

  private async decorateOrder(order: any) {
    const expected = computeExpectedDeliveryDate(order);
    const sla = await this.procurementSettings.calculateOrderSla(order);
    const contract =
      order.partListId || order.quotationId
        ? await this.findLinkedContract(order.partListId, order.quotationId)
        : null;
    const contractStatus = contract?.status || this.normalizeContractStatus(order.contractStatus);
    const currencyRate =
      order.currencyRate !== null && order.currencyRate !== undefined
        ? Number(order.currencyRate)
        : order.quotation?.currencyRate !== null && order.quotation?.currencyRate !== undefined
          ? Number(order.quotation.currencyRate)
          : null;
    return {
      ...order,
      currencyRate,
      contractStatus,
      contract: contract
        ? {
            id: contract.id,
            number: contract.number,
            receivedAt: contract.receivedAt,
            status: contract.status,
          }
        : null,
      expectedDeliveryDate: expected ? expected.toISOString() : null,
      isOverdue: isOrderOverdue(order),
      locked: this.isLocked(order.procurementStatus),
      sla,
      hasOverdueSla: sla.some((row: any) => row.status === 'overdue'),
    };
  }

  private async snapshotOrder(id: string, reason: string, userId?: string | null) {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: { orderBy: { id: 'asc' } } },
    });
    if (!order) return null;
    const { updatedAt, ...stable } = order;
    return this.versions.ensureVersion('purchase_order', id, stable, reason, userId);
  }

  async listVersions(id: string) {
    const order = await this.prisma.purchaseOrder.findUnique({ where: { id }, select: { id: true } });
    if (!order) throw new NotFoundException('Заказ не найден');
    return this.versions.listVersions('purchase_order', id);
  }

  async findAll(waveId?: string, projectId?: string) {
    const where: Record<string, unknown> = {};
    if (waveId) where.waveId = waveId;
    if (projectId) {
      where.OR = [{ partList: { projectId } }, { wave: { model: { projectId } } }];
    }
    const orders = await this.prisma.purchaseOrder.findMany({
      where,
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(orders.map((order) => this.decorateOrder(order)));
  }

  async findOne(id: string) {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: orderInclude,
    });

    if (!order) {
      throw new NotFoundException('Заказ не найден');
    }

    return this.decorateOrder(order);
  }

  private mapItems(items: CreatePurchaseOrderDto['items']) {
    return (items || []).map((item) => ({
      itemId: item.itemId || null,
      partListLineId: item.partListLineId || null,
      decimalNumber: item.decimalNumber || null,
      name: item.name || null,
      revision: item.revision || null,
      unitPrice: item.unitPrice ?? null,
      quantityOrdered: item.quantityOrdered,
    }));
  }

  async create(data: CreatePurchaseOrderDto, userId?: string) {
    const { items, ...rest } = data;
    const mappedItems = this.mapItems(items);
    const totalItems =
      rest.totalItems ?? (mappedItems.length ? mappedItems.reduce((sum, i) => sum + i.quantityOrdered, 0) : 0);

    const quotation = rest.quotationId
      ? await this.prisma.quotation.findUnique({
          where: { id: rest.quotationId },
          select: { supplierId: true, currency: true },
        })
      : null;
    let supplierId = rest.supplierId || quotation?.supplierId || null;
    const orderCurrency = (rest.currency || quotation?.currency || 'RUB').trim().toUpperCase();
    const orderCurrencyRate = await this.currencyService.getRateForCurrency(orderCurrency);
    if (rest.partListId) {
      const partList = await this.prisma.partList.findUnique({ where: { id: rest.partListId } });
      if (!partList) throw new BadRequestException('Part List не найден');
    }

    const allItemsPriced =
      mappedItems.length > 0 &&
      mappedItems.every((item) => item.unitPrice !== null && item.unitPrice !== undefined);
    const totalAmount =
      rest.totalAmount ??
      (allItemsPriced
        ? mappedItems.reduce((sum, item) => sum + Number(item.unitPrice) * item.quantityOrdered, 0)
        : undefined);

    const linkedContract = await this.findLinkedContract(rest.partListId, rest.quotationId);
    const createData: Record<string, unknown> = {
      ...rest,
      supplierId,
      currency: orderCurrency,
      currencyRate: orderCurrencyRate,
      totalItems,
      totalAmount,
      ...(mappedItems.length ? { items: { create: mappedItems } } : {}),
    };
    if (linkedContract) {
      createData.contractStatus = linkedContract.status;
    } else if ((rest as any).contractStatus !== undefined) {
      createData.contractStatus = this.normalizeContractStatus((rest as any).contractStatus);
    }

    const created = await this.prisma.purchaseOrder.create({
      data: createData as any,
      include: { items: true },
    });

    await this.prisma.purchaseOrderStatusHistory.create({
      data: {
        purchaseOrderId: created.id,
        track: 'main',
        status: created.procurementStatus,
        source: 'system',
        comment: 'Заказ создан',
        changedById: userId || null,
      },
    });

    await ensurePrimaryDelivery(this.prisma, created.id);
    await this.snapshotOrder(created.id, 'Заказ создан', userId);
    return this.findOne(created.id);
  }

  async update(id: string, data: UpdatePurchaseOrderDto, userId?: string) {
    const existing = await this.findOne(id);
    const {
      statusComment,
      eventDate,
      documentId,
      ...payload
    } = data as any;

    if (payload.contractStatus !== undefined) {
      payload.contractStatus = this.normalizeContractStatus(payload.contractStatus);
      const linkedContract = await this.findLinkedContract(existing.partListId, existing.quotationId);
      if (linkedContract && linkedContract.status !== payload.contractStatus) {
        const linkedWhere = this.contractOrdersWhere(linkedContract);
        await this.prisma.$transaction(async (tx) => {
          await tx.contract.update({
            where: { id: linkedContract.id },
            data: { status: payload.contractStatus },
          });
          if (linkedWhere) {
            await tx.purchaseOrder.updateMany({
              where: linkedWhere,
              data: { contractStatus: payload.contractStatus },
            });
          }
        });
      }
    }

    const masterKeys = [
      'orderNumber',
      'orderDate',
      'waveId',
      'quotationId',
      'supplierId',
      'partListId',
      'totalAmount',
      'currency',
      'agentId',
      'deliveryTerm',
      'customer',
      'team',
      'notes',
    ];
    if (existing.locked) {
      const blocked = masterKeys.filter(
        (key) => payload[key] !== undefined && payload[key] !== (existing as any)[key],
      );
      if (blocked.length) {
        throw new BadRequestException(
          'Заказ заблокирован после запуска в закупку: реквизиты и состав изменять нельзя, доступны статусы, даты, ID закупки и номер закупочной процедуры',
        );
      }
    }

    let supplierId = payload.supplierId;
    if (!supplierId && payload.quotationId) {
      const quotation = await this.prisma.quotation.findUnique({
        where: { id: payload.quotationId },
        select: { supplierId: true },
      });
      supplierId = quotation?.supplierId;
    }

    const dateFields = [
      'initiationDate',
      'plannedContractDate',
      'resultsDate',
      'protocolDate',
      'eisProtocolDate',
      'eisContractDate',
      'contractDate',
      'productionStartDate',
      'productionEndDate',
      'paymentDueDate',
      'paymentDate',
      'acceptanceDate',
      'planDeliveryDate',
      'factDeliveryDate',
      'closedAt',
    ];
    const updateData: Record<string, unknown> = {};
    const allowedKeys = existing.locked
      ? [
          'externalCsStatus',
          'contractStatus',
          'productionStatus',
          'logisticsStatus',
          'acceptanceStatus',
          'paymentStatus',
          'procurementStatus',
          'procurementId',
          'procedureNumber',
          'trackingNumber',
          'pauseReason',
          'isClosed',
          ...dateFields,
        ]
      : [...masterKeys, 'procurementId', 'procedureNumber', 'externalCsStatus', 'contractStatus', 'productionStatus', 'logisticsStatus', 'acceptanceStatus', 'paymentStatus', 'procurementStatus', 'trackingNumber', 'pauseReason', 'isClosed', 'quotationTotalDismissed', 'planDeliveryDate', 'factDeliveryDate', ...dateFields];
    for (const key of allowedKeys) {
      if (payload[key] === undefined) continue;
      if (dateFields.includes(key)) {
        updateData[key] = payload[key] ? new Date(payload[key]) : null;
      } else {
        updateData[key] = payload[key];
      }
    }
    if (supplierId) updateData.supplierId = supplierId;
    if (payload.currency !== undefined) {
      const nextCurrency = String(payload.currency || 'RUB').trim().toUpperCase();
      updateData.currency = nextCurrency;
      updateData.currencyRate = await this.currencyService.getRateForCurrency(nextCurrency);
    }
    if (payload.totalAmount !== undefined && payload.quotationTotalDismissed === undefined) {
      updateData.quotationTotalDismissed = false;
    }

    if (updateData.acceptanceDate && payload.paymentDueDate === undefined && !existing.paymentDueDate) {
      const sla = await this.procurementSettings.getSlaSettings();
      const days = Number(sla.paymentDaysAfterAcceptance || 7);
      const base = updateData.acceptanceDate instanceof Date ? updateData.acceptanceDate : new Date(updateData.acceptanceDate as any);
      updateData.paymentDueDate = await this.procurementSettings.addWorkingDaysFrom(base, days);
    }
    if (payload.externalCsStatus === '07_closed' && payload.isClosed === undefined) {
      updateData.isClosed = true;
      if (!updateData.closedAt) updateData.closedAt = new Date();
    }

    await this.prisma.purchaseOrder.update({ where: { id }, data: updateData });

    const trackFields: Array<{ key: string; track: string; label: string }> = [
      { key: 'procurementStatus', track: 'main', label: 'Основной статус' },
      { key: 'externalCsStatus', track: 'external_cs', label: 'Внешний статус ЦС' },
      { key: 'contractStatus', track: 'contract', label: 'Договор' },
      { key: 'productionStatus', track: 'production', label: 'Производство' },
      { key: 'logisticsStatus', track: 'logistics', label: 'Логистика' },
      { key: 'acceptanceStatus', track: 'acceptance', label: 'Приёмка' },
      { key: 'paymentStatus', track: 'payment', label: 'Оплата' },
    ];
    for (const { key, track } of trackFields) {
      if (payload[key] === undefined || payload[key] === (existing as any)[key]) continue;
      await this.prisma.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: id,
          track,
          stageCode: String(payload[key]),
          status: String(payload[key]),
          eventDate: eventDate ? new Date(eventDate) : new Date(),
          source: track === 'external_cs' ? 'external_manual' : 'system',
          documentId: documentId || null,
          comment: statusComment || null,
          changedById: userId || null,
        },
      });
    }
    if (statusComment && !trackFields.some(({ key }) => payload[key] !== undefined && payload[key] !== (existing as any)[key])) {
      await this.prisma.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: id,
          track: 'main',
          status: payload.procurementStatus || existing.procurementStatus,
          source: 'system',
          eventDate: eventDate ? new Date(eventDate) : new Date(),
          documentId: documentId || null,
          comment: statusComment || null,
          changedById: userId || null,
        },
      });
    }
    if (Object.keys(updateData).length) {
      await this.snapshotOrder(id, 'Изменены статусы/даты заказа', userId);
    }
    return this.findOne(id);
  }

  async remove(id: string, isAdmin = false) {
    const existing = await this.findOne(id);
    if (existing.locked && !isAdmin) {
      throw new BadRequestException('Заказ заблокирован после запуска в закупку: удаление невозможно');
    }
    return this.prisma.purchaseOrder.delete({ where: { id } });
  }

  private tableColumnsSettingKey(role: string, userId: string) {
    return `purchase-orders.table.columns.${role}.${userId}`;
  }

  async getTableColumns(role: string, userId: string) {
    const key = this.tableColumnsSettingKey(role, userId);
    const setting = await this.prisma.appSetting.findUnique({ where: { key } });
    const raw = setting?.value as { columns?: TableColumnVisibilityDto[] } | null;
    return { role, columns: Array.isArray(raw?.columns) ? raw.columns : null };
  }

  async setTableColumns(role: string, userId: string, columns: TableColumnVisibilityDto[]) {
    const key = this.tableColumnsSettingKey(role, userId);
    const value = { columns } as unknown as Prisma.InputJsonValue;
    await this.prisma.appSetting.upsert({
      where: { key },
      create: { key, value },
      update: { value },
    });
    return { role, columns };
  }
}
