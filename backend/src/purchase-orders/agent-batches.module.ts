import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Transform } from 'class-transformer';
import { IsArray, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { decorateAgentBatch } from '../common/weights';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { PrismaService } from '../prisma/prisma.service';

export const AGENT_BATCH_STATUSES = [
  'forming',
  'formed',
  'shipped',
  'in_transit',
  'arrived_office',
  'closed',
  'cancelled',
];

export class AgentBatchOrderDto {
  @IsUUID()
  purchaseOrderId: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}

export class CreateAgentBatchDto {
  @IsUUID()
  agentId: string;

  @IsOptional()
  @IsString()
  number?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsIn(AGENT_BATCH_STATUSES)
  status?: string;

  @IsOptional()
  @IsDateString()
  shipDate?: string;

  @IsOptional()
  @IsDateString()
  etaDate?: string;

  @IsOptional()
  @IsDateString()
  arrivalDate?: string;

  @IsOptional()
  @IsString()
  trackingNumber?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null || value === '' ? null : Number(value)))
  @IsNumber()
  @Min(0)
  manualWeight?: number | null;

  @IsOptional()
  orders?: AgentBatchOrderDto[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  deliveryBatchIds?: string[];
}

export class UpdateAgentBatchDto {
  @IsOptional()
  @IsIn(AGENT_BATCH_STATUSES)
  status?: string;

  @IsOptional()
  @IsDateString()
  shipDate?: string;

  @IsOptional()
  @IsDateString()
  etaDate?: string;

  @IsOptional()
  @IsDateString()
  arrivalDate?: string;

  @IsOptional()
  @IsString()
  trackingNumber?: string;

