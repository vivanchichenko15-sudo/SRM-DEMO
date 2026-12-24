import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DeliveryBatchesService } from './delivery-batches.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import {
  AddBatchItemDto,
  AddBatchOrderItemsDto,
  CreateDeliveryBatchDto,
  SplitDeliveryBatchDto,
  UpdateBatchItemDto,
  UpdateDeliveryBatchDto,
} from './dto/delivery-batches.dto';

@ApiTags('delivery-batches')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('delivery-batches')
export class DeliveryBatchesController {
  constructor(private deliveryBatchesService: DeliveryBatchesService) {}

  @Get()
  @RequirePermissions('purchase_orders.read')
  @ApiOperation({ summary: 'Получить все батчи' })
  @ApiQuery({ name: 'purchaseOrderId', required: false, description: 'Фильтр по заказу' })
  @ApiResponse({ status: 200, description: 'Список батчей' })
  async findAll(@Query('purchaseOrderId') purchaseOrderId?: string) {
    return this.deliveryBatchesService.findAll(purchaseOrderId);
  }

  @Get(':id')
  @RequirePermissions('purchase_orders.read')
  @ApiOperation({ summary: 'Получить батч по ID' })
  async findOne(@Param('id') id: string) {
    return this.deliveryBatchesService.findOne(id);
  }

  @Post()
  @RequirePermissions('purchase_orders.create')
  @ApiOperation({ summary: 'Создать новый батч' })
  async create(@Body() data: CreateDeliveryBatchDto) {
    return this.deliveryBatchesService.create(data);
  }

  @Put(':id')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Обновить батч' })
  async update(@Param('id') id: string, @Body() data: UpdateDeliveryBatchDto) {
    return this.deliveryBatchesService.update(id, data);
  }

  @Post(':id/split')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Раздробить партию на новую партию' })
  async split(@Param('id') id: string, @Body() data: SplitDeliveryBatchDto) {
    return this.deliveryBatchesService.splitBatch(id, data);
  }

  @Delete('items/:itemId')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Удалить элемент из батча' })
  async removeBatchItem(@Param('itemId') itemId: string) {
    return this.deliveryBatchesService.removeBatchItem(itemId);
  }

  @Delete(':id')
  @RequirePermissions('purchase_orders.delete')
  @ApiOperation({ summary: 'Удалить батч' })
  async remove(@Param('id') id: string) {
    return this.deliveryBatchesService.remove(id);
  }

  @Post(':id/items')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Добавить элемент в батч' })
  async addBatchItem(@Param('id') id: string, @Body() data: AddBatchItemDto) {
    return this.deliveryBatchesService.addBatchItem(id, data);
  }

  @Post(':id/items/bulk')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Добавить позиции заказа в партию с учётом свободного остатка' })
  async addOrderItems(@Param('id') id: string, @Body() data: AddBatchOrderItemsDto) {
    return this.deliveryBatchesService.addOrderItemsToBatch(id, data);
  }

  @Put('items/:itemId')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Обновить элемент в батче' })
  async updateBatchItem(@Param('itemId') itemId: string, @Body() data: UpdateBatchItemDto) {
    return this.deliveryBatchesService.updateBatchItem(itemId, data);
  }
}
