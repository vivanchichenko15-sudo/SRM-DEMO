import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
import { Request } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { QuotationsService } from './quotations.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateQuotationDto, UpdateQuotationDto } from './dto/quotations.dto';

@ApiTags('quotations')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('quotations')
export class QuotationsController {
  constructor(private quotationsService: QuotationsService) {}

  @Get()
  @RequirePermissions('quotations.read')
  @ApiOperation({ summary: 'Получить все КП' })
  @ApiQuery({ name: 'supplierId', required: false })
  @ApiResponse({ status: 200, description: 'Список коммерческих предложений' })
  async findAll(@Query('supplierId') supplierId?: string) {
    return this.quotationsService.findAll(supplierId);
  }

  @Get(':id')
  @RequirePermissions('quotations.read')
  @ApiOperation({ summary: 'Получить КП по ID' })
  @ApiResponse({ status: 200, description: 'Коммерческое предложение' })
  @ApiResponse({ status: 404, description: 'КП не найдено' })
  async findOne(@Param('id') id: string) {
    return this.quotationsService.findOne(id);
  }

  @Get(':id/versions')
  @RequirePermissions('quotations.read')
  @ApiOperation({ summary: 'Версии КП' })
  async listVersions(@Param('id') id: string) {
    return this.quotationsService.listVersions(id);
  }

  @Post()
  @RequirePermissions('quotations.create')
  @ApiOperation({ summary: 'Создать КП' })
  @ApiResponse({ status: 201, description: 'КП создано' })
  async create(@Body() data: CreateQuotationDto) {
    return this.quotationsService.create(data);
  }

  @Put(':id')
  @RequirePermissions('quotations.update')
  @ApiOperation({ summary: 'Обновить КП' })
  @ApiResponse({ status: 200, description: 'КП обновлено' })
  @ApiResponse({ status: 404, description: 'КП не найдено' })
  async update(
    @Param('id') id: string,
    @Body() data: UpdateQuotationDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.quotationsService.update(id, data, req.user?.id);
  }

  @Delete(':id')
  @RequirePermissions('quotations.delete')
  @ApiOperation({ summary: 'Удалить КП' })
  @ApiResponse({ status: 200, description: 'КП удалено' })
  @ApiResponse({ status: 404, description: 'КП не найдено' })
  async remove(
    @Param('id') id: string,
    @Req() req: Request & { user?: { id?: string; role?: string } },
  ) {
    return this.quotationsService.remove(id, req.user?.role === 'admin');
  }
}