import { Body, Controller, Delete, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { DeliveryBatchesService } from './delivery-batches.service';
import { CreateDeliveryDto, UpdateDeliveryDto } from './dto/delivery-batches.dto';

@ApiTags('deliveries')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly service: DeliveryBatchesService) {}

  @Get()
  @RequirePermissions('purchase_orders.read')
  @ApiOperation({ summary: 'Список поставок с партиями и составом' })
  findAll() {
    return this.service.findAllDeliveries();
  }

  @Get(':id')
  @RequirePermissions('purchase_orders.read')
  findOne(@Param('id') id: string) {
    return this.service.findDelivery(id);
  }

  @Post()
  @RequirePermissions('purchase_orders.create')
  @ApiOperation({ summary: 'Создать дополнительную поставку по заказу' })
  create(@Body() dto: CreateDeliveryDto) {
    return this.service.createDelivery(dto);
  }

  @Put(':id')
  @RequirePermissions('purchase_orders.update')
  update(@Param('id') id: string, @Body() dto: UpdateDeliveryDto) {
    return this.service.updateDelivery(id, dto);
  }

  @Delete(':id')
  @RequirePermissions('purchase_orders.delete')
  remove(@Param('id') id: string) {
    return this.service.removeDelivery(id);
  }
}
