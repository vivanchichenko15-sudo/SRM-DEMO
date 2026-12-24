import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { WavesService } from './waves.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateWaveDto, UpdateWaveDto } from './dto/waves.dto';

@ApiTags('waves')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('waves')
export class WavesController {
  constructor(private wavesService: WavesService) {}

  @Get()
  @RequirePermissions('waves.read')
  @ApiOperation({ summary: 'Получить все волны' })
  @ApiQuery({ name: 'modelId', required: false, description: 'Фильтр по модели' })
  @ApiResponse({ status: 200, description: 'Список волн' })
  async findAll(@Query('modelId') modelId?: string) {
    return this.wavesService.findAll(modelId);
  }

  @Get(':id')
  @RequirePermissions('waves.read')
  @ApiOperation({ summary: 'Получить волну по ID' })
  @ApiResponse({ status: 200, description: 'Волна' })
  @ApiResponse({ status: 404, description: 'Волна не найдена' })
  async findOne(@Param('id') id: string) {
    return this.wavesService.findOne(id);
  }

  @Post()
  @RequirePermissions('waves.create')
  @ApiOperation({ summary: 'Создать новую волну' })
  @ApiResponse({ status: 201, description: 'Волна создана' })
  @ApiResponse({ status: 400, description: 'Невалидные данные' })
  async create(@Body() data: CreateWaveDto) {
    return this.wavesService.create(data);
  }

  @Put(':id')
  @RequirePermissions('waves.update')
  @ApiOperation({ summary: 'Обновить волну' })
  @ApiResponse({ status: 200, description: 'Волна обновлена' })
  @ApiResponse({ status: 404, description: 'Волна не найдена' })
  async update(@Param('id') id: string, @Body() data: UpdateWaveDto) {
    return this.wavesService.update(id, data);
  }

  @Delete(':id')
  @RequirePermissions('waves.delete')
  @ApiOperation({ summary: 'Удалить волну' })
  @ApiResponse({ status: 200, description: 'Волна удалена' })
  @ApiResponse({ status: 404, description: 'Волна не найдена' })
  async remove(@Param('id') id: string) {
    return this.wavesService.remove(id);
  }
}