  @IsOptional()
  @Transform(({ value }) => (value === null || value === '' ? null : Number(value)))
  @IsNumber()
  @Min(0)
  manualWeight?: number | null;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class AddAgentBatchOrdersDto {
  orders: AgentBatchOrderDto[];
}

export class AddAgentBatchDeliveriesDto {
  @IsArray()
  @IsUUID('4', { each: true })
  deliveryBatchIds: string[];
}

const batchInclude = {
  agent: { select: { id: true, name: true } },
  orders: {
    include: {
      purchaseOrder: {
        select: {
          id: true,
          orderNumber: true,
          procurementStatus: true,
          supplier: { select: { id: true, name: true, isForeign: true, country: true } },
          quotation: { select: { id: true, quotationNumber: true } },
          totalItems: true,
          totalAmount: true,
          currency: true,
        },
      },
    },
    orderBy: { addedAt: 'asc' as const },
  },
  items: {
    include: {
      purchaseOrderItem: {
        select: {
          id: true,
          decimalNumber: true,
          name: true,
          revision: true,
          quantityOrdered: true,
          purchaseOrderId: true,
        },
      },
    },
  },
  deliveryBatches: {
    include: {
      agent: { select: { id: true, name: true } },
      purchaseOrder: {
        select: {
          id: true,
          orderNumber: true,
          procurementStatus: true,
          supplier: { select: { id: true, name: true } },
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
              purchaseOrderId: true,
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
    },
    orderBy: { batchNumber: 'asc' as const },
  },
};

@Injectable()
export class AgentBatchesService {
  constructor(private readonly prisma: PrismaService) {}

  private async nextNumber(agentId: string) {
    const year = new Date().getFullYear();
    let n = (await this.prisma.agentBatch.count({ where: { agentId } })) + 1;
    for (;;) {
      const number = `AB-${year}-${String(n).padStart(3, '0')}`;
      const exists = await this.prisma.agentBatch.findUnique({
        where: { agentId_number: { agentId, number } },
      });
      if (!exists) return number;
      n++;
    }
  }

  async findAll(agentId?: string, status?: string) {
    const where: Record<string, unknown> = {};
    if (agentId) where.agentId = agentId;
    if (status) where.status = status;
    const batches = await this.prisma.agentBatch.findMany({
      where,
      include: batchInclude,
      orderBy: [{ createdAt: 'desc' }],
    });
    return batches.map((batch) => decorateAgentBatch(batch));
  }

  async findOne(id: string) {
    const batch = await this.prisma.agentBatch.findUnique({ where: { id }, include: batchInclude });
    if (!batch) throw new NotFoundException('Партия агента не найдена');
    return decorateAgentBatch(batch);
  }

  private async syncBatchItems(batchId: string) {
    const batch = await this.prisma.agentBatch.findUnique({
      where: { id: batchId },
      include: { deliveryBatches: { include: { items: true } } },
    });
    if (!batch) return;
    if (batch.deliveryBatches.length === 0) return;

    const totals = new Map<string, number>();
    for (const delivery of batch.deliveryBatches) {
      for (const item of delivery.items) {
        if (!item.purchaseOrderItemId) continue;
        const quantity = item.quantityExpected || 0;
        if (quantity <= 0) continue;
        totals.set(item.purchaseOrderItemId, (totals.get(item.purchaseOrderItemId) || 0) + quantity);
      }
    }

    const existing = await this.prisma.agentBatchItem.findMany({ where: { agentBatchId: batchId } });
    for (const row of existing) {
      if (!totals.has(row.purchaseOrderItemId)) {
        await this.prisma.agentBatchItem.delete({ where: { id: row.id } });
      }
    }
    for (const [purchaseOrderItemId, quantity] of totals) {
      await this.prisma.agentBatchItem.upsert({
        where: {
          agentBatchId_purchaseOrderItemId: { agentBatchId: batchId, purchaseOrderItemId },
        },
        create: { agentBatchId: batchId, purchaseOrderItemId, quantity },
        update: { quantity },
      });
    }
  }

  private async linkDeliveries(batchId: string, deliveryBatchIds: string[], userId?: string) {
    const batch = await this.prisma.agentBatch.findUnique({ where: { id: batchId } });
    if (!batch) throw new NotFoundException('Партия агента не найдена');
    for (const deliveryBatchId of deliveryBatchIds || []) {
      const delivery = await this.prisma.deliveryBatch.findUnique({
        where: { id: deliveryBatchId },
        include: { purchaseOrder: { select: { id: true, orderNumber: true } } },
      });
      if (!delivery) throw new BadRequestException('Поставка не найдена');
      if (delivery.agentBatchId && delivery.agentBatchId !== batchId) {
        throw new BadRequestException(`Поставка №${delivery.batchNumber} уже включена в другую партию агента`);
      }
      if (delivery.agentId && delivery.agentId !== batch.agentId) {
        throw new BadRequestException(`Поставка №${delivery.batchNumber} назначена другому агенту`);
      }
      await this.prisma.deliveryBatch.update({
        where: { id: delivery.id },
        data: {
          agentBatchId: batchId,
          ...(delivery.agentId ? {} : { agentId: batch.agentId }),
        },
      });
      const existingOrderLink = await this.prisma.agentBatchOrder.findUnique({
        where: {
          agentBatchId_purchaseOrderId: {
            agentBatchId: batchId,
            purchaseOrderId: delivery.purchaseOrderId,
          },
        },
      });
      await this.prisma.agentBatchOrder.upsert({
        where: {
          agentBatchId_purchaseOrderId: {
            agentBatchId: batchId,
            purchaseOrderId: delivery.purchaseOrderId,
          },
        },
        create: { agentBatchId: batchId, purchaseOrderId: delivery.purchaseOrderId },
        update: {},
      });
      await this.prisma.purchaseOrder.update({
        where: { id: delivery.purchaseOrderId },
        data: { agentId: batch.agentId },
      });
      if (!existingOrderLink) {
        await this.prisma.purchaseOrderStatusHistory.create({
          data: {
            purchaseOrderId: delivery.purchaseOrderId,
            track: 'logistics',
            status: 'agent_batch',
            source: 'system',
            comment: `Заказ включён в партию агента ${batch.number} (поставка №${delivery.batchNumber})`,
            changedById: userId || null,
          },
        });
      }
    }
    await this.syncBatchItems(batchId);
  }

  private async linkOrders(batchId: string, orders: AgentBatchOrderDto[]) {
    for (const order of orders || []) {
      const purchaseOrder = await this.prisma.purchaseOrder.findUnique({
        where: { id: order.purchaseOrderId },
        include: { items: true },
      });
      if (!purchaseOrder) throw new BadRequestException('Заказ не найден');
      await this.prisma.agentBatchOrder.upsert({
        where: {
          agentBatchId_purchaseOrderId: { agentBatchId: batchId, purchaseOrderId: purchaseOrder.id },
        },
        create: { agentBatchId: batchId, purchaseOrderId: purchaseOrder.id },
        update: {},
      });
      if (order.quantity) {
        const items = purchaseOrder.items;
        if (!items.length) continue;
        const totalAvailable = items.reduce((sum, item) => sum + item.quantityOrdered, 0);
        if (order.quantity > totalAvailable) {
          throw new BadRequestException(
            `Количество в партии (${order.quantity}) больше заказанного (${totalAvailable})`,
          );
        }
        let remaining = order.quantity;
        for (const item of items) {
          if (remaining <= 0) break;
          const qty = Math.min(item.quantityOrdered, remaining);
          await this.prisma.agentBatchItem.upsert({
            where: {
              agentBatchId_purchaseOrderItemId: {
                agentBatchId: batchId,
                purchaseOrderItemId: item.id,
              },
            },
            create: { agentBatchId: batchId, purchaseOrderItemId: item.id, quantity: qty },
            update: { quantity: qty },
          });
          remaining -= qty;
        }
      }
    }
  }

  async create(dto: CreateAgentBatchDto, userId?: string) {
    const agent = await this.prisma.agent.findUnique({ where: { id: dto.agentId } });
    if (!agent) throw new BadRequestException('Агент не найден');
    const number = dto.number?.trim() || (await this.nextNumber(dto.agentId));
    const batch = await this.prisma.agentBatch.create({
      data: {
        agentId: dto.agentId,
        number,
        status: dto.status || 'forming',
        shipDate: dto.shipDate ? new Date(dto.shipDate) : null,
        etaDate: dto.etaDate ? new Date(dto.etaDate) : null,
        arrivalDate: dto.arrivalDate ? new Date(dto.arrivalDate) : null,
        trackingNumber: dto.trackingNumber?.trim() || null,
        manualWeight: dto.manualWeight ?? null,
        notes: dto.notes || null,
      },
    });
    await this.linkOrders(batch.id, dto.orders || []);
    const linked = await this.prisma.agentBatchOrder.findMany({
      where: { agentBatchId: batch.id },
      select: { purchaseOrderId: true },
    });
    for (const row of linked) {
      await this.prisma.purchaseOrder.update({
        where: { id: row.purchaseOrderId },
        data: { agentId: dto.agentId },
      });
      await this.prisma.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: row.purchaseOrderId,
          track: 'logistics',
          status: 'agent_batch',
          source: 'system',
          comment: `Заказ включён в партию агента ${number}`,
          changedById: userId || null,
        },
      });
    }
    await this.linkDeliveries(batch.id, dto.deliveryBatchIds || [], userId);
    return this.findOne(batch.id);
  }

