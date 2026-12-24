import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { NodesService } from './nodes.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateNodeDto, UpdateNodeDto } from './dto/nodes.dto';

@ApiTags('nodes')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('nodes')
export class NodesController {
  constructor(private nodesService: NodesService) {}

  @Get()
  @RequirePermissions('nodes.read')
  @ApiOperation({ summary: 'Получить все узлы' })
  @ApiQuery({ name: 'modelId', required: false, description: 'Фильтр по модели' })
  @ApiResponse({ status: 200, description: 'Список узлов' })
  async findAll(@Query('modelId') modelId?: string) {
    return this.nodesService.findAll(modelId);
  }

  @Get(':id')
  @RequirePermissions('nodes.read')
  @ApiOperation({ summary: 'Получить узел по ID' })
  @ApiResponse({ status: 200, description: 'Узел' })
  @ApiResponse({ status: 404, description: 'Узел не найден' })
  async findOne(@Param('id') id: string) {
    return this.nodesService.findOne(id);
  }

  @Post()
  @RequirePermissions('nodes.create')
  @ApiOperation({ summary: 'Создать новый узел' })
  @ApiResponse({ status: 201, description: 'Узел создан' })
  @ApiResponse({ status: 400, description: 'Невалидные данные' })
  async create(@Body() data: CreateNodeDto) {
    return this.nodesService.create(data);
  }

  @Put(':id')
  @RequirePermissions('nodes.update')
  @ApiOperation({ summary: 'Обновить узел' })
  @ApiResponse({ status: 200, description: 'Узел обновлен' })
  @ApiResponse({ status: 404, description: 'Узел не найден' })
  async update(@Param('id') id: string, @Body() data: UpdateNodeDto) {
    return this.nodesService.update(id, data);
  }

  @Delete(':id')
  @RequirePermissions('nodes.delete')
  @ApiOperation({ summary: 'Удалить узел' })
  @ApiResponse({ status: 200, description: 'Узел удален' })
  @ApiResponse({ status: 404, description: 'Узел не найден' })
  async remove(@Param('id') id: string) {
    return this.nodesService.remove(id);
  }
}