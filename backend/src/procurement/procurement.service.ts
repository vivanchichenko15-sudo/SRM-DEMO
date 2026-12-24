import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service';
import { CurrencyService } from '../common/currency/currency.service';
import { CoverageService } from '../coverage/coverage.service';
import {
  DocumentVersionsService,
  PART_LIST_LOCKED_STATUSES,
} from '../common/document-versions.service';
import {
  ProcurementSlaSettings,
  addCalendarDays,
  addDaysByType,
  computeProcurementDeadlines,
} from '../common/procurement-pipeline';
import { ProcurementSettingsService } from '../common/procurement-settings.service';
import { ensurePrimaryDelivery } from '../common/deliveries';
import { ensureSpecItemsForModel, specItemKey } from '../common/spec-items';
import {
  decoratePartListLine,
  loadSourceItemMasses,
  summarizePartListWeight,
} from '../common/weights';
import {
  CreatePartListDto,
  CreateQuoteRequestDto,
  SelectQuotationDto,
  UpdatePartListDto,
  UpdatePartListLineDto,
  UpdateQuoteRequestDto,
  UpdateRecipientDto,
  AddPartListLinesDto,
  SaveProcurementDecisionDto,
} from './dto/procurement.dto';

const round4 = (value: number) => Math.round(value * 10000) / 10000;

const QUOTE_IMPORT_FIELDS = [
  { key: 'decimalNumber', label: 'ID элемента / обозначение' },
  { key: 'name', label: 'Наименование' },
  { key: 'revision', label: 'Ревизия' },
  { key: 'quantity', label: 'Количество' },
  { key: 'unitCost', label: 'Цена за единицу' },
  { key: 'extendedTotal', label: 'Сумма' },
  { key: 'remarks', label: 'Примечание' },
];

@Injectable()
export class ProcurementService {
  constructor(
    private prisma: PrismaService,
    private currencyService: CurrencyService,
    private coverageService: CoverageService,
    private versions: DocumentVersionsService,
    private procurementSettings: ProcurementSettingsService,
  ) {}

  private async resolvePartListType(lines: Array<{ itemType?: string | null }>, hint?: string | null) {
    const mapType = (value: string): string => {
      const lower = value.trim().toLowerCase();
      if (lower.includes('стандарт')) return 'standard';
      if (lower.includes('покупн')) return 'purchased';
      if (lower.includes('сбор')) return 'assembly';
      if (lower.includes('детал')) return 'details';
      return 'other';
    };
    const types = new Set(lines.map((line) => mapType(String(line.itemType || ''))).filter(Boolean));
    const derived = types.size === 0 ? 'other' : types.size === 1 ? Array.from(types)[0] : 'mixed';
    if (derived !== 'other') return derived;
    if (hint) return hint;
    return 'other';
  }

  private isPartListLocked(status: string) {
    return PART_LIST_LOCKED_STATUSES.includes(status);
  }

