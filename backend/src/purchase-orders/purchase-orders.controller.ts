import { Controller, Get, Post, Put, Delete, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PurchaseOrdersService } from './purchase-orders.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreatePurchaseOrderDto, UpdatePurchaseOrderDto, UpdateTableColumnsDto } from './dto/purchase-orders.dto';

@ApiTags('purchase-orders')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private purchaseOrdersService: PurchaseOrdersService) {}

  @Get()
  @RequirePermissions('purchase_orders.read')
  @ApiOperation({ summary: 'Получить все заказы' })
  @ApiQuery({ name: 'waveId', required: false })
  @ApiQuery({ name: 'projectId', required: false })
  @ApiResponse({ status: 200, description: 'Список заказов' })
  async findAll(@Query('waveId') waveId?: string, @Query('projectId') projectId?: string) {
    return this.purchaseOrdersService.findAll(waveId, projectId);
  }

  @Get('table-columns')
  @RequirePermissions('purchase_orders.read')
  @ApiOperation({ summary: 'Получить видимость столбцов таблицы заказов для роли пользователя' })
  async getTableColumns(@Req() req: Request & { user?: { id?: string; role?: string } }) {
    return this.purchaseOrdersService.getTableColumns(req.user?.role || 'viewer', req.user?.id || 'anonymous');
  }

  @Put('table-columns')
  @RequirePermissions('purchase_orders.read')
  @ApiOperation({ summary: 'Сохранить видимость столбцов таблицы заказов для пользователя и его роли' })
  async setTableColumns(
    @Body() body: UpdateTableColumnsDto,
    @Req() req: Request & { user?: { id?: string; role?: string } },
  ) {
    return this.purchaseOrdersService.setTableColumns(req.user?.role || 'viewer', req.user?.id || 'anonymous', body.columns);
  }

  @Get(':id')
  @RequirePermissions('purchase_orders.read')
  @ApiOperation({ summary: 'Получить заказ по ID' })
  @ApiResponse({ status: 200, description: 'Заказ' })
  @ApiResponse({ status: 404, description: 'Заказ не найден' })
  async findOne(@Param('id') id: string) {
    return this.purchaseOrdersService.findOne(id);
  }

  @Get(':id/versions')
  @RequirePermissions('purchase_orders.read')
  @ApiOperation({ summary: 'Версии заказа' })
  async listVersions(@Param('id') id: string) {
    return this.purchaseOrdersService.listVersions(id);
  }

  @Post()
  @RequirePermissions('purchase_orders.create')
  @ApiOperation({ summary: 'Создать заказ' })
  @ApiResponse({ status: 201, description: 'Заказ создан' })
  async create(@Body() data: CreatePurchaseOrderDto, @Req() req: Request & { user?: { id?: string } }) {
    return this.purchaseOrdersService.create(data, req.user?.id);
  }

  @Put(':id')
  @RequirePermissions('purchase_orders.update')
  @ApiOperation({ summary: 'Обновить заказ' })
  @ApiResponse({ status: 200, description: 'Заказ обновлен' })
  @ApiResponse({ status: 404, description: 'Заказ не найден' })
  async update(
    @Param('id') id: string,
    @Body() data: UpdatePurchaseOrderDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.purchaseOrdersService.update(id, data, req.user?.id);
  }

  @Delete(':id')
  @RequirePermissions('purchase_orders.delete')
  @ApiOperation({ summary: 'Удалить заказ' })
  @ApiResponse({ status: 200, description: 'Заказ удален' })
  @ApiResponse({ status: 404, description: 'Заказ не найден' })
  async remove(
    @Param('id') id: string,
    @Req() req: Request & { user?: { id?: string; role?: string } },
  ) {
    return this.purchaseOrdersService.remove(id, req.user?.role === 'admin');
  }
}