  async update(id: string, dto: UpdateAgentBatchDto, userId?: string) {
    const existing = await this.findOne(id);
    const data: Record<string, unknown> = {};
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.shipDate !== undefined) data.shipDate = dto.shipDate ? new Date(dto.shipDate) : null;
    if (dto.etaDate !== undefined) data.etaDate = dto.etaDate ? new Date(dto.etaDate) : null;
    if (dto.arrivalDate !== undefined) data.arrivalDate = dto.arrivalDate ? new Date(dto.arrivalDate) : null;
    if (dto.trackingNumber !== undefined) data.trackingNumber = dto.trackingNumber || null;
    if (dto.manualWeight !== undefined) data.manualWeight = dto.manualWeight;
    if (dto.notes !== undefined) data.notes = dto.notes || null;
    if (dto.status === 'arrived_office' && !dto.arrivalDate && !existing.arrivalDate) {
      data.arrivalDate = new Date();
    }
    await this.prisma.agentBatch.update({ where: { id }, data });
    if (dto.status && dto.status !== existing.status) {
      const statusToOrderLogistics: Record<string, string | undefined> = {
        shipped: 'received_by_agent',
        in_transit: 'in_transit',
        arrived_office: 'arrived_office',
      };
      const orderStatus = statusToOrderLogistics[dto.status];
      if (orderStatus) {
        const orderIds = existing.orders.map((row) => row.purchaseOrderId);
        if (orderIds.length) {
          await this.prisma.purchaseOrder.updateMany({
            where: { id: { in: orderIds } },
            data: { logisticsStatus: orderStatus, trackingNumber: dto.trackingNumber || existing.trackingNumber || undefined },
          });
          for (const orderId of orderIds) {
            await this.prisma.purchaseOrderStatusHistory.create({
              data: {
                purchaseOrderId: orderId,
                track: 'logistics',
                status: orderStatus,
                source: 'system',
                comment: `Партия агента ${existing.number}: ${dto.status}`,
                changedById: userId || null,
              },
            });
          }
        }
      }
    }
    return this.findOne(id);
  }

  async addOrders(id: string, dto: AddAgentBatchOrdersDto, userId?: string) {
    const existing = await this.findOne(id);
    await this.linkOrders(id, dto.orders || []);
    for (const order of dto.orders || []) {
      await this.prisma.purchaseOrder.update({
        where: { id: order.purchaseOrderId },
        data: { agentId: existing.agentId },
      });
    }
    return this.findOne(id);
  }

  async addDeliveries(id: string, dto: AddAgentBatchDeliveriesDto, userId?: string) {
    await this.findOne(id);
    await this.linkDeliveries(id, dto.deliveryBatchIds || [], userId);
    return this.findOne(id);
  }

  async checkArrivalAndSync(batchId: string, userId?: string) {
    const batch = await this.prisma.agentBatch.findUnique({
      where: { id: batchId },
      include: {
        deliveryBatches: { select: { status: true } },
        orders: { select: { purchaseOrderId: true } },
      },
    });
    if (!batch || batch.deliveryBatches.length === 0) return;
    if (!batch.deliveryBatches.every((delivery) => delivery.status === 'received')) return;
    if (batch.status === 'arrived_office' || batch.status === 'closed') return;

    await this.prisma.agentBatch.update({
      where: { id: batchId },
      data: { status: 'arrived_office', arrivalDate: batch.arrivalDate || new Date() },
    });

    const orderIds = batch.orders.map((row) => row.purchaseOrderId);
    if (orderIds.length) {
      await this.prisma.purchaseOrder.updateMany({
        where: { id: { in: orderIds } },
        data: { logisticsStatus: 'arrived_office' },
      });
      for (const orderId of orderIds) {
        await this.prisma.purchaseOrderStatusHistory.create({
          data: {
            purchaseOrderId: orderId,
            track: 'logistics',
            status: 'arrived_office',
            source: 'system',
            comment: `Партия агента ${batch.number}: все поставки прибыли в офис`,
            changedById: userId || null,
          },
        });
      }
    }
  }

  async arriveDelivery(id: string, deliveryBatchId: string, userId?: string) {
    await this.findOne(id);
    const delivery = await this.prisma.deliveryBatch.findUnique({ where: { id: deliveryBatchId } });
    if (!delivery) throw new NotFoundException('Поставка не найдена');
    if (delivery.agentBatchId !== id) {
      throw new BadRequestException('Поставка не входит в эту партию агента');
    }
    await this.prisma.deliveryBatch.update({
      where: { id: deliveryBatchId },
      data: { status: 'received' },
    });
    await this.checkArrivalAndSync(id, userId);
    return this.findOne(id);
  }

  async removeDelivery(id: string, deliveryBatchId: string) {
    await this.findOne(id);
    const delivery = await this.prisma.deliveryBatch.findUnique({ where: { id: deliveryBatchId } });
    if (!delivery) throw new NotFoundException('Поставка не найдена');
    if (delivery.agentBatchId !== id) {
      throw new BadRequestException('Поставка не входит в эту партию агента');
    }
    await this.prisma.deliveryBatch.update({
      where: { id: deliveryBatchId },
      data: { agentBatchId: null },
    });
    const remainingForOrder = await this.prisma.deliveryBatch.count({
      where: { agentBatchId: id, purchaseOrderId: delivery.purchaseOrderId },
    });
    if (remainingForOrder === 0) {
      await this.prisma.agentBatchOrder.deleteMany({
        where: { agentBatchId: id, purchaseOrderId: delivery.purchaseOrderId },
      });
    }
    const remainingTotal = await this.prisma.deliveryBatch.count({ where: { agentBatchId: id } });
    if (remainingTotal === 0) {
      await this.prisma.agentBatchItem.deleteMany({ where: { agentBatchId: id } });
    } else {
      await this.syncBatchItems(id);
    }
    return this.findOne(id);
  }

  async removeOrder(id: string, purchaseOrderId: string) {
    await this.findOne(id);
    await this.prisma.deliveryBatch.updateMany({
      where: { agentBatchId: id, purchaseOrderId },
      data: { agentBatchId: null },
    });
    await this.prisma.agentBatchOrder.deleteMany({
      where: { agentBatchId: id, purchaseOrderId },
    });
    await this.prisma.agentBatchItem.deleteMany({
      where: {
        agentBatchId: id,
        purchaseOrderItem: { purchaseOrderId },
      },
    });
    await this.syncBatchItems(id);
    return this.findOne(id);
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.agentBatch.delete({ where: { id } });
  }
}

