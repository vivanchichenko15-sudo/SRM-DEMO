import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CurrencyService } from '../common/currency/currency.service';
import { DocumentVersionsService, QUOTATION_LOCKED_STATUSES } from '../common/document-versions.service';
import { CreateQuotationDto, QuotationItemDto, UpdateQuotationDto } from './dto/quotations.dto';

@Injectable()
export class QuotationsService {
  constructor(
    private prisma: PrismaService,
    private currencyService: CurrencyService,
    private versions: DocumentVersionsService,
  ) {}

  private isLocked(status: string, purchaseOrders?: { procurementStatus: string }[]) {
    if (QUOTATION_LOCKED_STATUSES.includes(status)) return true;
    return !!purchaseOrders?.some((order) => order.procurementStatus !== 'cancelled');
  }

  private async snapshotQuotation(id: string, reason: string, userId?: string | null) {
    const quotation = await this.prisma.quotation.findUnique({
      where: { id },
      include: { items: { orderBy: { id: 'asc' } } },
    });
    if (!quotation) return null;
    const { updatedAt, ...stable } = quotation;
    return this.versions.ensureVersion('quotation', id, stable, reason, userId);
  }

  private async syncRecipientFromQuotation(quotationId: string) {
    const quotation = await this.prisma.quotation.findUnique({
      where: { id: quotationId },
      select: { id: true, supplierId: true, partListId: true, quoteRequestId: true },
    });
    if (!quotation?.supplierId) return;

    let requestId = quotation.quoteRequestId;
    let recipient = requestId
      ? await this.prisma.quoteRequestRecipient.findFirst({
          where: { requestId, supplierId: quotation.supplierId },
        })
      : null;

    if (!recipient && !quotation.quoteRequestId && quotation.partListId) {
      const requests = await this.prisma.quoteRequest.findMany({
        where: {
          partListId: quotation.partListId,
          status: { not: 'cancelled' },
          recipients: { some: { supplierId: quotation.supplierId } },
        },
        orderBy: { createdAt: 'desc' },
        include: { recipients: { where: { supplierId: quotation.supplierId } } },
      });
      for (const request of requests) {
        const found = request.recipients[0];
        if (found) {
          requestId = request.id;
          recipient = found;
          await this.prisma.quotation.update({
            where: { id: quotation.id },
            data: { quoteRequestId: request.id },
          });
          break;
        }
      }
    }

    if (!requestId || !recipient) return;

    if (recipient.status !== 'received' || recipient.quotationId !== quotation.id) {
      await this.prisma.quoteRequestRecipient.update({
        where: { id: recipient.id },
        data: {
          status: 'received',
          respondedAt: recipient.respondedAt || new Date(),
          quotationId: quotation.id,
        },
      });
      const recipients = await this.prisma.quoteRequestRecipient.findMany({ where: { requestId } });
      if (recipients.every((r) => r.status !== 'sent')) {
        await this.prisma.quoteRequest.update({
          where: { id: requestId },
          data: { status: 'completed' },
        });
      }
    }

    if (quotation.partListId) {
      const partList = await this.prisma.partList.findUnique({ where: { id: quotation.partListId } });
      if (partList && ['draft', 'sent'].includes(partList.status)) {
        await this.prisma.partList.update({
          where: { id: quotation.partListId },
          data: { status: 'quotes' },
        });
      }
    }
  }

  async listVersions(id: string) {
    const quotation = await this.prisma.quotation.findUnique({ where: { id }, select: { id: true } });
    if (!quotation) throw new NotFoundException('Коммерческое предложение не найдено');
    return this.versions.listVersions('quotation', id);
  }