  private async snapshotPartList(partListId: string, reason: string, userId?: string | null) {
    const partList = await this.prisma.partList.findUnique({
      where: { id: partListId },
      include: {
        lines: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    if (!partList) return null;
    const { updatedAt, ...stable } = partList;
    return this.versions.ensureVersion('part_list', partListId, stable, reason, userId);
  }

  async listVersions(partListId: string) {
    const partList = await this.prisma.partList.findUnique({
      where: { id: partListId },
      select: { id: true },
    });
    if (!partList) throw new NotFoundException('Part List не найден');
    return this.versions.listVersions('part_list', partListId);
  }

  private normalizeLineQuantities(quantity: number, safetyFactor?: number, totalQuantity?: number) {
    const qty = Math.max(1, Math.round(quantity));
    let factor = safetyFactor !== undefined && safetyFactor !== null ? Number(safetyFactor) : undefined;
    if (factor === undefined && totalQuantity !== undefined && totalQuantity !== null) {
      factor = round4(totalQuantity / qty);
    }
    if (factor === undefined || !Number.isFinite(factor) || factor <= 0) factor = 1;
    const total =
      totalQuantity !== undefined && totalQuantity !== null
        ? Math.max(1, Math.round(totalQuantity))
        : Math.max(1, Math.ceil(qty * factor - 1e-9));
    return { quantity: qty, safetyFactor: round4(factor), totalQuantity: total };
  }

  private uploadDir() {
    const dir = path.join(process.cwd(), 'uploads', 'procurement');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  private async nextPartListNumber() {
    const year = new Date().getFullYear();
    let n = (await this.prisma.partList.count()) + 1;
    for (;;) {
      const number = `PL-${year}-${String(n).padStart(3, '0')}`;
      const exists = await this.prisma.partList.findFirst({ where: { number } });
      if (!exists) return number;
      n++;
    }
  }

  private async nextQuoteRequestNumber() {
    const year = new Date().getFullYear();
    let n = (await this.prisma.quoteRequest.count()) + 1;
    for (;;) {
      const number = `RFQ-${year}-${String(n).padStart(3, '0')}`;
      const exists = await this.prisma.quoteRequest.findFirst({ where: { number } });
      if (!exists) return number;
      n++;
    }
  }

  private async nextOrderNumber() {
    const year = new Date().getFullYear();
    let n = (await this.prisma.purchaseOrder.count()) + 1;
    for (;;) {
      const orderNumber = `PO-${year}-${String(n).padStart(3, '0')}`;
      const exists = await this.prisma.purchaseOrder.findUnique({ where: { orderNumber } });
      if (!exists) return orderNumber;
      n++;
    }
  }

  async findAll(projectId?: string, status?: string) {
    const where: Record<string, unknown> = {};
    if (projectId) where.projectId = projectId;
    if (status) where.status = status;

    const lists = await this.prisma.partList.findMany({
      where,
      include: {
        lines: {
          select: {
            id: true,
            sourceType: true,
            sourceId: true,
            decimalNumber: true,
            revision: true,
            itemType: true,
            quantity: true,
            totalQuantity: true,
            specItem: {
              select: { items: { select: { id: true, unitMass: true } } },
            },
          },
        },
        project: { select: { id: true, name: true, code: true } },
        model: { select: { id: true, name: true, code: true, generation: { select: { id: true, code: true, name: true } } } },
        wave: { select: { id: true, waveNumber: true, instancesCount: true, status: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
        _count: { select: { lines: true } },
        quoteRequests: {
          select: {
            id: true,
            number: true,
            status: true,
            deadline: true,
            sentAt: true,
            recipients: {
              select: {
                id: true,
                status: true,
                supplier: { select: { id: true, name: true } },
              },
            },
          },
        },
        quotations: {
          select: {
            id: true,
            quotationNumber: true,
            status: true,
            totalAmount: true,
            currency: true,
            supplier: { select: { id: true, name: true } },
          },
        },
        purchaseOrders: {
          select: {
            id: true,
            orderNumber: true,
            procurementStatus: true,
            supplier: { select: { id: true, name: true } },
            _count: { select: { batches: true, items: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    const sourceMasses = await loadSourceItemMasses(this.prisma, lists.flatMap((list) => list.lines));
    const result: any[] = [];
    for (const { lines, ...rest } of lists) {
      const decorated = lines.map((line) => decoratePartListLine(line, sourceMasses));
      const resolvedType = await this.resolvePartListType(lines, rest.typeHint);
      result.push({
        ...rest,
        typeHint: resolvedType,
        typeLabel: resolvedType,
        ...summarizePartListWeight(decorated),
      });
    }
    return result;
  }

  async findOne(id: string) {
    const partList = await this.prisma.partList.findUnique({
      where: { id },
      include: {
        project: { select: { id: true, name: true, code: true } },
        model: {
          include: {
            generation: { select: { id: true, code: true, name: true } },
          },
        },
        wave: { select: { id: true, waveNumber: true, instancesCount: true, status: true } },
        selectedQuotation: true,
        approvedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
        decision: {
          include: {
            selectedQuotation: { include: { supplier: { select: { id: true, name: true } } } },
            createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
        },
        contract: {
          include: {
            supplier: { select: { id: true, name: true } },
            quotation: { select: { id: true, quotationNumber: true, totalAmount: true, currency: true } },
            files: { orderBy: { createdAt: 'desc' } },
          },
        },
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
        lines: {
          include: {
            specItem: {
              select: {
                items: { select: { id: true, unitMass: true } },
              },
            },
            selectedQuotation: {
              select: {
                id: true,
                quotationNumber: true,
                status: true,
                totalAmount: true,
                currency: true,
                currencyRate: true,
                deliveryDays: true,
                supplier: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
        quoteRequests: {
          include: {
            recipients: {
              include: {
                supplier: true,
                quotation: {
                  select: {
                    id: true,
                    quotationNumber: true,
                    status: true,
                    totalAmount: true,
                    currency: true,
                    currencyRate: true,
                    deliveryDays: true,
                    _count: { select: { files: true } },
                  },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
            files: { orderBy: { createdAt: 'desc' } },
            quotations: {
              select: { id: true, quotationNumber: true, status: true, supplierId: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        quotations: {
          include: {
            supplier: true,
            items: {
              include: {
                partListLine: { select: { id: true, decimalNumber: true, name: true } },
              },
              orderBy: { id: 'asc' },
            },
            files: { orderBy: { createdAt: 'desc' } },
            quoteRequest: { select: { id: true, number: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        purchaseOrders: {
          include: {
            supplier: true,
            quotation: { select: { id: true, quotationNumber: true, status: true } },
            decision: true,
            items: {
              include: { item: { select: { id: true, decimalNumber: true, name: true } } },
              orderBy: { id: 'asc' },
            },
            batches: {
              include: { items: true },
              orderBy: { batchNumber: 'asc' },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        files: {
          where: { quoteRequestId: null, quotationId: null, purchaseOrderId: null },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!partList) {
      throw new NotFoundException('Part List не найден');
    }
    const sourceMasses = await loadSourceItemMasses(this.prisma, partList.lines);
    const lines = partList.lines.map((line) => decoratePartListLine(line, sourceMasses));
    const resolvedType = await this.resolvePartListType(partList.lines, partList.typeHint);
    if (resolvedType !== partList.typeHint) {
      await this.prisma.partList.update({
        where: { id: partList.id },
        data: { typeHint: resolvedType },
      });
    }
    return {
      ...partList,
      typeHint: resolvedType,
      lines,
      ...summarizePartListWeight(lines),
      typeLabel: resolvedType,
      locked: this.isPartListLocked(partList.status),
    };
  }

  async getWorkflow(partListId: string) {
    const partList = await this.prisma.partList.findUnique({
      where: { id: partListId },
      include: {
        project: { select: { id: true, code: true, name: true } },
        model: {
          include: {
            generation: { select: { id: true, code: true, name: true } },
          },
        },
        wave: { select: { id: true, waveNumber: true, instancesCount: true, status: true } },
        lines: { select: { id: true } },
        quoteRequests: {
          select: {
            id: true,
            status: true,
            recipients: { select: { status: true } },
          },
        },
        quotations: {
          select: {
            id: true,
            quotationNumber: true,
            status: true,
            totalAmount: true,
            currency: true,
            supplier: { select: { id: true, name: true } },
          },
        },
        decision: {
          select: {
            id: true,
            decisionType: true,
            procurementMethod: true,
            protocolNumber: true,
            protocolDate: true,
            decisionDate: true,
            approvedAmount: true,
            selectedQuotationId: true,
            selectedQuotation: {
              select: {
                id: true,
                quotationNumber: true,
                decisionType: true,
                procurementMethod: true,
                supplier: { select: { name: true } },
              },
            },
          },
        },
        selectedQuotation: {
          select: {
            id: true,
            quotationNumber: true,
            status: true,
            totalAmount: true,
            currency: true,
            supplier: { select: { id: true, name: true } },
          },
        },
        contract: {
          include: {
            files: { orderBy: { createdAt: 'desc' } },
            supplier: { select: { id: true, name: true } },
            quotation: { select: { id: true, quotationNumber: true } },
          },
        },
        purchaseOrders: true,
      },
    });
    if (!partList) throw new NotFoundException('Part List не найден');

    const formatAmount = (value: unknown, currency?: string | null) =>
      `${Number(value || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ${currency || 'RUB'}`;

    const linesCount = partList.lines.length;
    const activeRfq = partList.quoteRequests.filter((request) => request.status !== 'cancelled');
    const recipients = activeRfq.flatMap((request) => request.recipients);
    const recipientsTotal = recipients.length;
    const recipientsResponded = recipients.filter((recipient) => recipient.status !== 'sent').length;
    const quotesCount = partList.quotations.length;
    const activeOrders = partList.purchaseOrders.filter((order) => order.procurementStatus !== 'cancelled');
    const contract = partList.contract || null;
    const contractReady = Boolean(contract?.number?.trim() && contract?.receivedAt);

    const contractSigned = Boolean(contract && ['signed', 'closed'].includes(contract.status));
    const contractTrackDone = contractReady || contractSigned;
    const contractTrackLabel = contractTrackDone
      ? contract?.status === 'closed'
        ? 'Закрыт'
        : contractSigned && !contractReady
          ? 'Подписан'
          : 'Договор заключён'
      : contract
        ? contract.status === 'received'
          ? 'Договор получен'
          : 'В работе'
        : 'Требуется договор';
    const contractTrackTone: 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'purple' = contractTrackDone
      ? 'green'
      : contract
        ? 'blue'
        : 'gray';
    const contractTrackSummary = contract
      ? `${
          contract.number?.trim() ? `№ ${contract.number.trim()}` : 'Номер не указан'
        }${
          contract.receivedAt
            ? ` · получен ${new Date(contract.receivedAt).toLocaleDateString('ru-RU')}`
            : ''
        } · файлов: ${contract.files?.length || 0}`
      : 'Укажите номер и дату получения договора';

    const paidCount = activeOrders.filter((order) => order.paymentStatus === 'paid').length;
    const paymentTrackDone = activeOrders.length > 0 && paidCount === activeOrders.length;
    const paymentTrackLabel = paymentTrackDone
      ? 'Оплачено'
      : activeOrders.some((order) => order.paymentStatus === 'partially_paid')
        ? 'Частично оплачен'
        : activeOrders.some((order) => order.paymentStatus === 'processing')
          ? 'В обработке'
          : activeOrders.some((order) => order.paymentStatus === 'planned')
            ? 'Запланирован'
            : 'Не оплачен';
    const paymentTrackTone: 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'purple' = paymentTrackDone
      ? 'green'
      : activeOrders.some((order) => ['partially_paid'].includes(order.paymentStatus))
        ? 'amber'
        : activeOrders.some((order) => ['processing', 'planned'].includes(order.paymentStatus))
          ? 'blue'
          : 'gray';

    const producedCount = activeOrders.filter((order) => order.productionStatus === 'produced').length;
    const productionTrackDone = activeOrders.length > 0 && producedCount === activeOrders.length;
    const productionTrackLabel = productionTrackDone
      ? 'Произведено'
      : activeOrders.some((order) => order.productionStatus === 'in_production')
        ? 'В производстве'
        : activeOrders.some((order) => order.productionStatus === 'planned')
          ? 'Запланировано'
          : 'Не начато';
    const productionTrackTone: 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'purple' = productionTrackDone
      ? 'green'
      : activeOrders.some((order) => ['in_production', 'planned'].includes(order.productionStatus))
        ? 'blue'
        : 'gray';

    const orderArrived = (order: (typeof activeOrders)[number]) =>
      ['arrived_office', 'transferred'].includes(order.logisticsStatus) ||
      ['arrived', 'in_stock'].includes(order.procurementStatus) ||
      ['arrived', 'reconciliation', 'accepted'].includes(order.acceptanceStatus);
    const arrivedCount = activeOrders.filter(orderArrived).length;
    const logisticsTrackDone = activeOrders.length > 0 && arrivedCount === activeOrders.length;
    const logisticsRank = ['awaiting_shipment', 'shipped', 'received_by_agent', 'in_transit', 'arrived_office', 'transferred'];
    const logisticsLabels: Record<string, string> = {
      awaiting_shipment: 'Ожидает отгрузки',
      shipped: 'Отгружено',
      received_by_agent: 'Получено агентом',
      in_transit: 'В пути',
      arrived_office: 'Прибыло в офис',
      transferred: 'Передано на приёмку',
    };
    const furthestLogisticsIndex = activeOrders.reduce(
      (max, order) => Math.max(max, logisticsRank.indexOf(order.logisticsStatus)),
      -1,
    );
    const logisticsTrackLabel = logisticsTrackDone
      ? 'Прибыло'
      : arrivedCount > 0
        ? `Прибыло: ${arrivedCount} из ${activeOrders.length}`
        : logisticsLabels[logisticsRank[furthestLogisticsIndex]] || 'Ожидает отгрузки';
    const logisticsTrackTone: 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'purple' = logisticsTrackDone
      ? 'green'
      : arrivedCount > 0 || furthestLogisticsIndex > 0
        ? 'blue'
        : 'gray';

    const executionTracks = [
      {
        key: 'contract',
        title: 'Заключение договора',
        statusLabel: contractTrackLabel,
        statusTone: contractTrackTone,
        completed: contractTrackDone,
        summary: contractTrackSummary,
      },
      {
        key: 'payment',
        title: 'Оплата',
        statusLabel: paymentTrackLabel,
        statusTone: paymentTrackTone,
        completed: paymentTrackDone,
        summary: `Оплачено: ${paidCount} из ${activeOrders.length}`,
      },
      {
        key: 'production',
        title: 'Производство',
        statusLabel: productionTrackLabel,
        statusTone: productionTrackTone,
        completed: productionTrackDone,
        summary: `Произведено: ${producedCount} из ${activeOrders.length}`,
      },
      {
        key: 'logistics',
        title: 'Логистика',
        statusLabel: logisticsTrackLabel,
        statusTone: logisticsTrackTone,
        completed: logisticsTrackDone,
        summary: `Прибыло: ${arrivedCount} из ${activeOrders.length}`,
      },
    ];

    const sla = await this.procurementSettings.getSlaSettings();
    const threshold = Number(sla.collegialThresholdAmount || 0);
    const maxQuoteAmount = partList.quotations.reduce(
      (max, quotation) => Math.max(max, Number(quotation.totalAmount || 0)),
      0,
    );
    const selectedQuote =
      partList.selectedQuotation ||
      partList.quotations.find((quotation) => quotation.id === partList.selectedQuotationId) ||
      null;
    const effectiveDecisionType =
      partList.decision?.selectedQuotation?.decisionType || partList.decision?.decisionType || null;
    const effectiveProcurementMethod =
      partList.decision?.selectedQuotation?.procurementMethod || partList.decision?.procurementMethod || null;
    const decisionAmount = Number(
      partList.decision?.approvedAmount ?? selectedQuote?.totalAmount ?? maxQuoteAmount ?? 0,
    );
    const requiredDecisionType: 'collegial' | 'personal' | null =
      quotesCount > 0 ? (threshold > 0 && decisionAmount > threshold ? 'collegial' : 'personal') : null;
    const decisionBranch = effectiveDecisionType || requiredDecisionType;

    let overdueOrders = 0;
    let closedOrders = 0;
    for (const order of activeOrders) {
      const rows = computeProcurementDeadlines(order, sla);
      if (rows.some((row) => row.status === 'overdue')) overdueOrders += 1;
      if (order.isClosed || order.externalCsStatus === '07_closed') closedOrders += 1;
    }

    const stageDefs = [
      {
        key: 'formation',
        number: 1,
        title: 'Формирование Part List',
        description: 'Состав и количество позиций, тип Part List и привязка к волне.',
      },
      {
        key: 'rfq',
        number: 2,
        title: 'Рассылка производителям',
        description: 'Отправка рассылки производителям и фиксация состава Part List.',
      },
      {
        key: 'quotes',
        number: 3,
        title: 'Сбор и сравнение КП',
        description: 'Получение, проверка и сравнение коммерческих предложений.',
      },
      {
        key: 'decision',
        number: 4,
        title: 'Решение КК/УЛ',
        description: 'Выбор одного КП и фиксация коллегиального или персонального решения.',
      },
      {
        key: 'order',
        number: 5,
        title: 'Заказ в закупку',
        description: 'Формирование заказа на основании согласованного решения.',
      },
      {
        key: 'execution',
        number: 6,
        title: 'Исполнение заказа',
        description: 'Параллельные треки: заключение договора, оплата, производство и логистика.',
      },
    ] as const;

    let currentKey: (typeof stageDefs)[number]['key'] = 'formation';
    if (linesCount > 0) {
      if (activeRfq.length === 0) currentKey = 'rfq';
      else if (quotesCount === 0) currentKey = 'quotes';
      else if (!partList.decision) currentKey = 'decision';
      else if (activeOrders.length === 0) currentKey = 'order';
      else currentKey = 'execution';
    }

    let statusLabel = 'Ожидает';
    let statusTone: 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'purple' = 'gray';
    let summary: string | null = null;
    let action: { type: 'tab' | 'decision' | 'create_order'; label: string; tab?: string } | null = null;

    switch (currentKey) {
      case 'formation':
        statusLabel = 'Состав не заполнен';
        statusTone = 'gray';
        summary = 'Добавьте позиции из спецификации версии, чтобы перейти к рассылке.';
        action = { type: 'tab', tab: 'lines', label: 'Добавить позиции' };
        break;
      case 'rfq':
        statusLabel = 'Рассылка не создана';
        statusTone = 'amber';
        summary = `Позиций в Part List: ${linesCount}. Отправьте рассылку производителям.`;
        action = { type: 'tab', tab: 'rfq', label: 'Создать рассылку' };
        break;
      case 'quotes':
        statusLabel = quotesCount > 0 ? `Получено КП: ${quotesCount}` : 'Ожидание КП';
        statusTone = quotesCount > 0 ? 'blue' : 'amber';
        summary = `Ответов производителей: ${recipientsResponded} из ${recipientsTotal}. ${
          quotesCount > 0 ? 'Сравните КП и переходите к решению КК/УЛ.' : 'Добавьте поступившие коммерческие предложения.'
        }`;
        action = { type: 'tab', tab: 'quotes', label: quotesCount > 0 ? 'Открыть КП и сравнение' : 'Открыть КП' };
        break;
      case 'decision': {
        const winner = selectedQuote
          ? `${selectedQuote.supplier?.name || ''} · ${selectedQuote.quotationNumber} · ${formatAmount(selectedQuote.totalAmount, selectedQuote.currency)}`
          : 'КП не выбрано';
        statusLabel = 'Требуется решение';
        statusTone = 'amber';
        summary = `КП для сравнения: ${quotesCount}. ${
          requiredDecisionType === 'collegial'
            ? `Сумма выше лимита ${formatAmount(threshold, 'RUB')} — требуется коллегиальное решение (КК).`
            : `В пределах лимита ${formatAmount(threshold, 'RUB')} — достаточно персонального решения (УЛ).`
        }${selectedQuote ? ` Предварительно выбрано: ${winner}.` : ''}`;
        action = {
          type: 'decision',
          label: requiredDecisionType === 'collegial' ? 'Оформить решение КК' : 'Оформить решение УЛ',
        };
        break;
      }
      case 'order': {
        const decisionLabel = effectiveDecisionType === 'collegial' ? 'КК' : 'УЛ';
        const winner =
          partList.decision?.selectedQuotation?.quotationNumber || selectedQuote?.quotationNumber || '';
        const supplierName =
          partList.decision?.selectedQuotation?.supplier?.name || selectedQuote?.supplier?.name || '';
        statusLabel = 'Ожидает формирования заказа';
        statusTone = 'amber';
        summary = `Решение ${decisionLabel} зафиксировано: ${supplierName}${winner ? ` · ${winner}` : ''}. Сформируйте заказ в закупку.`;
        action = { type: 'create_order', label: 'Сформировать заказ' };
        break;
      }
      case 'execution': {
        const allTracksDone = activeOrders.length > 0 && executionTracks.every((track) => track.completed);
        if (
          allTracksDone ||
          partList.status === 'completed' ||
          (activeOrders.length > 0 && closedOrders === activeOrders.length)
        ) {
          statusLabel = 'Завершено';
          statusTone = 'green';
        } else if (overdueOrders > 0) {
          statusLabel = 'Есть просрочки по SLA';
          statusTone = 'red';
        } else {
          statusLabel = 'В работе';
          statusTone = 'blue';
        }
        summary = `Заказов: ${activeOrders.length} · договор: ${contractTrackLabel} · оплата: ${paymentTrackLabel} · производство: ${productionTrackLabel} · логистика: ${logisticsTrackLabel}${
          overdueOrders > 0 ? ` · с просрочкой: ${overdueOrders}` : ''
        }`;
        action = {
          type: 'tab',
          tab: contractTrackDone ? 'orders' : 'contract',
          label: contractTrackDone
            ? activeOrders.length === 1
              ? `Открыть заказ ${activeOrders[0].orderNumber}`
              : 'Открыть заказы и поставки'
            : contract?.number?.trim()
              ? 'Открыть договор'
              : 'Заполнить договор',
        };
        break;
      }
    }

    if (partList.status === 'cancelled') {
      statusLabel = 'Процесс отменён';
      statusTone = 'red';
      summary = 'Part List отменён, переходы по этапам недоступны.';
      action = null;
    }

    const currentIndex = stageDefs.findIndex((stage) => stage.key === currentKey);
    const completedStages: Record<
      string,
      { statusLabel: string; statusTone: 'green' | 'blue' | 'purple' | 'gray' | 'amber' | 'red'; summary: string }
    > = {
      formation: {
        statusLabel: 'Состав готов',
        statusTone: 'green',
        summary: `Позиций: ${linesCount} · партия: ${partList.batchSize} компл.`,
      },
      rfq: {
        statusLabel: 'Отправлено',
        statusTone: 'green',
        summary: `Рассылок: ${activeRfq.length} · получателей: ${recipientsTotal}`,
      },
      quotes: {
        statusLabel: 'КП собраны',
        statusTone: 'green',
        summary: `КП: ${quotesCount} · ответов: ${recipientsResponded} из ${recipientsTotal}`,
      },
      decision: {
        statusLabel: effectiveDecisionType === 'collegial' ? 'Решение КК' : 'Решение УЛ',
        statusTone: effectiveDecisionType === 'collegial' ? 'purple' : 'blue',
        summary: `${
          effectiveDecisionType === 'collegial' ? 'Коллегиальное решение' : 'Персональное решение'
        }${
          partList.decision?.selectedQuotation?.supplier?.name
            ? ` · ${partList.decision.selectedQuotation.supplier.name}`
            : ''
        }${
          partList.decision?.selectedQuotation?.quotationNumber
            ? ` · ${partList.decision.selectedQuotation.quotationNumber}`
            : ''
        }`,
      },
      order: {
        statusLabel: activeOrders.length > 1 ? 'Заказы созданы' : 'Заказ создан',
        statusTone: 'green',
        summary: `Заказов: ${activeOrders.length}${
          activeOrders.length > 0 ? ` · ${activeOrders.map((order) => order.orderNumber).join(', ')}` : ''
        }`,
      },
      execution: {
        statusLabel: 'Завершено',
        statusTone: 'green',
        summary: `Заказов: ${activeOrders.length} · закрыто: ${closedOrders}`,
      },
    };

    const stageTracks = (key: string) => (key === 'execution' ? executionTracks : undefined);
    const stages = stageDefs.map((stage, index) => {
      if (index < currentIndex) {
        const completed = completedStages[stage.key];
        return {
          ...stage,
          state: 'completed' as const,
          statusLabel: completed.statusLabel,
          statusTone: completed.statusTone,
          summary: completed.summary,
          action: null,
          tracks: stageTracks(stage.key),
        };
      }
      if (index === currentIndex) {
        return {
          ...stage,
          state: 'current' as const,
          statusLabel,
          statusTone,
          summary,
          action,
          tracks: stageTracks(stage.key),
        };
      }
      return {
        ...stage,
        state: 'future' as const,
        statusLabel: 'Ожидает',
        statusTone: 'gray' as const,
        summary: null,
        action: null,
        tracks: stageTracks(stage.key),
      };
    });

    const currentDef = stageDefs[currentIndex];
    const currentStage = stages[currentIndex];
    const projectCode = partList.project.code || '';
    const generationCode = partList.model.generation?.code || '';
    const modelCode = generationCode
      ? `${projectCode}${generationCode}.${partList.model.code || ''}`
      : partList.model.code || '';
    const modelLabel = partList.model.name ? `${modelCode} — ${partList.model.name}` : modelCode;

    return {
      partListId: partList.id,
      number: partList.number,
      partListStatus: partList.status,
      cancelled: partList.status === 'cancelled',
      project: partList.project,
      model: { id: partList.model.id, code: partList.model.code, name: partList.model.name },
      modelLabel,
      wave: partList.wave,
      currentStageNumber: currentDef.number,
      totalStages: stageDefs.length,
      currentStageKey: currentKey,
      currentStageTitle: currentDef.title,
      currentStage,
      stages,
      executionTracks,
      action,
      decision: {
        hasDecision: Boolean(partList.decision),
        decisionType: effectiveDecisionType,
        procurementMethod: effectiveProcurementMethod,
        requiredDecisionType,
        decisionBranch,
        collegialThresholdAmount: threshold,
        protocolNumber: partList.decision?.protocolNumber || null,
        protocolDate: partList.decision?.protocolDate || null,
        decisionDate: partList.decision?.decisionDate || null,
        approvedAmount: partList.decision?.approvedAmount ?? null,
        selectedQuotationNumber:
          partList.decision?.selectedQuotation?.quotationNumber || selectedQuote?.quotationNumber || null,
        selectedSupplierName:
          partList.decision?.selectedQuotation?.supplier?.name || selectedQuote?.supplier?.name || null,
      },
      decisionLabel: effectiveDecisionType
        ? effectiveDecisionType === 'collegial'
          ? 'Решение КК'
          : 'Решение УЛ'
        : null,
      contract: contract
        ? {
            id: contract.id,
            number: contract.number,
            receivedAt: contract.receivedAt,
            status: contract.status,
            notes: contract.notes,
            filesCount: contract.files?.length || 0,
            files: (contract.files || []).map((file) => ({
              id: file.id,
              fileName: file.fileName,
              originalName: file.originalName,
            })),
            supplierName: contract.supplier?.name || null,
            quotationNumber: contract.quotation?.quotationNumber || null,
            ready: contractReady,
          }
        : null,
      ordersCount: activeOrders.length,
      overdueOrders,
      summary: {
        linesCount,
        rfqCount: activeRfq.length,
        recipientsCount: recipientsTotal,
        recipientsResponded,
        quotesCount,
        ordersCount: activeOrders.length,
        closedOrders,
        overdueOrders,
      },
    };
  }

  async create(dto: CreatePartListDto, userId?: string) {
    const model = await this.prisma.model.findUnique({ where: { id: dto.modelId } });
    if (!model || model.projectId !== dto.projectId) {
      throw new BadRequestException('Модель не принадлежит выбранному проекту');
    }

    let waveId: string | null = null;
    if (dto.waveId) {
      const wave = await this.prisma.wave.findUnique({ where: { id: dto.waveId } });
      if (!wave || wave.modelId !== dto.modelId) {
        throw new BadRequestException('Волна не принадлежит выбранной модели');
      }
      waveId = wave.id;
    }

    const number = dto.number?.trim() || (await this.nextPartListNumber());
    const lineInputs = dto.lines || [];
    const specItemIds = await ensureSpecItemsForModel(
      this.prisma,
      dto.modelId,
      lineInputs.map((line) => ({ decimalNumber: line.decimalNumber, revision: line.revision })),
    );
    const lines = lineInputs.map((line, index) => {
      const qty = this.normalizeLineQuantities(line.quantity, line.safetyFactor, line.totalQuantity);
      return {
        sourceType: line.sourceType,
        sourceId: line.sourceId || null,
        specItemId: specItemIds.get(specItemKey(line.decimalNumber, line.revision)) ?? null,
        sourcePath: line.sourcePath || null,
        decimalNumber: line.decimalNumber.trim(),
        name: line.name.trim(),
        revision: line.revision || null,
        itemType: line.itemType || null,
        material: line.material || null,
        finish: line.finish || null,
        quantity: qty.quantity,
        specQuantityPerInstance: line.specQuantityPerInstance ?? null,
        safetyFactor: qty.safetyFactor,
        totalQuantity: qty.totalQuantity,
        comment: line.comment || null,
        sortOrder: line.sortOrder ?? index + 1,
      };
    });

    const created = await this.prisma.partList.create({
      data: {
        projectId: dto.projectId,
        modelId: dto.modelId,
        waveId,
        number,
        batchSize: dto.batchSize,
        deadline: dto.deadline ? new Date(dto.deadline) : null,
        notes: dto.notes || null,
        typeHint: dto.typeHint || (await this.resolvePartListType(lines, null)),
        createdById: userId || null,
        ...(lines.length ? { lines: { create: lines } } : {}),
      },
    });

    await this.snapshotPartList(created.id, 'Part List создан', userId);
    return this.findOne(created.id);
  }

  async update(id: string, dto: UpdatePartListDto, userId?: string) {
    const partList = await this.prisma.partList.findUnique({ where: { id } });
    if (!partList) throw new NotFoundException('Part List не найден');

    if (dto.waveId) {
      const wave = await this.prisma.wave.findUnique({ where: { id: dto.waveId } });
      if (!wave || wave.modelId !== partList.modelId) {
        throw new BadRequestException('Волна не принадлежит модели Part List');
      }
    }

    if (this.isPartListLocked(partList.status)) {
      const lockedFields: (keyof UpdatePartListDto)[] = ['waveId', 'number', 'batchSize', 'deadline', 'notes', 'typeHint'];
      const normalized = (value: unknown) => {
        if (value === null || value === undefined || value === '') return '';
        if (value instanceof Date) return value.toISOString().slice(0, 10);
        if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
        return value;
      };
      const sameValue = (field: keyof UpdatePartListDto, incoming: unknown) => {
        if (field === 'number' && typeof incoming === 'string' && typeof (partList as any).number === 'string') {
          return incoming.trim() === (partList as any).number.trim();
        }
        return normalized(incoming) === normalized((partList as any)[field]);
      };
      const changedLocked = lockedFields.some(
        (field) => dto[field] !== undefined && !sameValue(field, dto[field]),
      );
      if (changedLocked) {
        throw new BadRequestException(
          'Part List заблокирован после отправки: изменять реквизиты и состав можно только в статусе «Черновик»',
        );
      }
    }

    await this.prisma.partList.update({
      where: { id },
      data: {
        ...(dto.waveId !== undefined ? { waveId: dto.waveId } : {}),
        ...(dto.number !== undefined ? { number: dto.number.trim() } : {}),
        ...(dto.batchSize !== undefined ? { batchSize: dto.batchSize } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.deadline !== undefined ? { deadline: dto.deadline ? new Date(dto.deadline) : null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        ...(dto.typeHint !== undefined ? { typeHint: dto.typeHint } : {}),
      },
    });

    if (dto.status !== undefined && dto.status !== partList.status) {
      await this.snapshotPartList(id, `Статус изменён: ${partList.status} → ${dto.status}`, userId);
    }
    return this.findOne(id);
  }

  async remove(id: string, isAdmin = false) {
    const partList = await this.prisma.partList.findUnique({ where: { id } });
    if (!partList) throw new NotFoundException('Part List не найден');
    if (!isAdmin && this.isPartListLocked(partList.status)) {
      throw new BadRequestException('Part List заблокирован после отправки: удаление невозможно');
    }
    return this.prisma.partList.delete({ where: { id } });
  }

  async addLines(partListId: string, dto: AddPartListLinesDto) {
    const partList = await this.prisma.partList.findUnique({
      where: { id: partListId },
      include: { _count: { select: { lines: true } } },
    });
    if (!partList) throw new NotFoundException('Part List не найден');
    if (this.isPartListLocked(partList.status)) {
      throw new BadRequestException('Part List заблокирован после отправки: добавление строк недоступно');
    }

    const start = partList._count.lines;
    const specItemIds = await ensureSpecItemsForModel(
      this.prisma,
      partList.modelId,
      dto.lines.map((line) => ({ decimalNumber: line.decimalNumber, revision: line.revision })),
    );
    const lines = dto.lines.map((line, index) => {
      const qty = this.normalizeLineQuantities(line.quantity, line.safetyFactor, line.totalQuantity);
      return {
        partListId,
        sourceType: line.sourceType,
        sourceId: line.sourceId || null,
        specItemId: specItemIds.get(specItemKey(line.decimalNumber, line.revision)) ?? null,
        sourcePath: line.sourcePath || null,
        decimalNumber: line.decimalNumber.trim(),
        name: line.name.trim(),
        revision: line.revision || null,
        itemType: line.itemType || null,
        material: line.material || null,
        finish: line.finish || null,
        quantity: qty.quantity,
        specQuantityPerInstance: line.specQuantityPerInstance ?? null,
        safetyFactor: qty.safetyFactor,
        totalQuantity: qty.totalQuantity,
        comment: line.comment || null,
        sortOrder: line.sortOrder ?? start + index + 1,
      };
    });

    await this.prisma.partListLine.createMany({ data: lines });
    const allLines = await this.prisma.partListLine.findMany({ where: { partListId } });
    const typeHint = await this.resolvePartListType(allLines, partList.typeHint);
    if (typeHint !== partList.typeHint) {
      await this.prisma.partList.update({ where: { id: partListId }, data: { typeHint } });
    }
    await this.syncRequestDocuments(partListId);
    await this.snapshotPartList(partListId, 'Добавлены строки в Part List');
    return this.findOne(partListId);
  }

  async updateLine(lineId: string, dto: UpdatePartListLineDto, userId?: string) {
    const line = await this.prisma.partListLine.findUnique({ where: { id: lineId } });
    if (!line) throw new NotFoundException('Строка Part List не найдена');
    const partList = await this.prisma.partList.findUnique({ where: { id: line.partListId } });
    if (!partList) throw new NotFoundException('Part List не найден');
    if (this.isPartListLocked(partList.status)) {
      const allowedOnlySelection =
        dto.selectedQuotationId !== undefined &&
        dto.quantity === undefined &&
        dto.safetyFactor === undefined &&
        dto.totalQuantity === undefined &&
        dto.comment === undefined;
      if (!allowedOnlySelection) {
        throw new BadRequestException(
          'Part List заблокирован после отправки: количество и комментарии строк изменять нельзя (доступен только выбор КП)',
        );
      }
    }

    const data: Record<string, unknown> = {};
    const quantity = dto.quantity ?? line.quantity;
    const currentFactor = Number(line.safetyFactor ?? 1);
    const currentTotal = line.totalQuantity || line.quantity;
    let safetyFactor = currentFactor;
    let totalQuantity = currentTotal;

    if (dto.safetyFactor !== undefined && dto.totalQuantity === undefined) {
      safetyFactor = Number(dto.safetyFactor);
      totalQuantity = Math.max(1, Math.ceil(quantity * safetyFactor - 1e-9));
    } else if (dto.totalQuantity !== undefined && dto.safetyFactor === undefined) {
      totalQuantity = Math.max(1, Math.round(dto.totalQuantity));
      safetyFactor = quantity > 0 ? round4(totalQuantity / quantity) : currentFactor;
    } else if (dto.safetyFactor !== undefined && dto.totalQuantity !== undefined) {
      safetyFactor = Number(dto.safetyFactor);
      totalQuantity = Math.max(1, Math.round(dto.totalQuantity));
    } else if (dto.quantity !== undefined) {
      totalQuantity = Math.max(1, Math.ceil(quantity * safetyFactor - 1e-9));
    }

    if (dto.quantity !== undefined || dto.safetyFactor !== undefined || dto.totalQuantity !== undefined) {
      data.quantity = Math.max(1, Math.round(quantity));
      data.safetyFactor = round4(safetyFactor);
      data.totalQuantity = totalQuantity;
    }
    if (dto.comment !== undefined) data.comment = dto.comment;
    if (dto.selectedQuotationId !== undefined) {
      if (dto.selectedQuotationId === null) {
        data.selectedQuotationId = null;
      } else {
        const quotation = await this.prisma.quotation.findUnique({ where: { id: dto.selectedQuotationId } });
        if (!quotation) throw new BadRequestException('КП не найдено');
        data.selectedQuotationId = dto.selectedQuotationId;
      }
    }

    await this.prisma.partListLine.update({ where: { id: lineId }, data });
    if (dto.quantity !== undefined || dto.safetyFactor !== undefined || dto.totalQuantity !== undefined) {
      await this.syncRequestDocuments(line.partListId);
    }
    await this.snapshotPartList(
      line.partListId,
      dto.selectedQuotationId !== undefined ? 'Выбрано КП для строки' : 'Изменена строка Part List',
      userId,
    );
    return this.findOne(line.partListId);
  }

  async deleteLine(lineId: string) {
    const line = await this.prisma.partListLine.findUnique({ where: { id: lineId } });
    if (!line) throw new NotFoundException('Строка Part List не найдена');
    const partList = await this.prisma.partList.findUnique({ where: { id: line.partListId } });
    if (partList && this.isPartListLocked(partList.status)) {
      throw new BadRequestException('Part List заблокирован после отправки: удаление строк недоступно');
    }
    await this.prisma.partListLine.delete({ where: { id: lineId } });
    await this.syncRequestDocuments(line.partListId);
    await this.snapshotPartList(line.partListId, 'Удалена строка Part List');
    return this.findOne(line.partListId);
  }

  async selectQuotation(partListId: string, dto: SelectQuotationDto, userId?: string) {
    const partList = await this.prisma.partList.findUnique({
      where: { id: partListId },
      include: { lines: true },
    });
    if (!partList) throw new NotFoundException('Part List не найден');

    const quotation = await this.prisma.quotation.findUnique({
      where: { id: dto.quotationId },
      include: { items: true },
    });
    if (!quotation) throw new BadRequestException('КП не найдено');
    if (quotation.partListId && quotation.partListId !== partListId) {
      throw new BadRequestException('КП относится к другому Part List');
    }

    await this.prisma.$transaction([
      this.prisma.partList.update({
        where: { id: partListId },
        data: { selectedQuotationId: quotation.id },
      }),
      this.prisma.partListLine.updateMany({
        where: { partListId },
        data: { selectedQuotationId: quotation.id },
      }),
      this.prisma.quoteRequestRecipient.updateMany({
        where: { quotationId: quotation.id },
        data: { status: 'received' },
      }),
    ]);
    await this.snapshotPartList(partListId, `Выбрано КП ${quotation.quotationNumber}`, userId);

    return this.findOne(partListId);
  }

  async saveProcurementDecision(partListId: string, dto: SaveProcurementDecisionDto, userId?: string) {
    const partList = await this.prisma.partList.findUnique({
      where: { id: partListId },
      include: { lines: true },
    });
    if (!partList) throw new NotFoundException('Part List не найден');

    const quotation = await this.prisma.quotation.findUnique({
      where: { id: dto.selectedQuotationId },
      include: { items: true },
    });
    if (!quotation) throw new BadRequestException('КП победителя не найдено');
    if (quotation.partListId && quotation.partListId !== partListId) {
      throw new BadRequestException('КП относится к другому Part List');
    }

    const sla = await this.procurementSettings.getSlaSettings();
    const threshold = Number(sla.collegialThresholdAmount || 0);
    const quotationAmount = Number(quotation.totalAmount || 0);
    if (quotationAmount > threshold && dto.decisionType === 'personal') {
      throw new BadRequestException(
        `КП на сумму свыше ${threshold} ₽ требует коллегиального решения (КК)`,
      );
    }
    if (dto.decisionType === 'collegial' && !dto.procurementMethod) {
      throw new BadRequestException('Для коллегиального решения укажите способ закупки');
    }

    const decisionDate = dto.decisionDate ? new Date(dto.decisionDate) : new Date();
    const decision = await this.prisma.$transaction(async (tx) => {
      const previous = await tx.procurementDecision.findUnique({ where: { partListId } });
      const saved = previous
        ? await tx.procurementDecision.update({
            where: { partListId },
            data: {
              selectedQuotationId: quotation.id,
              decisionType: dto.decisionType,
              procurementMethod: dto.procurementMethod || null,
              basis: dto.basis || null,
              nmcdAmount: dto.nmcdAmount ?? null,
              currency: (dto.currency || quotation.currency || 'RUB').trim().toUpperCase(),
              protocolNumber: dto.protocolNumber || null,
              protocolDate: dto.protocolDate ? new Date(dto.protocolDate) : null,
              decisionDate,
              approvedAmount: dto.approvedAmount ?? quotation.totalAmount ?? null,
              comment: dto.comment || null,
              documentId: dto.documentId || null,
              createdById: userId || null,
            },
          })
        : await tx.procurementDecision.create({
            data: {
              partListId,
              selectedQuotationId: quotation.id,
              decisionType: dto.decisionType,
              procurementMethod: dto.procurementMethod || null,
              basis: dto.basis || null,
              nmcdAmount: dto.nmcdAmount ?? null,
              currency: (dto.currency || quotation.currency || 'RUB').trim().toUpperCase(),
              protocolNumber: dto.protocolNumber || null,
              protocolDate: dto.protocolDate ? new Date(dto.protocolDate) : null,
              decisionDate,
              approvedAmount: dto.approvedAmount ?? quotation.totalAmount ?? null,
              comment: dto.comment || null,
              documentId: dto.documentId || null,
              createdById: userId || null,
            },
          });
      await tx.partList.update({
        where: { id: partListId },
        data: {
          selectedQuotationId: quotation.id,
          approvedAt: new Date(),
          approvedById: userId || null,
          approvalComment: dto.comment || null,
          status: partList.status === 'ordered' ? partList.status : 'quotes',
        },
      });
      await tx.partListLine.updateMany({
        where: { partListId },
        data: { selectedQuotationId: quotation.id },
      });
      await tx.quotation.update({
        where: { id: quotation.id },
        data: {
          status: 'accepted',
          decisionType: dto.decisionType,
          procurementMethod: dto.procurementMethod || null,
        },
      });
      await tx.quotation.updateMany({
        where: { partListId, id: { not: quotation.id }, status: 'accepted' },
        data: { status: 'negotiating' },
      });
      const existingContract = await tx.contract.findUnique({ where: { partListId } });
      let contractStatus = existingContract?.status || 'in_progress';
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
      return saved;
    });

    await this.snapshotPartList(
      partListId,
      `Решение ${dto.decisionType === 'collegial' ? 'КК' : 'УЛ'}: победитель КП ${quotation.quotationNumber}`,
      userId,
    );
    return { decision, partList: await this.findOne(partListId) };
  }

  async createQuoteRequest(partListId: string, dto: CreateQuoteRequestDto) {
    const partList = await this.prisma.partList.findUnique({ where: { id: partListId } });
    if (!partList) throw new NotFoundException('Part List не найден');

    const supplierIds = Array.from(new Set(dto.supplierIds));
    if (!supplierIds.length) {
      throw new BadRequestException('Выберите хотя бы одного исполнителя');
    }
    const suppliers = await this.prisma.supplier.findMany({ where: { id: { in: supplierIds } } });
    if (suppliers.length !== supplierIds.length) {
      throw new BadRequestException('Некоторые производители не найдены');
    }

    const now = new Date();
    const existingRequest = await this.prisma.quoteRequest.findFirst({
      where: { partListId, status: { not: 'cancelled' } },
      orderBy: { createdAt: 'asc' },
      include: { recipients: { select: { supplierId: true } } },
    });

    if (existingRequest) {
      const existingSupplierIds = new Set(existingRequest.recipients.map((recipient) => recipient.supplierId));
      const newSupplierIds = supplierIds.filter((supplierId) => !existingSupplierIds.has(supplierId));
      if (!newSupplierIds.length) {
        throw new BadRequestException('Выбранные исполнители уже включены в рассылку');
      }
      await this.prisma.quoteRequest.update({
        where: { id: existingRequest.id },
        data: {
          status: 'sent',
          sentAt: now,
          ...(dto.deadline !== undefined ? { deadline: dto.deadline ? new Date(dto.deadline) : null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
          recipients: {
            create: newSupplierIds.map((supplierId) => ({
              supplierId,
              status: 'sent',
              sentAt: now,
            })),
          },
        },
      });

      if (partList.status === 'draft') {
        await this.prisma.partList.update({ where: { id: partListId }, data: { status: 'sent' } });
        await this.snapshotPartList(partListId, 'Рассылка отправлена, Part List зафиксирован');
      }

      return this.prisma.quoteRequest.findUnique({
        where: { id: existingRequest.id },
        include: {
          recipients: { include: { supplier: true }, orderBy: { createdAt: 'asc' } },
          files: { orderBy: { createdAt: 'desc' } },
        },
      });
    }

    const number = await this.nextQuoteRequestNumber();
    const request = await this.prisma.quoteRequest.create({
      data: {
        partListId,
        number,
        deadline: dto.deadline ? new Date(dto.deadline) : null,
        notes: dto.notes || null,
        status: 'sent',
        sentAt: now,
        recipients: {
          create: supplierIds.map((supplierId) => ({
            supplierId,
            status: 'sent',
            sentAt: now,
          })),
        },
      },
      include: { recipients: { include: { supplier: true } }, partList: { select: { id: true, number: true } } },
    });

    await this.archiveAndCreateRequestDocument(request.id);
    await this.coverageService.captureModelSpecSnapshot(partList.modelId, 'rfq_sent', request.id);

    if (partList.status === 'draft') {
      await this.prisma.partList.update({ where: { id: partListId }, data: { status: 'sent' } });
      await this.snapshotPartList(partListId, 'Рассылка отправлена, Part List зафиксирован');
    }

    return this.prisma.quoteRequest.findUnique({
      where: { id: request.id },
      include: {
        recipients: { include: { supplier: true }, orderBy: { createdAt: 'asc' } },
        files: { orderBy: { createdAt: 'desc' } },
      },
    });
  }

  async updateQuoteRequest(id: string, dto: UpdateQuoteRequestDto) {
    const request = await this.prisma.quoteRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException('Рассылка не найдена');

    return this.prisma.quoteRequest.update({
      where: { id },
      data: {
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.deadline !== undefined ? { deadline: new Date(dto.deadline) } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      },
      include: { recipients: { include: { supplier: true } } },
    });
  }

  async updateRecipient(recipientId: string, dto: UpdateRecipientDto) {
    const recipient = await this.prisma.quoteRequestRecipient.findUnique({
      where: { id: recipientId },
      include: { request: true },
    });
    if (!recipient) throw new NotFoundException('Получатель рассылки не найден');

    const respondedAt =
      dto.status === 'sent' ? null : dto.respondedAt ? new Date(dto.respondedAt) : new Date();

    const updated = await this.prisma.quoteRequestRecipient.update({
      where: { id: recipientId },
      data: {
        status: dto.status,
        respondedAt,
        ...(dto.comment !== undefined ? { comment: dto.comment } : {}),
      },
      include: { supplier: true, request: { include: { recipients: true } } },
    });

    const recipients = updated.request.recipients;
    const allResponded = recipients.every((r) => r.status !== 'sent');
    if (allResponded && updated.request.status === 'sent') {
      await this.prisma.quoteRequest.update({
        where: { id: updated.requestId },
        data: { status: 'completed' },
      });
    }

    if (dto.status === 'received') {
      const partList = await this.prisma.partList.findUnique({ where: { id: updated.request.partListId } });
      if (partList && ['draft', 'sent'].includes(partList.status)) {
        await this.prisma.partList.update({
          where: { id: partList.id },
          data: { status: 'quotes' },
        });
      }

      let linkedQuotation = await this.prisma.quotation.findFirst({
        where: { supplierId: recipient.supplierId, quoteRequestId: updated.requestId },
        orderBy: { createdAt: 'desc' },
      });
      if (!linkedQuotation && updated.request.partListId) {
        linkedQuotation = await this.prisma.quotation.findFirst({
          where: { supplierId: recipient.supplierId, partListId: updated.request.partListId },
          orderBy: { createdAt: 'desc' },
        });
      }
      if (linkedQuotation) {
        await this.markQuotationReceived(linkedQuotation.id);
      }
    }

    return updated;
  }

  async deleteQuoteRequest(id: string) {
    const request = await this.prisma.quoteRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException('Рассылка не найдена');
    await this.prisma.quoteRequest.delete({ where: { id } });
    return this.findOne(request.partListId);
  }

  private async createOrdersFromPartListLegacy(partListId: string, userId?: string) {
    const partList = await this.prisma.partList.findUnique({
      where: { id: partListId },
      include: { lines: true },
    });
    if (!partList) throw new NotFoundException('Part List не найден');

    const assigned = partList.lines.filter((line) => line.selectedQuotationId);
    if (!assigned.length) {
      throw new BadRequestException('Выберите КП/производителя хотя бы для одной строки Part List');
    }

    const grouped = new Map<string, typeof assigned>();
    for (const line of assigned) {
      const key = line.selectedQuotationId as string;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(line);
    }

    const sourceItemIds = assigned
      .filter((line) => line.sourceType === 'item' && line.sourceId)
      .map((line) => line.sourceId as string);
    const existingItems = sourceItemIds.length
      ? await this.prisma.item.findMany({ where: { id: { in: sourceItemIds } }, select: { id: true } })
      : [];
    const itemIdSet = new Set(existingItems.map((item) => item.id));

    const orderIds: string[] = [];

    for (const [quotationId, lines] of grouped.entries()) {
      const quotation = await this.prisma.quotation.findUnique({
        where: { id: quotationId },
        include: { items: true },
      });
      if (!quotation) throw new BadRequestException('КП не найдено');
      if (quotation.partListId && quotation.partListId !== partListId) {
        throw new BadRequestException('КП относится к другому Part List');
      }
      const orderCurrency = (quotation.currency || 'RUB').trim().toUpperCase();
      const orderCurrencyRate = await this.currencyService.getRateForCurrency(orderCurrency);

      let order = await this.prisma.purchaseOrder.findFirst({
        where: { partListId, quotationId, procurementStatus: { not: 'cancelled' } },
        include: { items: true },
      });

      if (!order) {
        const orderNumber = await this.nextOrderNumber();
        order = await this.prisma.purchaseOrder.create({
          data: {
            orderNumber,
            orderDate: new Date(),
            waveId: partList.waveId,
            quotationId,
            supplierId: quotation.supplierId,
            partListId,
            procurementStatus: 'approval',
            paymentStatus: 'not_paid',
            currency: orderCurrency,
            currencyRate: orderCurrencyRate,
            notes: `Part List ${partList.number}`,
            statusHistory: {
              create: {
                status: 'approval',
                comment: `Заказ сформирован из Part List ${partList.number}`,
              },
            },
          },
          include: { items: true },
        });
      }

      if (!orderIds.includes(order.id)) orderIds.push(order.id);

      const existingLineIds = new Set(order.items.map((item) => item.partListLineId).filter(Boolean));
      const newLines = lines.filter((line) => !existingLineIds.has(line.id));

      for (const line of newLines) {
        const quoteItem =
          quotation.items.find((item) => item.partListLineId === line.id) ||
          quotation.items.find(
            (item) =>
              item.decimalNumber &&
              item.decimalNumber.trim().toLowerCase() === line.decimalNumber.trim().toLowerCase(),
          );

        await this.prisma.purchaseOrderItem.create({
          data: {
            purchaseOrderId: order.id,
            partListLineId: line.id,
            itemId:
              line.sourceType === 'item' && line.sourceId && itemIdSet.has(line.sourceId)
                ? line.sourceId
                : null,
            decimalNumber: line.decimalNumber,
            name: line.name,
            revision: line.revision,
            unitPrice: quoteItem?.unitCost ?? null,
            quantityOrdered: line.totalQuantity || line.quantity,
            status: 'ordered',
          },
        });
      }

      const allItems = await this.prisma.purchaseOrderItem.findMany({
        where: { purchaseOrderId: order.id },
      });
      const allPriced =
        allItems.length > 0 &&
        allItems.every((item) => item.unitPrice !== null && item.unitPrice !== undefined);
      const totalAmount = allPriced
        ? allItems.reduce((sum, item) => sum + Number(item.unitPrice) * item.quantityOrdered, 0)
        : null;
      const totalItems = allItems.reduce((sum, item) => sum + item.quantityOrdered, 0);

      await this.prisma.purchaseOrder.update({
        where: { id: order.id },
        data: {
          totalAmount,
          totalItems,
          currency: orderCurrency,
          ...(order.currencyRate == null ? { currencyRate: orderCurrencyRate } : {}),
          quotationTotalDismissed: false,
        },
      });
      await ensurePrimaryDelivery(this.prisma, order.id);
      const orderSnapshot = await this.prisma.purchaseOrder.findUnique({
        where: { id: order.id },
        include: { items: { orderBy: { id: 'asc' } } },
      });
      if (orderSnapshot) {
        const { updatedAt, ...stableOrder } = orderSnapshot;
        await this.versions.ensureVersion(
          'purchase_order',
          order.id,
          stableOrder,
          `Заказ сформирован из Part List ${partList.number}`,
          userId,
        );
      }
    }

    const selectedIds = Array.from(grouped.keys());
    await this.prisma.quotation.updateMany({
      where: { id: { in: selectedIds } },
      data: { status: 'accepted' },
    });
    for (const quotationId of selectedIds) {
      const quotationSnapshot = await this.prisma.quotation.findUnique({
        where: { id: quotationId },
        include: { items: { orderBy: { id: 'asc' } } },
      });
      if (quotationSnapshot) {
        const { updatedAt, ...stableQuotation } = quotationSnapshot;
        await this.versions.ensureVersion(
          'quotation',
          quotationId,
          stableQuotation,
          `КП принято, создан заказ по Part List ${partList.number}`,
          userId,
        );
      }
    }
    await this.prisma.quotation.updateMany({
      where: {
        partListId,
        id: { notIn: selectedIds },
        status: { in: ['received', 'negotiating', 'requested'] },
      },
      data: { status: 'rejected' },
    });
    await this.prisma.partList.update({
      where: { id: partListId },
      data: { status: 'ordered' },
    });
    await this.snapshotPartList(partListId, 'Созданы заказы по Part List', userId);
    await this.coverageService.captureModelSpecSnapshot(partList.modelId, 'order_created', partListId);

    return { orderIds, partList: await this.findOne(partListId) };
  }

  async createOrdersFromPartList(partListId: string, userId?: string) {
    const partList = await this.prisma.partList.findUnique({
      where: { id: partListId },
      include: { lines: true, decision: true },
    });
    if (!partList) throw new NotFoundException('Part List не найден');
    if (!partList.decision) {
      throw new BadRequestException(
        'Сначала выберите одно КП на Part List и зафиксируйте решение КК/УЛ',
      );
    }
    const quotation = await this.prisma.quotation.findUnique({
      where: { id: partList.decision.selectedQuotationId },
      include: { items: true },
    });
    if (!quotation) throw new BadRequestException('КП победителя не найдено');
    if (!partList.lines.length) throw new BadRequestException('В Part List нет позиций');

    const contract = await this.prisma.contract.findUnique({ where: { partListId } });
    const existing = await this.prisma.purchaseOrder.findFirst({
      where: { partListId, quotationId: quotation.id, procurementStatus: { not: 'cancelled' } },
    });
    if (existing) {
      if (contract && existing.contractStatus !== contract.status) {
        await this.prisma.purchaseOrder.update({
          where: { id: existing.id },
          data: { contractStatus: contract.status },
        });
      }
      await ensurePrimaryDelivery(this.prisma, existing.id);
      return { orderIds: [existing.id], partList: await this.findOne(partListId) };
    }

    const sourceItemIds = partList.lines
      .filter((line) => line.sourceType === 'item' && line.sourceId)
      .map((line) => line.sourceId as string);
    const existingItems = sourceItemIds.length
      ? await this.prisma.item.findMany({ where: { id: { in: sourceItemIds } }, select: { id: true } })
      : [];
    const itemIdSet = new Set(existingItems.map((item) => item.id));
    const orderNumber = await this.nextOrderNumber();
    const now = new Date();
    const orderCurrency = (quotation.currency || 'RUB').trim().toUpperCase();
    const orderCurrencyRate = await this.currencyService.getRateForCurrency(orderCurrency);

    const order = await this.prisma.purchaseOrder.create({
      data: {
        orderNumber,
        orderDate: now,
        initiationDate: now,
        waveId: partList.waveId,
        quotationId: quotation.id,
        supplierId: quotation.supplierId,
        partListId,
        decisionId: partList.decision.id,
        procurementStatus: 'approval',
        externalCsStatus: 'not_started',
        contractStatus: contract?.status || 'not_started',
        productionStatus: 'not_started',
        logisticsStatus: 'awaiting_shipment',
        acceptanceStatus: 'not_arrived',
        paymentStatus: 'not_paid',
        currency: orderCurrency,
        currencyRate: orderCurrencyRate,
        notes: `Part List ${partList.number}`,
        statusHistory: {
          create: {
            track: 'main',
            status: 'approval',
            source: 'system',
            comment: `Заказ сформирован из Part List ${partList.number} по КП ${quotation.quotationNumber}`,
            changedById: userId || null,
          },
        },
      },
    });

    let totalItems = 0;
    let totalAmount = 0;
    let allPriced = true;
    for (const line of partList.lines) {
      const quoteItem =
        quotation.items.find((item) => item.partListLineId === line.id) ||
        quotation.items.find(
          (item) =>
            item.decimalNumber &&
            item.decimalNumber.trim().toLowerCase() === line.decimalNumber.trim().toLowerCase(),
        );
      const quantityOrdered = line.totalQuantity || line.quantity;
      const unitPrice = quoteItem?.unitCost ?? null;
      totalItems += quantityOrdered;
      if (unitPrice === null || unitPrice === undefined) {
        allPriced = false;
      } else {
        totalAmount += Number(unitPrice) * quantityOrdered;
      }
      await this.prisma.purchaseOrderItem.create({
        data: {
          purchaseOrderId: order.id,
          partListLineId: line.id,
          itemId: line.sourceType === 'item' && line.sourceId && itemIdSet.has(line.sourceId) ? line.sourceId : null,
          decimalNumber: line.decimalNumber,
          name: line.name,
          revision: line.revision,
          unitPrice,
          quantityOrdered,
          status: 'ordered',
        },
      });
    }

    await this.prisma.purchaseOrder.update({
      where: { id: order.id },
      data: {
        totalItems,
        totalAmount: allPriced && partList.lines.length > 0 ? totalAmount : null,
        currency: orderCurrency,
        quotationTotalDismissed: false,
      },
    });
    await ensurePrimaryDelivery(this.prisma, order.id);
    await this.prisma.quotation.update({
      where: { id: quotation.id },
      data: { status: 'accepted' },
    });
    await this.prisma.quotation.updateMany({
      where: {
        partListId,
        id: { not: quotation.id },
        status: { in: ['received', 'negotiating', 'requested'] },
      },
      data: { status: 'rejected' },
    });
    await this.prisma.partList.update({
      where: { id: partListId },
      data: { status: 'ordered', selectedQuotationId: quotation.id },
    });
    const orderSnapshot = await this.prisma.purchaseOrder.findUnique({
      where: { id: order.id },
      include: { items: { orderBy: { id: 'asc' } } },
    });
    if (orderSnapshot) {
      const { updatedAt, ...stableOrder } = orderSnapshot;
      await this.versions.ensureVersion(
        'purchase_order',
        order.id,
        stableOrder,
        `Заказ сформирован из Part List ${partList.number}`,
        userId,
      );
    }
    await this.snapshotPartList(partListId, 'Создан заказ в закупку по решению КК/УЛ', userId);
    await this.coverageService.captureModelSpecSnapshot(partList.modelId, 'order_created', partListId);
    return { orderIds: [order.id], partList: await this.findOne(partListId) };
  }

  async getSlaSettings() {
    return this.procurementSettings.getSlaSettings();
  }

  async updateSlaSettings(patch: Partial<ProcurementSlaSettings>) {
    return this.procurementSettings.updateSlaSettings(patch);
  }

  async exportPartList(id: string) {
    const partList = await this.findOne(id);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Part List');

    sheet.mergeCells('A1:M1');
    sheet.getCell('A1').value = `Part List ${partList.number}`;
    sheet.getCell('A1').font = { bold: true, size: 14 };
    sheet.getCell('A2').value = `Проект: ${partList.project.code} — ${partList.project.name}`;
    sheet.getCell('A3').value = `Модель: ${partList.model.code} — ${partList.model.name}`;
    sheet.getCell('A4').value = partList.wave
      ? `Волна №${partList.wave.waveNumber} · партия ${partList.batchSize} компл.`
      : `Партия: ${partList.batchSize} компл.`;

    const header = [
      '№',
      'ID элемента',
      'Наименование',
      'Ревизия',
      'Тип элемента',
      'Материал',
      'Покрытие',
      'Кол-во',
      'Коэффициент запаса',
      'Итого кол-во',
      'Комментарий',
      'Источник',
    ];
    const headerRow = sheet.addRow(header);
    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } } };
    });

    partList.lines.forEach((line, index) => {
      sheet.addRow([
        index + 1,
        line.decimalNumber,
        line.name,
        line.revision || '',
        line.itemType || '',
        line.material || '',
        line.finish || '',
        line.quantity,
        Number(line.safetyFactor ?? 1),
        line.totalQuantity ?? line.quantity,
        line.comment || '',
        line.sourcePath || '',
      ]);
    });

    sheet.columns.forEach((column, index) => {
      column.width = [6, 28, 40, 10, 22, 20, 22, 10, 18, 14, 30, 40][index] || 18;
    });

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return { buffer, fileName: `part-list-${partList.number}.xlsx` };
  }

  private async buildRfqWorkbook(partList: any): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Part List');
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    const header = [
      'id',
      'Part name',
      'Description',
      'Revision',
      'total q-ty',
      'Weight, kg',
      'Length, mm',
      'Width, mm',
      'Height, mm',
    ];
    const headerRow = sheet.addRow(header);
    headerRow.height = 22;
    headerRow.eachCell((cell, colIndex) => {
      cell.font = { bold: true, size: 11, color: { argb: 'FF000000' } };
      cell.alignment = { vertical: 'middle', horizontal: colIndex === 1 ? 'left' : 'center', wrapText: true };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: colIndex === 1 ? 'FFFFFFFF' : 'FFD9E2F3' },
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF000000' } },
        left: { style: 'thin', color: { argb: 'FF000000' } },
        bottom: { style: 'thin', color: { argb: 'FF000000' } },
        right: { style: 'thin', color: { argb: 'FF000000' } },
      };
    });

    const num = (value: unknown) => {
      if (value === null || value === undefined || value === '') return null;
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    };

    partList.lines.forEach((line: any, index: number) => {
      const row = sheet.addRow([
        index + 1,
        line.decimalNumber,
        line.name,
        line.revision || '',
        line.totalQuantity || line.quantity,
        num(line.unitMass),
        num(line.overallLength),
        num(line.overallWidth),
        num(line.overallHeight),
      ]);
      row.eachCell((cell, colIndex) => {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF000000' } },
          left: { style: 'thin', color: { argb: 'FF000000' } },
          bottom: { style: 'thin', color: { argb: 'FF000000' } },
          right: { style: 'thin', color: { argb: 'FF000000' } },
        };
        if (colIndex >= 5) {
          cell.alignment = { horizontal: 'right' };
          cell.numFmt = colIndex === 5 ? '0' : '0.###';
        }
      });
    });

    sheet.columns.forEach((column, index) => {
      column.width = [6, 42, 42, 10, 12, 12, 12, 12, 12][index] || 14;
    });

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private async writeGeneratedRequestFile(request: { id: string; number: string }, partList: any, version: number) {
    const buffer = await this.buildRfqWorkbook(partList);
    const dir = this.uploadDir();
    const fileName = `${randomUUID()}.xlsx`;
    fs.writeFileSync(path.join(dir, fileName), buffer);
    return this.prisma.procurementFile.create({
      data: {
        quoteRequestId: request.id,
        kind: 'rfq_generated',
        isActive: true,
        version,
        fileName,
        originalName: `${request.number}-v${version}.xlsx`,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        size: buffer.length,
        path: fileName,
      },
    });
  }

  async archiveAndCreateRequestDocument(requestId: string) {
    const request = await this.prisma.quoteRequest.findUnique({
      where: { id: requestId },
      include: {
        partList: {
          include: {
            project: { select: { id: true, name: true, code: true } },
            model: { select: { id: true, name: true, code: true, generation: { select: { id: true, code: true, name: true } } } },
            wave: { select: { id: true, waveNumber: true } },
            lines: {
              include: {
                specItem: { select: { items: { select: { id: true, unitMass: true } } } },
              },
              orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            },
          },
        },
      },
    });
    if (!request) throw new NotFoundException('Рассылка не найдена');

    const last = await this.prisma.procurementFile.findFirst({
      where: { quoteRequestId: request.id, kind: 'rfq_generated' },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    await this.prisma.procurementFile.updateMany({
      where: { quoteRequestId: request.id, kind: 'rfq_generated', isActive: true },
      data: { isActive: false },
    });
    const version = (last?.version || 0) + 1;
    const sourceMasses = await loadSourceItemMasses(this.prisma, request.partList.lines);
    const partListWithWeights = {
      ...request.partList,
      lines: request.partList.lines.map((line) => decoratePartListLine(line, sourceMasses)),
    };
    return this.writeGeneratedRequestFile({ id: request.id, number: request.number }, partListWithWeights, version);
  }

  async regenerateQuoteRequestDocument(requestId: string) {
    return this.archiveAndCreateRequestDocument(requestId);
  }

  private excelCellValue(value: any): string | number | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string' || typeof value === 'number') return value;
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'object') {
      if ('result' in value) return this.excelCellValue(value.result);
      if (Array.isArray(value.richText)) return value.richText.map((part: any) => part?.text || '').join('');
      if ('text' in value) return this.excelCellValue(value.text);
    }
    return String(value);
  }

  private async readGeneratedDocumentRows(file: { path: string }) {
    const fullPath = path.join(this.uploadDir(), file.path);
    if (!fs.existsSync(fullPath)) return [] as (string | number | null)[][];
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(fullPath);
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];
    const rows: (string | number | null)[][] = [];
    const columnCount = sheet.columnCount || 0;
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const values: (string | number | null)[] = [];
      const count = Math.max(columnCount, row.cellCount);
      for (let col = 1; col <= count; col++) {
        values.push(this.excelCellValue(row.getCell(col).value));
      }
      while (values.length > 0 && values[values.length - 1] === null) values.pop();
      rows.push(values);
    });
    return rows;
  }

  async getQuoteRequestDocumentVersions(requestId: string) {
    const request = await this.prisma.quoteRequest.findUnique({
      where: { id: requestId },
      select: { id: true, number: true },
    });
    if (!request) throw new NotFoundException('Рассылка не найдена');

    const files = await this.prisma.procurementFile.findMany({
      where: { quoteRequestId: request.id, kind: 'rfq_generated' },
      orderBy: { version: 'desc' },
    });
    const versions: {
      id: string;
      version: number;
      isActive: boolean;
      originalName: string;
      createdAt: Date;
      size: number;
      rows: (string | number | null)[][];
    }[] = [];
    for (const file of files) {
      versions.push({
        id: file.id,
        version: file.version,
        isActive: file.isActive,
        originalName: file.originalName,
        createdAt: file.createdAt,
        size: file.size,
        rows: await this.readGeneratedDocumentRows(file),
      });
    }
    return { requestId: request.id, number: request.number, versions };
  }

  private async syncRequestDocuments(partListId: string) {
    const requests = await this.prisma.quoteRequest.findMany({
      where: { partListId, status: { not: 'cancelled' } },
      select: { id: true },
    });
    for (const request of requests) {
      await this.archiveAndCreateRequestDocument(request.id);
    }
  }

  getCurrencyRates() {
    return this.currencyService.getRates();
  }

  updateCurrencyRates(input: Record<string, number>) {
    return this.currencyService.updateRates(input);
  }

  refreshCurrencyRates() {
    return this.currencyService.refreshRates();
  }

  private normalizeQuoteHeader(value: string) {
    return (value || '')
      .replace(/^\uFEFF/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  private decodeQuoteText(buffer: Buffer): string {
    const utf8 = buffer.toString('utf8');
    if (utf8.includes('\uFFFD')) {
      try {
        return new TextDecoder('windows-1251').decode(buffer);
      } catch {
        return utf8;
      }
    }
    return utf8.replace(/^\uFEFF/, '');
  }

  private parseQuoteCsv(text: string): string[][] {
    const firstLine = text.split(/\r?\n/)[0] || '';
    let commas = 0;
    let semicolons = 0;
    let inQuotesDetect = false;
    for (const ch of firstLine) {
      if (ch === '"') inQuotesDetect = !inQuotesDetect;
      else if (!inQuotesDetect && ch === ',') commas++;
      else if (!inQuotesDetect && ch === ';') semicolons++;
    }
    const delimiter = semicolons > commas ? ';' : ',';

    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  private quoteCellToString(value: unknown): string {
    if (value == null) return '';
    if (value instanceof Date) {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${pad(value.getDate())}.${pad(value.getMonth() + 1)}.${value.getFullYear()}`;
    }
    if (typeof value === 'string') return value.replace(/^\uFEFF/, '').trim();
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (typeof value === 'object') {
      const v = value as {
        text?: string;
        result?: unknown;
        richText?: { text: string }[];
        hyperlink?: string;
      };
      if (v.result != null) return this.quoteCellToString(v.result);
      if (v.text != null) return String(v.text).trim();
      if (v.richText) return v.richText.map((s) => s.text).join('').trim();
      if (v.hyperlink) return String(v.hyperlink).trim();
    }
    return '';
  }

  private async parseQuoteFile(buffer: Buffer, fileName: string) {
    let table: string[][] = [];
    let sourceSheet = fileName;
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
      table = this.parseQuoteCsv(this.decodeQuoteText(buffer));
    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer as any);
      const worksheet = workbook.worksheets[0];
      if (!worksheet) throw new BadRequestException('Файл не содержит листов');
      sourceSheet = worksheet.name || 'Лист 1';
      for (let r = 1; r <= worksheet.rowCount; r++) {
        const rowObj = worksheet.getRow(r);
        const cells: string[] = [];
        const maxCols = Math.max(1, rowObj.cellCount, worksheet.columnCount || 1);
        for (let c = 1; c <= maxCols; c++) {
          cells.push(this.quoteCellToString(rowObj.getCell(c).value));
        }
        table.push(cells);
      }
    }

    if (!table.length) throw new BadRequestException('Файл пустой');

    const keywords = [
      'цена',
      'стоимость',
      'количество',
      'кол-во',
      'наименование',
      'обозначение',
      'идентификатор',
      'ревизия',
      'сумма',
      'part',
      'name',
      'description',
      'revision',
      'qty',
      'quantity',
      'price',
      'unit',
      'total',
      'примечание',
    ];
    let headerRowIndex = 0;
    let bestScore = -1;
    for (let i = 0; i < Math.min(10, table.length); i++) {
      const normalized = (table[i] || []).map((cell) => this.normalizeQuoteHeader(cell));
      const score = normalized.filter((cell) => cell && keywords.some((key) => cell.includes(key))).length;
      if (score > bestScore) {
        bestScore = score;
        headerRowIndex = i;
      }
    }

    const headerRow = table[headerRowIndex] || [];
    const headers = headerRow
      .map((name, index) => ({ index, name: (name || '').replace(/^\uFEFF/, '').trim() }))
      .filter((header) => header.name.length > 0);

    if (headers.length === 0) throw new BadRequestException('Не удалось найти строку заголовков КП');

    return { sourceSheet, headerRowIndex, headers, table };
  }

  private autoMapQuoteColumns(headerRow: string[]) {
    const header = headerRow.map((cell) => this.normalizeQuoteHeader(cell));
    const used = new Set<number>();
    const find = (...keys: string[]): number | null => {
      for (const key of keys) {
        for (let i = 0; i < header.length; i++) {
          if (used.has(i) || !header[i]) continue;
          if (header[i].includes(key)) {
            used.add(i);
            return i;
          }
        }
      }
      return null;
    };

    return {
      decimalNumber: find('id элемента', 'идентификатор', 'обозначение', 'артикул', 'part number', 'part name', 'decimal', 'код', 'id'),
      name: find('наименование', 'описание', 'description', 'name', 'имя'),
      revision: find('ревизия', 'revision', 'rev'),
      quantity: find('количество', 'кол-во', 'кол-во', 'qty', 'quantity', 'total q-ty'),
      unitCost: find('цена за ед', 'цена', 'стоимость за ед', 'unit price', 'unit cost', 'price'),
      extendedTotal: find('сумма', 'итого', 'total', 'стоимость', 'amount'),
      remarks: find('примечание', 'комментарий', 'notes', 'remark'),
    } as Record<string, number | null>;
  }

  private normalizeQuoteMapping(input: Record<string, number | string | null> | string | undefined, auto: Record<string, number | null>) {
    if (!input) return auto;
    let parsed: Record<string, number | string | null> = {};
    if (typeof input === 'string') {
      try {
        parsed = JSON.parse(input);
      } catch {
        throw new BadRequestException('Некорректный формат сопоставления полей КП');
      }
    } else {
      parsed = input;
    }
    const result: Record<string, number | null> = {};
    for (const field of QUOTE_IMPORT_FIELDS) {
      const raw = parsed[field.key];
      if (raw === undefined) {
        result[field.key] = auto[field.key] ?? null;
      } else if (raw === null || raw === '') {
        result[field.key] = null;
      } else {
        const index = Number(raw);
        result[field.key] = Number.isInteger(index) && index >= 0 ? index : null;
      }
    }
    return result;
  }

  private quoteNumber(text: string): number | null {
    const cleaned = (text || '').replace(/[\s\u00A0]/g, '').replace(',', '.');
    if (!cleaned) return null;
    const value = Number(cleaned);
    return Number.isFinite(value) ? value : null;
  }

  async previewQuotationFile(buffer: Buffer, fileName: string) {
    const parsed = await this.parseQuoteFile(buffer, fileName);
    const headerRow = parsed.table[parsed.headerRowIndex] || [];
    const mapping = this.autoMapQuoteColumns(headerRow);
    const dataRows: string[][] = [];
    for (let i = parsed.headerRowIndex + 1; i < parsed.table.length; i++) {
      const row = parsed.table[i] || [];
      if (row.every((cell) => !cell || !String(cell).trim())) continue;
      dataRows.push(row);
    }
    const previewRows = dataRows.slice(0, 5).map((row) => {
      const result: Record<string, string> = {};
      for (const field of QUOTE_IMPORT_FIELDS) {
        const col = mapping[field.key];
        result[field.key] = col !== null && col !== undefined && col >= 0 && col < row.length ? row[col] ?? '' : '';
      }
      return result;
    });
    return {
      sourceSheet: parsed.sourceSheet,
      columns: parsed.headers,
      mapping,
      fields: QUOTE_IMPORT_FIELDS,
      previewRows,
      rawPreviewRows: dataRows.slice(0, 5),
      totalRows: dataRows.length,
    };
  }

  async importQuotationItems(
    quotationId: string,
    file: Express.Multer.File,
    mappingInput?: string | Record<string, number | string | null>,
    skipUnmatched = true,
  ) {
    if (!file) throw new BadRequestException('Файл КП не загружен');
    const quotation = await this.prisma.quotation.findUnique({
      where: { id: quotationId },
      include: { partList: { include: { lines: true } } },
    });
    if (!quotation) throw new NotFoundException('КП не найдено');
    const ordersCount = await this.prisma.purchaseOrder.count({
      where: { quotationId, procurementStatus: { not: 'cancelled' } },
    });
    if (['accepted', 'rejected'].includes(quotation.status) || ordersCount > 0) {
      throw new BadRequestException('КП заблокировано: принято/отклонено или по нему создан заказ');
    }

    const parsed = await this.parseQuoteFile(file.buffer, file.originalname || 'quote.xlsx');
    const headerRow = parsed.table[parsed.headerRowIndex] || [];
    const mapping = this.normalizeQuoteMapping(mappingInput, this.autoMapQuoteColumns(headerRow));
    const lines = quotation.partList?.lines || [];

    const items: any[] = [];
    let skipped = 0;
    let totalRows = 0;

    for (let i = parsed.headerRowIndex + 1; i < parsed.table.length; i++) {
      const row = parsed.table[i] || [];
      if (row.every((cell) => !cell || !String(cell).trim())) continue;
      totalRows++;

      const get = (key: string) => {
        const col = mapping[key];
        if (col === null || col === undefined || col < 0 || col >= row.length) return '';
        return (row[col] || '').trim();
      };

      const decimalNumber = get('decimalNumber');
      const rawName = get('name');
      if (!decimalNumber && !rawName) {
        skipped++;
        continue;
      }

      const revision = get('revision');
      const quantityRaw = this.quoteNumber(get('quantity'));
      const unitCost = this.quoteNumber(get('unitCost'));
      const extendedRaw = this.quoteNumber(get('extendedTotal'));
      const remarks = get('remarks');

      const decimalLower = decimalNumber.toLowerCase();
      const nameLower = rawName.toLowerCase();
      let matchedLine = lines.find(
        (line) => decimalLower && line.decimalNumber.trim().toLowerCase() === decimalLower,
      );
      if (!matchedLine && nameLower) {
        matchedLine = lines.find((line) => line.name.trim().toLowerCase() === nameLower);
      }
      if (!matchedLine && decimalLower) {
        matchedLine = lines.find((line) => (line.name || '').toLowerCase().includes(decimalLower));
      }

      if (!matchedLine && skipUnmatched) {
        skipped++;
        continue;
      }

      let quantity = quantityRaw !== null && quantityRaw > 0 ? Math.max(1, Math.round(quantityRaw)) : null;
      if (quantity === null) {
        quantity = matchedLine ? matchedLine.totalQuantity || matchedLine.quantity : 1;
      }

      let extendedTotal = extendedRaw;
      let cost = unitCost;
      if (extendedTotal === null && cost !== null) {
        extendedTotal = Number((cost * quantity).toFixed(2));
      }
      if (cost === null && extendedTotal !== null && quantity > 0) {
        cost = Number((extendedTotal / quantity).toFixed(2));
      }

      items.push({
        itemId: matchedLine?.sourceType === 'item' && matchedLine.sourceId ? matchedLine.sourceId : null,
        partListLineId: matchedLine?.id || null,
        decimalNumber: decimalNumber || matchedLine?.decimalNumber || null,
        revision: revision || null,
        name: rawName || matchedLine?.name || decimalNumber || 'Позиция КП',
        quantity,
        unitCost: cost,
        extendedTotal,
        remarks: remarks || null,
      });
    }

    if (!items.length) {
      throw new BadRequestException('В файле не найдено строк для импорта в КП');
    }

    const totalAmount = items.reduce((sum, item) => {
      if (item.extendedTotal !== null && item.extendedTotal !== undefined) return sum + Number(item.extendedTotal);
      if (item.unitCost !== null && item.unitCost !== undefined) return sum + Number(item.unitCost) * item.quantity;
      return sum;
    }, 0);

    await this.prisma.$transaction(async (tx) => {
      await tx.quotationItem.deleteMany({ where: { quotationId } });
      await tx.quotationItem.createMany({
        data: items.map((item) => ({ ...item, quotationId })),
      });
      await tx.quotation.update({ where: { id: quotationId }, data: { totalAmount } });
    });

    const record = await this.saveFile({ quotationId, kind: 'quotation' }, file);
    if (!quotation.filePath) {
      await this.prisma.quotation.update({
        where: { id: quotationId },
        data: { filePath: record.originalName },
      });
    }
    await this.markQuotationReceived(quotationId);

    return {
      quotationId,
      imported: items.length,
      skipped,
      totalRows,
      totalAmount,
      mapping,
    };
  }

  async saveFile(
    link: { partListId?: string; quoteRequestId?: string; quotationId?: string; purchaseOrderId?: string; kind: string },
    file: Express.Multer.File,
    userId?: string,
  ) {
    if (!file) throw new BadRequestException('Файл не загружен');
    const dir = this.uploadDir();
    const ext = path.extname(file.originalname || '');
    const fileName = `${randomUUID()}${ext}`;
    fs.writeFileSync(path.join(dir, fileName), file.buffer);

    return this.prisma.procurementFile.create({
      data: {
        ...link,
        fileName,
        originalName: file.originalname || fileName,
        mimeType: file.mimetype || 'application/octet-stream',
        size: file.size ?? file.buffer.length,
        path: fileName,
        uploadedById: userId || null,
      },
    });
  }

  async attachPartListFile(partListId: string, file: Express.Multer.File, kind: string, userId?: string) {
    const partList = await this.prisma.partList.findUnique({ where: { id: partListId } });
    if (!partList) throw new NotFoundException('Part List не найден');
    return this.saveFile({ partListId, kind: kind || 'part_list' }, file, userId);
  }

  async attachQuoteRequestFile(requestId: string, file: Express.Multer.File, kind: string, userId?: string) {
    const request = await this.prisma.quoteRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new NotFoundException('Рассылка не найдена');
    return this.saveFile({ quoteRequestId: requestId, kind: kind || 'rfq' }, file, userId);
  }

  async attachQuotationFile(quotationId: string, file: Express.Multer.File, kind: string, userId?: string) {
    const quotation = await this.prisma.quotation.findUnique({ where: { id: quotationId } });
    if (!quotation) throw new NotFoundException('КП не найдено');
    const record = await this.saveFile({ quotationId, kind: kind || 'quotation' }, file, userId);
    if (!quotation.filePath) {
      await this.prisma.quotation.update({
        where: { id: quotationId },
        data: { filePath: record.originalName },
      });
    }
    await this.markQuotationReceived(quotationId);
    return record;
  }

  async markQuotationReceived(quotationId: string) {
    const quotation = await this.prisma.quotation.findUnique({ where: { id: quotationId } });
    if (!quotation) return;

    let requestId = quotation.quoteRequestId;
    let recipient = requestId
      ? await this.prisma.quoteRequestRecipient.findFirst({
          where: { requestId, supplierId: quotation.supplierId },
        })
      : null;

    if (!recipient && quotation.partListId) {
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
          if (quotation.quoteRequestId !== request.id) {
            await this.prisma.quotation.update({
              where: { id: quotation.id },
              data: { quoteRequestId: request.id },
            });
          }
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
        await this.prisma.quoteRequest.update({ where: { id: requestId }, data: { status: 'completed' } });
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

  async getFile(id: string) {
    const file = await this.prisma.procurementFile.findUnique({ where: { id } });
    if (!file) throw new NotFoundException('Файл не найден');
    const fullPath = path.join(this.uploadDir(), file.path);
    if (!fs.existsSync(fullPath)) throw new NotFoundException('Файл не найден на диске');
    return { file, fullPath };
  }

  async removeFile(id: string) {
    const file = await this.prisma.procurementFile.findUnique({ where: { id } });
    if (!file) throw new NotFoundException('Файл не найден');
    const fullPath = path.join(this.uploadDir(), file.path);
    try {
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } catch {
      // ignore disk cleanup errors
    }
    return this.prisma.procurementFile.delete({ where: { id } });
  }
}