@ApiTags('agent-batches')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('agent-batches')
export class AgentBatchesController {
  constructor(private readonly service: AgentBatchesService) {}

  @Get()
  @RequirePermissions('purchase_orders.read')
  @ApiOperation({ summary: 'Партии агента' })
  findAll(@Query('agentId') agentId?: string, @Query('status') status?: string) {
    return this.service.findAll(agentId, status);
  }

  @Get(':id')
  @RequirePermissions('purchase_orders.read')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @RequirePermissions('purchase_orders.create')
  create(@Body() dto: CreateAgentBatchDto, @Req() req: Request & { user?: { id?: string } }) {
    return this.service.create(dto, req.user?.id);
  }

  @Put(':id')
  @RequirePermissions('purchase_orders.update')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAgentBatchDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.update(id, dto, req.user?.id);
  }

  @Post(':id/orders')
  @RequirePermissions('purchase_orders.update')
  addOrders(
    @Param('id') id: string,
    @Body() dto: AddAgentBatchOrdersDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.addOrders(id, dto, req.user?.id);
  }

  @Post(':id/deliveries')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Добавить поставки в партию агента' })
  addDeliveries(
    @Param('id') id: string,
    @Body() dto: AddAgentBatchDeliveriesDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.addDeliveries(id, dto, req.user?.id);
  }

  @Post(':id/deliveries/:deliveryBatchId/arrive')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Отметить поставку прибывшей в офис' })
  arriveDelivery(
    @Param('id') id: string,
    @Param('deliveryBatchId') deliveryBatchId: string,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.arriveDelivery(id, deliveryBatchId, req.user?.id);
  }

  @Delete(':id/deliveries/:deliveryBatchId')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Убрать поставку из партии агента' })
  removeDelivery(@Param('id') id: string, @Param('deliveryBatchId') deliveryBatchId: string) {
    return this.service.removeDelivery(id, deliveryBatchId);
  }

  @Delete(':id/orders/:orderId')
  @RequirePermissions('purchase_orders.update')
  removeOrder(@Param('id') id: string, @Param('orderId') orderId: string) {
    return this.service.removeOrder(id, orderId);
  }

  @Delete(':id')
  @RequirePermissions('purchase_orders.delete')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}

@Module({
  controllers: [AgentBatchesController],
  providers: [AgentBatchesService],
  exports: [AgentBatchesService],
})
export class AgentBatchesModule {}
