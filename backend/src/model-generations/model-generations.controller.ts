import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ModelGenerationsService } from './model-generations.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateModelGenerationDto, UpdateModelGenerationDto } from './dto/model-generations.dto';

@ApiTags('model-generations')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('model-generations')
export class ModelGenerationsController {
  constructor(private service: ModelGenerationsService) {}

  @Get()
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Получить модели (поколения) проекта' })
  @ApiQuery({ name: 'projectId', required: false, description: 'Фильтр по проекту' })
  async findAll(@Query('projectId') projectId?: string) {
    return this.service.findAll(projectId);
  }

  @Post()
  @RequirePermissions('projects.create')
  @ApiOperation({ summary: 'Создать модель (поколение)' })
  async create(@Body() dto: CreateModelGenerationDto) {
    return this.service.create(dto);
  }

  @Put(':id')
  @RequirePermissions('projects.update')
  @ApiOperation({ summary: 'Обновить модель (поколение)' })
  async update(@Param('id') id: string, @Body() dto: UpdateModelGenerationDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @RequirePermissions('projects.delete')
  @ApiOperation({ summary: 'Удалить модель (поколение)' })
  async remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
