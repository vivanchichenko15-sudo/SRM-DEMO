import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { SubnodesService } from './subnodes.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateSubnodeDto, UpdateSubnodeDto } from './dto/subnodes.dto';

@ApiTags('subnodes')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('subnodes')
export class SubnodesController {
  constructor(private subnodesService: SubnodesService) {}

  @Get()
  @RequirePermissions('nodes.read')
  @ApiOperation({ summary: 'Получить все подсборки' })
  @ApiQuery({ name: 'nodeId', required: false, description: 'Фильтр по узлу' })
  @ApiResponse({ status: 200, description: 'Список подсборок' })
  async findAll(@Query('nodeId') nodeId?: string) {
    return this.subnodesService.findAll(nodeId);
  }

  @Get(':id')
  @RequirePermissions('nodes.read')
  @ApiOperation({ summary: 'Получить подсборку по ID' })
  @ApiResponse({ status: 200, description: 'Подсборка' })
  @ApiResponse({ status: 404, description: 'Подсборка не найдена' })
  async findOne(@Param('id') id: string) {
    return this.subnodesService.findOne(id);
  }

  @Post()
  @RequirePermissions('nodes.create')
  @ApiOperation({ summary: 'Создать новую подсборку' })
  @ApiResponse({ status: 201, description: 'Подсборка создана' })
  @ApiResponse({ status: 400, description: 'Невалидные данные' })
  async create(@Body() data: CreateSubnodeDto) {
    return this.subnodesService.create(data);
  }

  @Put(':id')
  @RequirePermissions('nodes.update')
  @ApiOperation({ summary: 'Обновить подсборку' })
  @ApiResponse({ status: 200, description: 'Подсборка обновлена' })
  @ApiResponse({ status: 404, description: 'Подсборка не найдена' })
  async update(@Param('id') id: string, @Body() data: UpdateSubnodeDto) {
    return this.subnodesService.update(id, data);
  }

  @Delete(':id')
  @RequirePermissions('nodes.delete')
  @ApiOperation({ summary: 'Удалить подсборку' })
  @ApiResponse({ status: 200, description: 'Подсборка удалена' })
  @ApiResponse({ status: 404, description: 'Подсборка не найдена' })
  async remove(@Param('id') id: string) {
    return this.subnodesService.remove(id);
  }
}