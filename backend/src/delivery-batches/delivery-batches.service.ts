import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AgentBatchesService } from '../purchase-orders/agent-batches.module';
import { ensurePrimaryDelivery } from '../common/deliveries';
import { decorateDeliveryBatch } from '../common/weights';
import {
  AddBatchItemDto,
  AddBatchOrderItemsDto,
  CreateDeliveryDto,
  SplitDeliveryBatchDto,
  UpdateBatchItemDto,
  UpdateDeliveryDto,
} from './dto/delivery-batches.dto';

const batchInclude = {
  delivery: { select: { id: true, deliveryNumber: true, agent: { select: { id: true, name: true } } } },
  purchaseOrder: {
    include: {
      supplier: { select: { id: true, name: true } },
      partList: {
        select: {
          id: true,
          number: true,
          project: { select: { id: true, name: true, code: true } },
        },
      },
      wave: {
        include: {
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
      items: {
        include: {
          item: { select: { id: true, decimalNumber: true, name: true } },
          batchItems: { select: { id: true, batchId: true, quantityExpected: true } },
        },
        orderBy: { id: 'asc' as const },
      },
    },
  },
  items: {
    include: {
      item: { select: { id: true, decimalNumber: true, name: true, unitMass: true } },
      purchaseOrderItem: {
        select: {
          id: true,
          decimalNumber: true,
          name: true,
          quantityOrdered: true,
          itemId: true,
          item: { select: { id: true, unitMass: true } },
          partListLine: {
            select: {
              specItem: {
                select: { items: { select: { id: true, unitMass: true } } },
              },
            },
          },
        },
      },
    },
    orderBy: { id: 'asc' as const },
  },
  agentBatch: { select: { id: true, number: true, status: true } },
  agent: { select: { id: true, name: true } },
};

const deliveryInclude = {
  agent: { select: { id: true, name: true } },
  purchaseOrder: {
    include: {
      supplier: { select: { id: true, name: true } },
      agent: { select: { id: true, name: true } },
      partList: {
        select: {
          id: true,
          number: true,
          project: { select: { id: true, name: true, code: true } },
        },
      },
      wave: {
        include: {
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
      items: {
        include: {
          item: { select: { id: true, decimalNumber: true, name: true } },
          batchItems: { select: { id: true, batchId: true, quantityExpected: true } },
        },
        orderBy: { id: 'asc' as const },
      },
    },
  },
  batches: {
    include: {
      items: {
        include: {
          item: { select: { id: true, decimalNumber: true, name: true, unitMass: true } },
          purchaseOrderItem: {
            select: {
              id: true,
              decimalNumber: true,
              name: true,
              quantityOrdered: true,
              itemId: true,
              item: { select: { id: true, unitMass: true } },
              partListLine: {
                select: {
                  specItem: {
                    select: { items: { select: { id: true, unitMass: true } } },
                  },
                },
              },
            },
          },
        },
        orderBy: { id: 'asc' as const },
      },
      agentBatch: { select: { id: true, number: true, status: true } },
      agent: { select: { id: true, name: true } },
    },
    orderBy: { batchNumber: 'asc' as const },
  },
};

@Injectable()
export class DeliveryBatchesService {
  constructor(
    private prisma: PrismaService,
    private agentBatches: AgentBatchesService,
  ) {}

  async findAllDeliveries() {
    const deliveries = await this.prisma.delivery.findMany({
      include: deliveryInclude,
      orderBy: [{ createdAt: 'desc' }],
    });
    return deliveries.map((delivery) => ({
      ...delivery,
      batches: (delivery.batches || []).map((batch) => decorateDeliveryBatch(batch)),
    }));
  }

  async findDelivery(id: string) {
    const delivery = await this.prisma.delivery.findUnique({ where: { id }, include: deliveryInclude });
    if (!delivery) throw new NotFoundException('Поставка не найдена');
    return {
      ...delivery,
      batches: (delivery.batches || []).map((batch) => decorateDeliveryBatch(batch)),
    };
  }

  async createDelivery(data: CreateDeliveryDto) {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: data.purchaseOrderId },
      select: { id: true, agentId: true },
    });
    if (!order) throw new NotFoundException('Заказ не найден');
    const max = await this.prisma.delivery.aggregate({
      where: { purchaseOrderId: data.purchaseOrderId },
      _max: { deliveryNumber: true },
    });
    const delivery = await this.prisma.delivery.create({
      data: {
        purchaseOrderId: data.purchaseOrderId,
        deliveryNumber: (max._max.deliveryNumber || 0) + 1,
        agentId: data.agentId || order.agentId || null,
        notes: data.notes?.trim() || null,
      },
    });
    return this.findDelivery(delivery.id);
  }

  async updateDelivery(id: string, data: UpdateDeliveryDto) {
    const delivery = await this.prisma.delivery.findUnique({ where: { id } });
    if (!delivery) throw new NotFoundException('Поставка не найдена');
    await this.prisma.delivery.update({
      where: { id },
      data: {
        ...(data.agentId !== undefined ? { agentId: data.agentId || null } : {}),
        ...(data.notes !== undefined ? { notes: data.notes?.trim() || null } : {}),
      },
    });
    return this.findDelivery(id);
  }

  async removeDelivery(id: string) {
    const delivery = await this.prisma.delivery.findUnique({
      where: { id },
      include: { batches: { select: { id: true, agentBatchId: true } } },
    });
    if (!delivery) throw new NotFoundException('Поставка не найдена');
    const affectedAgentBatches = new Set(
      delivery.batches.map((batch) => batch.agentBatchId).filter(Boolean) as string[],
    );
    const deleted = await this.prisma.delivery.delete({ where: { id } });
    for (const agentBatchId of affectedAgentBatches) {
      await this.syncAgentBatchItems(agentBatchId, true);
    }
    return deleted;
  }

  async splitBatch(batchId: string, dto: SplitDeliveryBatchDto) {
    const source = await this.prisma.deliveryBatch.findUnique({
      where: { id: batchId },
      include: { items: true },
    });
    if (!source) throw new NotFoundException('Партия не найдена');
    const requested = new Map<string, number>();
    for (const move of dto.items || []) {
      if (!move.quantity || move.quantity <= 0) continue;
      requested.set(move.batchItemId, (requested.get(move.batchItemId) || 0) + move.quantity);
    }
    if (!requested.size) throw new BadRequestException('Укажите количество для переноса в новую партию');
    const sourceItems = new Map(source.items.map((item) => [item.id, item]));
    for (const [batchItemId, quantity] of requested) {
      const item = sourceItems.get(batchItemId);
      if (!item) throw new BadRequestException('Элемент не принадлежит выбранной партии');
      if (quantity > item.quantityExpected) {
        throw new BadRequestException(
          `Нельзя перенести ${quantity} шт. позиции «${item.name || item.decimalNumber || ''}»: в партии только ${item.quantityExpected}`,
        );
      }
    }

    const max = await this.prisma.deliveryBatch.aggregate({
      where: { purchaseOrderId: source.purchaseOrderId },
      _max: { batchNumber: true },
    });
    const newBatchId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.deliveryBatch.create({
        data: {
          purchaseOrderId: source.purchaseOrderId,
          deliveryId: source.deliveryId,
          agentId: source.agentId,
          batchNumber: (max._max.batchNumber || 0) + 1,
          batchDate: new Date(),
          status: 'not_shipped',
          totalItems: requested.size,
          manualWeight: null,
        },
      });
      for (const [batchItemId, quantity] of requested) {
        const item = sourceItems.get(batchItemId)!;
        await tx.batchItem.create({
          data: {
            batchId: created.id,
            itemId: item.itemId,
            purchaseOrderItemId: item.purchaseOrderItemId,
            decimalNumber: item.decimalNumber,
            name: item.name,
            quantityExpected: quantity,
            quantityReceived: 0,
            status: 'pending',
            notes: item.notes,
          },
        });
        if (item.quantityExpected === quantity) {
          await tx.batchItem.delete({ where: { id: item.id } });
        } else {
          await tx.batchItem.update({
            where: { id: item.id },
            data: { quantityExpected: item.quantityExpected - quantity },
          });
        }
      }
      await tx.deliveryBatch.update({ where: { id: batchId }, data: { manualWeight: null } });
      return created.id;
    });
    await this.updateBatchCounters(batchId);
    await this.updateBatchCounters(newBatchId);
    if (source.agentBatchId) await this.syncAgentBatchItems(source.agentBatchId);
    return this.findOne(newBatchId);
  }

  async findAll(purchaseOrderId?: string) {
    const where = purchaseOrderId ? { purchaseOrderId } : {};

    const batches = await this.prisma.deliveryBatch.findMany({
      where,
      include: batchInclude,
      orderBy: [{ purchaseOrderId: 'asc' }, { batchNumber: 'asc' }],
    });
    return batches.map((batch) => decorateDeliveryBatch(batch));
  }

  async findOne(id: string) {
    const batch = await this.prisma.deliveryBatch.findUnique({
      where: { id },
      include: batchInclude,
    });

    if (!batch) {
      throw new NotFoundException('Батч не найден');
    }

    return decorateDeliveryBatch(batch);
  }

  async create(data: {
    purchaseOrderId: string;
    deliveryId?: string;
    agentId?: string;
    batchNumber: number;
    batchDate?: string | Date;
    status?: string;
    trackingNumber?: string;
    manualWeight?: number | null;
    totalItems?: number;
    notes?: string;
  }) {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: data.purchaseOrderId },
      select: { agentId: true },
    });
    if (!order) throw new NotFoundException('Заказ не найден');
    let deliveryId = data.deliveryId || null;
    if (deliveryId) {
      const delivery = await this.prisma.delivery.findUnique({ where: { id: deliveryId } });
      if (!delivery || delivery.purchaseOrderId !== data.purchaseOrderId) {
        throw new BadRequestException('Поставка не относится к выбранному заказу');
      }
    } else {
      const primary = await ensurePrimaryDelivery(this.prisma, data.purchaseOrderId, {
        createDefaultBatch: false,
      });
      deliveryId = primary?.id || null;
    }
    const created = await this.prisma.deliveryBatch.create({
      data: {
        ...data,
        deliveryId,
        agentId: data.agentId || order.agentId || null,
      },
      include: batchInclude,
    });
    return decorateDeliveryBatch(created);
  }

  async update(
    id: string,
    data: Partial<{
      agentId: string | null;
      batchDate: string | Date;
      status: string;
      trackingNumber: string;
      manualWeight: number | null;
      totalItems: number;
      receivedItems: number;
      notes: string;
    }>,
  ) {
    const batch = await this.prisma.deliveryBatch.findUnique({ where: { id } });
    if (!batch) {
      throw new NotFoundException('Батч не найден');
    }
    if (data.agentId !== undefined && batch.agentBatchId && data.agentId) {
      const agentBatch = await this.prisma.agentBatch.findUnique({
        where: { id: batch.agentBatchId },
        select: { agentId: true, number: true },
      });
      if (agentBatch && agentBatch.agentId !== data.agentId) {
        throw new BadRequestException(
          `Поставка входит в партию агента ${agentBatch.number}: нельзя сменить агента поставки`,
        );
      }
    }

    await this.prisma.deliveryBatch.update({
      where: { id },
      data: {
        ...data,
        ...(data.manualWeight !== undefined ? { manualWeight: data.manualWeight } : {}),
      },
    });
    if (data.status === 'received' && batch.agentBatchId) {
      await this.agentBatches.checkArrivalAndSync(batch.agentBatchId);
    }
    return this.findOne(id);
  }

  async remove(id: string) {
    const batch = await this.prisma.deliveryBatch.findUnique({ where: { id } });
    if (!batch) {
      throw new NotFoundException('Батч не найден');
    }
    const agentBatchId = batch.agentBatchId;
    const deleted = await this.prisma.deliveryBatch.delete({ where: { id } });
    if (agentBatchId) await this.syncAgentBatchItems(agentBatchId, true);
    return deleted;
  }

  private async syncAgentBatchItems(agentBatchId: string, clearIfEmpty = false) {
    const batch = await this.prisma.agentBatch.findUnique({
      where: { id: agentBatchId },
      include: { deliveryBatches: { include: { items: true } } },
    });
    if (!batch) return;
    if (batch.deliveryBatches.length === 0) {
      if (clearIfEmpty) {
        await this.prisma.agentBatchItem.deleteMany({ where: { agentBatchId } });
      }
      return;
    }

    const totals = new Map<string, number>();
    for (const delivery of batch.deliveryBatches) {
      for (const item of delivery.items) {
        if (!item.purchaseOrderItemId) continue;
        const quantity = item.quantityExpected || 0;
        if (quantity <= 0) continue;
        totals.set(item.purchaseOrderItemId, (totals.get(item.purchaseOrderItemId) || 0) + quantity);
      }
    }

    const existing = await this.prisma.agentBatchItem.findMany({ where: { agentBatchId } });
    for (const row of existing) {
      if (!totals.has(row.purchaseOrderItemId)) {
        await this.prisma.agentBatchItem.delete({ where: { id: row.id } });
      }
    }
    for (const [purchaseOrderItemId, quantity] of totals) {
      await this.prisma.agentBatchItem.upsert({
        where: {
          agentBatchId_purchaseOrderItemId: { agentBatchId, purchaseOrderItemId },
        },
        create: { agentBatchId, purchaseOrderItemId, quantity },
        update: { quantity },
      });
    }
  }

  async addBatchItem(batchId: string, data: AddBatchItemDto) {
    const batch = await this.prisma.deliveryBatch.findUnique({
      where: { id: batchId },
      include: { purchaseOrder: { include: { items: true } } },
    });
    if (!batch) {
      throw new NotFoundException('Батч не найден');
    }

    let purchaseOrderItem = null as (typeof batch.purchaseOrder.items)[number] | null;
    if (data.purchaseOrderItemId) {
      purchaseOrderItem = batch.purchaseOrder.items.find((item) => item.id === data.purchaseOrderItemId) || null;
      if (!purchaseOrderItem) {
        throw new BadRequestException('Позиция заказа не найдена в этом заказе');
      }
    } else if (data.itemId) {
      purchaseOrderItem =
        batch.purchaseOrder.items.find((item) => item.itemId === data.itemId) || null;
    }

    let itemId = data.itemId || purchaseOrderItem?.itemId || null;
    let decimalNumber = data.decimalNumber || purchaseOrderItem?.decimalNumber || null;
    let name = data.name || purchaseOrderItem?.name || null;

    if (!decimalNumber && !name && itemId) {
      const item = await this.prisma.item.findUnique({
        where: { id: itemId },
        select: { id: true, decimalNumber: true, name: true },
      });
      if (item) {
        decimalNumber = item.decimalNumber;
        name = item.name;
      }
    }

    if (!purchaseOrderItem && !itemId && !decimalNumber && !name) {
      throw new BadRequestException('Укажите позицию заказа или элемент для состава партии');
    }

    if (purchaseOrderItem) {
      const allocated = await this.prisma.batchItem.aggregate({
        where: { purchaseOrderItemId: purchaseOrderItem.id },
        _sum: { quantityExpected: true },
      });
      const available = purchaseOrderItem.quantityOrdered - (allocated._sum.quantityExpected || 0);
      if (data.quantityExpected > available) {
        throw new BadRequestException(
          `«${purchaseOrderItem.name || purchaseOrderItem.decimalNumber || ''}»: доступный свободный остаток ${Math.max(0, available)} шт. (заказано ${purchaseOrderItem.quantityOrdered}, распределено ${allocated._sum.quantityExpected || 0})`,
        );
      }
    }

    const batchItem = await this.prisma.batchItem.create({
      data: {
        batchId,
        itemId,
        purchaseOrderItemId: purchaseOrderItem?.id || data.purchaseOrderItemId || null,
        decimalNumber,
        name,
        quantityExpected: data.quantityExpected,
        quantityReceived: data.quantityReceived ?? 0,
        status: data.status || 'pending',
        receivedDate: data.receivedDate ? new Date(data.receivedDate) : null,
        notes: data.notes || null,
      },
      include: { item: true, purchaseOrderItem: true },
    });

    await this.updateBatchCounters(batchId);
    await this.syncOrderProgress(batch.purchaseOrderId);
    if (batch.agentBatchId) await this.syncAgentBatchItems(batch.agentBatchId);

    return batchItem;
  }

  async addOrderItemsToBatch(batchId: string, data: AddBatchOrderItemsDto) {
    const batch = await this.prisma.deliveryBatch.findUnique({
      where: { id: batchId },
      include: { purchaseOrder: { include: { items: true } }, items: true },
    });
    if (!batch) throw new NotFoundException('Батч не найден');
    const orderItems = new Map(batch.purchaseOrder.items.map((item) => [item.id, item]));
    const prepared: Array<{
      orderItem: (typeof batch.purchaseOrder.items)[number];
      existing?: (typeof batch.items)[number];
      currentQty: number;
      quantity: number;
    }> = [];

    for (const input of data.items || []) {
      if (!input.quantityExpected || input.quantityExpected <= 0) continue;
      const orderItem = orderItems.get(input.purchaseOrderItemId);
      if (!orderItem) throw new BadRequestException('Позиция заказа не найдена в этом заказе');
      const allocatedOther = await this.prisma.batchItem.aggregate({
        where: { purchaseOrderItemId: orderItem.id, batchId: { not: batchId } },
        _sum: { quantityExpected: true },
      });
      const existingItems = batch.items.filter((item) => item.purchaseOrderItemId === orderItem.id);
      const currentQty = existingItems.reduce((sum, item) => sum + item.quantityExpected, 0);
      const otherQty = allocatedOther._sum.quantityExpected || 0;
      const available = Math.max(0, orderItem.quantityOrdered - otherQty - currentQty);
      if (input.quantityExpected > available) {
        throw new BadRequestException(
          `«${orderItem.name || orderItem.decimalNumber || ''}»: доступно не более ${available} шт. (заказано ${orderItem.quantityOrdered}, в других партиях ${otherQty}, в этой партии ${currentQty})`,
        );
      }
      prepared.push({
        orderItem,
        existing: existingItems[0],
        currentQty,
        quantity: input.quantityExpected,
      });
    }

    if (!prepared.length) {
      throw new BadRequestException('Укажите количество хотя бы для одной позиции');
    }

    await this.prisma.$transaction(async (tx) => {
      for (const row of prepared) {
        if (row.existing) {
          await tx.batchItem.update({
            where: { id: row.existing.id },
            data: { quantityExpected: row.currentQty + row.quantity },
          });
        } else {
          await tx.batchItem.create({
            data: {
              batchId,
              itemId: row.orderItem.itemId,
              purchaseOrderItemId: row.orderItem.id,
              decimalNumber: row.orderItem.decimalNumber,
              name: row.orderItem.name,
              quantityExpected: row.quantity,
              quantityReceived: 0,
              status: 'pending',
            },
          });
        }
      }
    });

    await this.updateBatchCounters(batchId);
    await this.syncOrderProgress(batch.purchaseOrderId);
    if (batch.agentBatchId) await this.syncAgentBatchItems(batch.agentBatchId);
    return this.findOne(batchId);
  }

  async updateBatchItem(batchItemId: string, data: UpdateBatchItemDto) {
    const batchItem = await this.prisma.batchItem.findUnique({ where: { id: batchItemId } });
    if (!batchItem) {
      throw new NotFoundException('Элемент батча не найден');
    }

    const batch = await this.prisma.deliveryBatch.findUnique({ where: { id: batchItem.batchId } });

    if (data.quantityExpected !== undefined && batchItem.purchaseOrderItemId) {
      const orderItem = await this.prisma.purchaseOrderItem.findUnique({
        where: { id: batchItem.purchaseOrderItemId },
      });
      if (orderItem) {
        const allocatedOthers = await this.prisma.batchItem.aggregate({
          where: {
            purchaseOrderItemId: batchItem.purchaseOrderItemId,
            id: { not: batchItem.id },
          },
          _sum: { quantityExpected: true },
        });
        const maxAllowed = orderItem.quantityOrdered - (allocatedOthers._sum.quantityExpected || 0);
        if (data.quantityExpected > maxAllowed) {
          throw new BadRequestException(
            `«${orderItem.name || orderItem.decimalNumber || ''}»: доступно не более ${Math.max(0, maxAllowed)} шт. (заказано ${orderItem.quantityOrdered}, в других партиях ${allocatedOthers._sum.quantityExpected || 0})`,
          );
        }
      }
    }

    const updated = await this.prisma.batchItem.update({
      where: { id: batchItemId },
      data: {
        ...(data.quantityExpected !== undefined ? { quantityExpected: data.quantityExpected } : {}),
        ...(data.quantityReceived !== undefined ? { quantityReceived: data.quantityReceived } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.receivedDate !== undefined ? { receivedDate: new Date(data.receivedDate) } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
      include: { item: true, purchaseOrderItem: true },
    });

    await this.updateBatchCounters(batchItem.batchId);
    if (batch) {
      await this.syncOrderProgress(batch.purchaseOrderId);
      if (batch.agentBatchId) await this.syncAgentBatchItems(batch.agentBatchId);
    }

    return updated;
  }

  async removeBatchItem(batchItemId: string) {
    const batchItem = await this.prisma.batchItem.findUnique({ where: { id: batchItemId } });
    if (!batchItem) {
      throw new NotFoundException('Элемент батча не найден');
    }
    const batch = await this.prisma.deliveryBatch.findUnique({ where: { id: batchItem.batchId } });

    await this.prisma.batchItem.delete({ where: { id: batchItemId } });
    await this.updateBatchCounters(batchItem.batchId);
    if (batch) {
      await this.syncOrderProgress(batch.purchaseOrderId);
      if (batch.agentBatchId) await this.syncAgentBatchItems(batch.agentBatchId);
    }

    return { id: batchItemId };
  }

  private async updateBatchCounters(batchId: string) {
    const batchItems = await this.prisma.batchItem.findMany({ where: { batchId } });
    const totalItems = batchItems.length;
    const receivedItems = batchItems.filter(
      (item) => item.status === 'received' || item.status === 'partial',
    ).length;

    await this.prisma.deliveryBatch.update({
      where: { id: batchId },
      data: { totalItems, receivedItems },
    });
  }

  private async syncOrderProgress(purchaseOrderId: string) {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: purchaseOrderId },
      include: { items: true },
    });
    if (!order) return;

    let receivedCount = 0;
    for (const orderItem of order.items) {
      const batchItems = await this.prisma.batchItem.findMany({
        where: { purchaseOrderItemId: orderItem.id },
      });
      const quantityReceived = batchItems.reduce((sum, item) => sum + item.quantityReceived, 0);
      let status = orderItem.status;
      if (quantityReceived >= orderItem.quantityOrdered) status = 'received';
      else if (quantityReceived > 0) status = 'partial';
      else if (['received', 'partial'].includes(status)) status = 'ordered';

      await this.prisma.purchaseOrderItem.update({
        where: { id: orderItem.id },
        data: { quantityReceived, status },
      });
      if (status === 'received') receivedCount++;
    }

    await this.prisma.purchaseOrder.update({
      where: { id: purchaseOrderId },
      data: { receivedItems: receivedCount },
    });
  }
}
