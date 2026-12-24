import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ModelInstancesService } from './model-instances.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateInstanceDto, CreateInstancesBulkDto, UpdateInstanceDto } from './dto/model-instances.dto';

@ApiTags('model-instances')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller()
export class ModelInstancesController {
  constructor(private service: ModelInstancesService) {}

  @Get('models/:versionId/instances')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Получить экземпляры версии модели' })
  async findAll(@Param('versionId') versionId: string) {
    return this.service.findAll(versionId);
  }

  @Post('models/:versionId/instances')
  @RequirePermissions('projects.update')
  @ApiOperation({ summary: 'Создать экземпляр версии модели' })
  async create(@Param('versionId') versionId: string, @Body() dto: CreateInstanceDto) {
    return this.service.create(versionId, dto);
  }

  @Post('models/:versionId/instances/bulk')
  @RequirePermissions('projects.update')
  @ApiOperation({ summary: 'Создать несколько экземпляров версии модели' })
  async createMany(@Param('versionId') versionId: string, @Body() dto: CreateInstancesBulkDto) {
    return this.service.createMany(versionId, dto);
  }

  @Put('model-instances/:id')
  @RequirePermissions('projects.update')
  @ApiOperation({ summary: 'Обновить экземпляр' })
  @ApiResponse({ status: 404, description: 'Экземпляр не найден' })
  async update(@Param('id') id: string, @Body() dto: UpdateInstanceDto) {
    return this.service.update(id, dto);
  }

  @Delete('model-instances/:id')
  @RequirePermissions('projects.update')
  @ApiOperation({ summary: 'Удалить экземпляр' })
  async remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