  async findAll(supplierId?: string) {
    const where = supplierId ? { supplierId } : {};
    return this.prisma.quotation.findMany({
      where,
      include: {
        supplier: true,
        items: true,
        files: { orderBy: { createdAt: 'desc' } },
        wave: {
          select: {
            id: true,
            waveNumber: true,
            model: {
              select: {
                id: true,
                name: true,
                code: true,
            generation: { select: { id: true, code: true, name: true } },
                project: { select: { id: true, name: true, code: true } },
              },
            },
          },
        },
        partList: {
          select: {
            id: true,
            number: true,
            status: true,
            project: { select: { id: true, name: true, code: true } },
            model: { select: { id: true, name: true, code: true, generation: { select: { id: true, code: true, name: true } } } },
            decision: {
              select: { decisionType: true, procurementMethod: true, selectedQuotationId: true },
            },
          },
        },
        quoteRequest: { select: { id: true, number: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const quotation = await this.prisma.quotation.findUnique({
      where: { id },
      include: {
        supplier: true,
        items: { include: { partListLine: { select: { id: true, decimalNumber: true, name: true } } } },
        files: { orderBy: { createdAt: 'desc' } },
        wave: {
          select: {
            id: true,
            waveNumber: true,
            model: {
              select: {
                id: true,
                name: true,
                code: true,
            generation: { select: { id: true, code: true, name: true } },
                project: { select: { id: true, name: true, code: true } },
              },
            },
          },
        },
        partList: {
          select: {
            id: true,
            number: true,
            status: true,
            project: { select: { id: true, name: true, code: true } },
            model: { select: { id: true, name: true, code: true, generation: { select: { id: true, code: true, name: true } } } },
            decision: {
              select: { decisionType: true, procurementMethod: true, selectedQuotationId: true },
            },
          },
        },
        quoteRequest: { select: { id: true, number: true } },
        purchaseOrders: { select: { id: true, orderNumber: true, procurementStatus: true } },
      },
    });

    if (!quotation) {
      throw new NotFoundException('Коммерческое предложение не найдено');
    }

    return { ...quotation, locked: this.isLocked(quotation.status, quotation.purchaseOrders) };
  }

  private mapItems(items?: QuotationItemDto[]) {
    return (items || []).map((item) => ({
      itemId: item.itemId || null,
      partListLineId: item.partListLineId || null,
      decimalNumber: item.decimalNumber || null,
      revision: item.revision || null,
      name: item.name,
      process: item.process || null,
      material: item.material || null,
      finish: item.finish || null,
      unitCost: item.unitCost ?? null,
      quantity: item.quantity ?? null,
      extendedTotal:
        item.extendedTotal ??
        (item.unitCost !== undefined && item.quantity !== undefined
          ? Number((item.unitCost * item.quantity).toFixed(2))
          : null),
      remarks: item.remarks || null,
    }));
  }

  private calcTotal(items: { unitCost?: unknown; quantity?: number | null; extendedTotal?: unknown }[]) {
    return items.reduce((sum, item) => {
      if (item.extendedTotal !== null && item.extendedTotal !== undefined) {
        return sum + Number(item.extendedTotal);
      }
      if (item.unitCost !== null && item.unitCost !== undefined && item.quantity) {
        return sum + Number(item.unitCost) * item.quantity;
      }
      return sum;
    }, 0);
  }

  async create(data: CreateQuotationDto) {
    const { items, ...rest } = data;
    const mappedItems = this.mapItems(items);

    let partListId = rest.partListId || null;
    let quoteRequestId = rest.quoteRequestId || null;
    if (quoteRequestId) {
      const request = await this.prisma.quoteRequest.findUnique({ where: { id: quoteRequestId } });
      if (request) {
        partListId = partListId || request.partListId;
      }
    } else if (partListId) {
      const request = await this.prisma.quoteRequest.findFirst({
        where: {
          partListId,
          status: { not: 'cancelled' },
          recipients: { some: { supplierId: rest.supplierId } },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (request) quoteRequestId = request.id;
    }

    const totalAmount = rest.totalAmount ?? (mappedItems.length ? this.calcTotal(mappedItems) : undefined);
    const currency = (rest.currency || 'USD').trim().toUpperCase();
    const currencyRate = await this.currencyService.getRateForCurrency(currency);

    const quotation = await this.prisma.quotation.create({
      data: {
        ...rest,
        currency,
        currencyRate,
        partListId,
        quoteRequestId,
        totalAmount,
        ...(mappedItems.length ? { items: { create: mappedItems } } : {}),
      },
      include: { supplier: true, items: true, files: true },
    });

    if (quoteRequestId) {
      const recipient = await this.prisma.quoteRequestRecipient.findFirst({
        where: { requestId: quoteRequestId, supplierId: rest.supplierId },
      });
      if (recipient) {
        await this.prisma.quoteRequestRecipient.update({
          where: { id: recipient.id },
          data: {
            status: 'received',
            respondedAt: recipient.respondedAt || new Date(),
            quotationId: quotation.id,
          },
        });
        const recipients = await this.prisma.quoteRequestRecipient.findMany({
          where: { requestId: quoteRequestId },
        });
        if (recipients.every((r) => r.status !== 'sent')) {
          await this.prisma.quoteRequest.update({
            where: { id: quoteRequestId },
            data: { status: 'completed' },
          });
        }
      }
    }

    if (partListId) {
      const partList = await this.prisma.partList.findUnique({ where: { id: partListId } });
      if (partList && ['draft', 'sent'].includes(partList.status)) {
        await this.prisma.partList.update({
          where: { id: partListId },
          data: { status: 'quotes' },
        });
      }
    }

    await this.snapshotQuotation(quotation.id, 'КП создано');
    return this.findOne(quotation.id);
  }

  async update(id: string, data: UpdateQuotationDto, userId?: string) {
    const existing = await this.findOne(id);
    if (existing.locked) {
      throw new BadRequestException(
        'КП заблокировано: изменения недоступны после принятия/отклонения или создания заказа',
      );
    }
    const { items, ...rest } = data;
    const updateBase: Record<string, unknown> = { ...rest };

    if (rest.currency !== undefined || existing.currencyRate == null) {
      const currency = (rest.currency ?? existing.currency ?? 'RUB').trim().toUpperCase();
      updateBase.currency = currency;
      if (currency !== existing.currency || existing.currencyRate == null) {
        updateBase.currencyRate = await this.currencyService.getRateForCurrency(currency);
      }
    }

    if (items !== undefined) {
      const mappedItems = this.mapItems(items);
      const updateData: Record<string, unknown> = { ...updateBase };
      if (rest.totalAmount === undefined && mappedItems.length) {
        updateData.totalAmount = this.calcTotal(mappedItems);
      }
      await this.prisma.$transaction(async (tx) => {
        await tx.quotationItem.deleteMany({ where: { quotationId: id } });
        if (mappedItems.length) {
          await tx.quotationItem.createMany({
            data: mappedItems.map((item) => ({ ...item, quotationId: id })),
          });
        }
        await tx.quotation.update({ where: { id }, data: updateData as any });
      });
    } else {
      await this.prisma.quotation.update({ where: { id }, data: updateBase as any });
    }

    if (data.status === 'accepted') {
      await this.syncAcceptedQuotationWinner(id, userId);
    }

    await this.syncRecipientFromQuotation(id);

    await this.snapshotQuotation(
      id,
      rest.status && rest.status !== existing.status
        ? `Статус КП изменён: ${existing.status} → ${rest.status}`
        : 'Изменено КП',
      userId,
    );
    return this.findOne(id);
  }

  private async syncAcceptedQuotationWinner(quotationId: string, userId?: string) {
    const quotation = await this.prisma.quotation.findUnique({ where: { id: quotationId } });
    if (!quotation?.partListId) return;
    const partListId = quotation.partListId;
    await this.prisma.$transaction(async (tx) => {
      const existingDecision = await tx.procurementDecision.findUnique({ where: { partListId } });
      const decisionType = quotation.decisionType || existingDecision?.decisionType || 'personal';
      const procurementMethod =
        quotation.procurementMethod ?? existingDecision?.procurementMethod ?? null;
      await tx.quotation.updateMany({
        where: { partListId, id: { not: quotation.id }, status: 'accepted' },
        data: { status: 'negotiating' },
      });
      await tx.quotation.update({
        where: { id: quotation.id },
        data: { decisionType, procurementMethod },
      });
      await tx.partList.update({
        where: { id: partListId },
        data: {
          selectedQuotationId: quotation.id,
          approvedAt: new Date(),
          approvedById: userId || null,
        },
      });
      await tx.partListLine.updateMany({
        where: { partListId },
        data: { selectedQuotationId: quotation.id },
      });
      if (existingDecision) {
        await tx.procurementDecision.update({
          where: { partListId },
          data: { selectedQuotationId: quotation.id, decisionType, procurementMethod },
        });
      } else {
        await tx.procurementDecision.create({
          data: {
            partListId,
            selectedQuotationId: quotation.id,
            decisionType,
            procurementMethod,
            decisionDate: new Date(),
            approvedAmount: quotation.totalAmount ?? null,
            currency: (quotation.currency || 'RUB').trim().toUpperCase(),
            basis: 'Согласование КП',
            createdById: userId || null,
          },
        });
      }
      const existingContract = await tx.contract.findUnique({ where: { partListId } });
      const contractStatus = existingContract?.status || 'in_progress';
      if (existingContract) {
        await tx.contract.update({
          where: { partListId },
          data: { quotationId: quotation.id, supplierId: quotation.supplierId },
        });
      } else {
        await tx.contract.create({
          data: {
            partListId,
            quotationId: quotation.id,
            supplierId: quotation.supplierId,
            status: contractStatus,
            createdById: userId || null,
          },
        });
      }
      await tx.purchaseOrder.updateMany({
        where: { partListId },
        data: { contractStatus },
      });
    });
  }

  async remove(id: string, isAdmin = false) {
    const existing = await this.findOne(id);
    if (existing.locked && !isAdmin) {
      throw new BadRequestException('КП заблокировано: удаление невозможно');
    }
    if (isAdmin) {
      return this.prisma.$transaction(async (tx) => {
        await tx.procurementDecision.deleteMany({ where: { selectedQuotationId: id } });
        return tx.quotation.delete({ where: { id } });
      });
    }
    return this.prisma.quotation.delete({ where: { id } });
  }
}
