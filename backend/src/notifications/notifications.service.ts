import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateNotificationDto } from './dto/notifications.dto';

const CLOSED_ORDER_STATUSES = ['arrived', 'in_stock', 'cancelled'];
const RFQ_RESPONSE_WAIT_DAYS = 7;

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  async findAll(userId?: string) {
    if (userId) {
      await this.ensureAlerts(userId);
    }
    const where = userId ? { userId } : {};
    return this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
    });
    if (!notification) {
      throw new NotFoundException('Уведомление не найдено');
    }
    return notification;
  }

  async create(data: CreateNotificationDto & { userId: string }) {
    return this.prisma.notification.create({ data });
  }

  async markAsRead(id: string) {
    await this.findOne(id);
    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.notification.delete({ where: { id } });
  }

  async refreshAlerts(userId: string) {
    await this.ensureAlerts(userId);
    return this.findAll(userId);
  }

  private async createOnce(data: {
    userId: string;
    type: string;
    priority?: string;
    title: string;
    message: string;
    entityType?: string;
    entityId?: string;
    dedupeKey: string;
  }) {
    const existing = await this.prisma.notification.findUnique({ where: { dedupeKey: data.dedupeKey } });
    if (existing) return null;
    try {
      return await this.prisma.notification.create({ data });
    } catch {
      return null;
    }
  }

  private expectedOrderDate(order: any): Date | null {
    if (order.planDeliveryDate) {
      const date = new Date(order.planDeliveryDate);
      if (!Number.isNaN(date.getTime())) return date;
    }
    const days = order.quotation?.deliveryDays ?? order.supplier?.leadTimeDays ?? null;
    if (order.orderDate && days !== null && days !== undefined) {
      const date = new Date(order.orderDate);
      if (!Number.isNaN(date.getTime())) {
        date.setDate(date.getDate() + Number(days));
        return date;
      }
    }
    return null;
  }

  async ensureAlerts(userId: string) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const openOrders = await this.prisma.purchaseOrder.findMany({
      where: {
        procurementStatus: { notIn: CLOSED_ORDER_STATUSES },
        factDeliveryDate: null,
      },
      include: {
        supplier: { select: { id: true, name: true, leadTimeDays: true } },
        quotation: { select: { deliveryDays: true } },
      },
    });
    for (const order of openOrders) {
      const expected = this.expectedOrderDate(order);
      if (!expected || expected.getTime() >= today.getTime()) continue;
      const overdueDays = Math.max(1, Math.round((today.getTime() - expected.getTime()) / 86400000));
      const expectedText = expected.toLocaleDateString('ru-RU');
      await this.createOnce({
        userId,
        type: 'order_overdue',
        priority: 'high',
        title: `Просрочен заказ ${order.orderNumber}`,
        message: `Ожидаемая дата поставки ${expectedText} прошла ${overdueDays} дн. назад${
          order.supplier?.name ? `, производитель: ${order.supplier.name}` : ''
        }.`,
        entityType: 'purchase_order',
        entityId: order.id,
        dedupeKey: `order_overdue:${order.id}:${userId}`,
      });
    }

    const pendingRecipients = await this.prisma.quoteRequestRecipient.findMany({
      where: { status: 'sent' },
      include: {
        supplier: { select: { id: true, name: true } },
        request: {
          select: { id: true, number: true, deadline: true, sentAt: true, partListId: true },
        },
      },
    });
    for (const recipient of pendingRecipients) {
      const sentAt = recipient.sentAt || recipient.request?.sentAt;
      const deadlinePassed = recipient.request?.deadline
        ? new Date(recipient.request.deadline).getTime() < today.getTime()
        : false;
      const waitingDays = sentAt ? Math.floor((now.getTime() - new Date(sentAt).getTime()) / 86400000) : 0;
      if (!deadlinePassed && waitingDays < RFQ_RESPONSE_WAIT_DAYS) continue;
      await this.createOnce({
        userId,
        type: 'rfq_response_overdue',
        priority: deadlinePassed ? 'high' : 'medium',
        title: `Нет ответа производителя по рассылке ${recipient.request?.number || ''}`.trim(),
        message: `Производитель «${recipient.supplier?.name || '—'}» не ответил (ожидание ${waitingDays} дн.)${
          deadlinePassed && recipient.request?.deadline
            ? `, срок ответа истёк ${new Date(recipient.request.deadline).toLocaleDateString('ru-RU')}`
            : ''
        }.`,
        entityType: 'quote_request_recipient',
        entityId: recipient.id,
        dedupeKey: `rfq_overdue:${recipient.id}:${userId}`,
      });
    }

    const recentSpecImports = await this.prisma.modelSpecImport.findMany({
      where: {
        importedAt: { gte: new Date(now.getTime() - 14 * 86400000) },
        model: { project: { responsibleUserId: userId } },
      },
      include: { model: { select: { id: true, name: true } } },
      orderBy: { importedAt: 'desc' },
      take: 20,
    });
    for (const item of recentSpecImports) {
      const stats: any = item.stats && typeof item.stats === 'object' ? item.stats : {};
      const added = Number(stats.added || 0);
      const changed = Number(stats.changed || 0);
      const removed = Number(stats.removed || 0);
      if (added + changed + removed <= 0) continue;
      await this.createOnce({
        userId,
        type: 'spec_changed',
        priority: 'high',
        title: 'Изменения в спецификации модели',
        message: `Модель «${item.model.name}»: добавлено ${added}, изменено ${changed}, удалено ${removed}. Файл: ${item.fileName || '—'}`,
        entityType: 'model',
        entityId: item.model.id,
        dedupeKey: `spec_changed:${item.id}:${userId}`,
      });
    }
  }
}
