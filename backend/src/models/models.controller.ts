import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ModelsService } from './models.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateModelDto, UpdateModelDto } from './dto/models.dto';

@ApiTags('models')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('models')
export class ModelsController {
  constructor(private modelsService: ModelsService) {}

  @Get()
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Получить все модели' })
  @ApiQuery({ name: 'projectId', required: false, description: 'Фильтр по проекту' })
  @ApiQuery({ name: 'generationId', required: false, description: 'Фильтр по модели (поколению)' })
  @ApiResponse({ status: 200, description: 'Список версий моделей' })
  async findAll(@Query('projectId') projectId?: string, @Query('generationId') generationId?: string) {
    return this.modelsService.findAll(projectId, generationId);
  }

  @Get(':id')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Получить модель по ID' })
  @ApiResponse({ status: 200, description: 'Модель' })
  @ApiResponse({ status: 404, description: 'Модель не найдена' })
  async findOne(@Param('id') id: string) {
    return this.modelsService.findOne(id);
  }

  @Post()
  @RequirePermissions('projects.create')
  @ApiOperation({ summary: 'Создать новую модель' })
  @ApiResponse({ status: 201, description: 'Модель создана' })
  @ApiResponse({ status: 400, description: 'Невалидные данные' })
  async create(@Body() data: CreateModelDto) {
    return this.modelsService.create(data);
  }

  @Put(':id')
  @RequirePermissions('projects.update')
  @ApiOperation({ summary: 'Обновить модель' })
  @ApiResponse({ status: 200, description: 'Модель обновлена' })
  @ApiResponse({ status: 404, description: 'Модель не найдена' })
  async update(@Param('id') id: string, @Body() data: UpdateModelDto) {
    return this.modelsService.update(id, data);
  }

  @Delete(':id')
  @RequirePermissions('projects.delete')
  @ApiOperation({ summary: 'Удалить модель' })
  @ApiResponse({ status: 200, description: 'Модель удалена' })
  @ApiResponse({ status: 404, description: 'Модель не найдена' })
  async remove(@Param('id') id: string) {
    return this.modelsService.remove(id);
  }
}