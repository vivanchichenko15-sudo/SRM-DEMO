import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SuppliersService } from './suppliers.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateSupplierDto, UpdateSupplierDto } from './dto/suppliers.dto';

@ApiTags('suppliers')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('suppliers')
export class SuppliersController {
  constructor(private suppliersService: SuppliersService) {}

  @Get()
  @RequirePermissions('suppliers.read')
  @ApiOperation({ summary: 'Получить всех производителей' })
  @ApiResponse({ status: 200, description: 'Список производителей' })
  async findAll() {
    return this.suppliersService.findAll();
  }

  @Get(':id')
  @RequirePermissions('suppliers.read')
  @ApiOperation({ summary: 'Получить производителя по ID' })
  @ApiResponse({ status: 200, description: 'Производитель' })
  @ApiResponse({ status: 404, description: 'Производитель не найден' })
  async findOne(@Param('id') id: string) {
    return this.suppliersService.findOne(id);
  }

  @Post()
  @RequirePermissions('suppliers.create')
  @ApiOperation({ summary: 'Создать производителя' })
  @ApiResponse({ status: 201, description: 'Производитель создан' })
  async create(@Body() data: CreateSupplierDto) {
    return this.suppliersService.create(data);
  }

  @Put(':id')
  @RequirePermissions('suppliers.update')
  @ApiOperation({ summary: 'Обновить производителя' })
  @ApiResponse({ status: 200, description: 'Производитель обновлен' })
  async update(@Param('id') id: string, @Body() data: UpdateSupplierDto) {
    return this.suppliersService.update(id, data);
  }

  @Delete(':id')
  @RequirePermissions('suppliers.delete')
  @ApiOperation({ summary: 'Удалить производителя' })
  @ApiResponse({ status: 200, description: 'Производитель удален' })
  async remove(@Param('id') id: string) {
    return this.suppliersService.remove(id);
  }
}