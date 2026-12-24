import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
import { Request } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ItemsService } from './items.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateItemDto, UpdateItemDto } from './dto/items.dto';

@ApiTags('items')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('items')
export class ItemsController {
  constructor(private itemsService: ItemsService) {}

  @Get()
  @RequirePermissions('items.read')
  @ApiOperation({ summary: 'Получить все элементы' })
  @ApiQuery({ name: 'subnodeId', required: false, description: 'Фильтр по подсборке' })
  @ApiResponse({ status: 200, description: 'Список элементов' })
  async findAll(@Query('subnodeId') subnodeId?: string) {
    return this.itemsService.findAll(subnodeId);
  }

  @Get(':id')
  @RequirePermissions('items.read')
  @ApiOperation({ summary: 'Получить элемент по ID' })
  @ApiResponse({ status: 200, description: 'Элемент' })
  @ApiResponse({ status: 404, description: 'Элемент не найден' })
  async findOne(@Param('id') id: string) {
    return this.itemsService.findOne(id);
  }

  @Post()
  @RequirePermissions('items.create')
  @ApiOperation({ summary: 'Создать новый элемент' })
  @ApiResponse({ status: 201, description: 'Элемент создан' })
  @ApiResponse({ status: 400, description: 'Невалидные данные' })
  async create(@Body() data: CreateItemDto) {
    return this.itemsService.create(data);
  }

  @Put(':id')
  @RequirePermissions('items.update')
  @ApiOperation({ summary: 'Обновить элемент' })
  @ApiResponse({ status: 200, description: 'Элемент обновлен' })
  @ApiResponse({ status: 404, description: 'Элемент не найден' })
  async update(
    @Param('id') id: string,
    @Body() data: UpdateItemDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.itemsService.update(id, data, req.user?.id);
  }

  @Delete(':id')
  @RequirePermissions('items.delete')
  @ApiOperation({ summary: 'Удалить элемент' })
  @ApiResponse({ status: 200, description: 'Элемент удален' })
  @ApiResponse({ status: 404, description: 'Элемент не найден' })
  async remove(@Param('id') id: string) {
    return this.itemsService.remove(id);
  }
}