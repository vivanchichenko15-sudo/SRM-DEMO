import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { RolesService } from './roles.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

@ApiTags('roles')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('roles')
export class RolesController {
  constructor(private rolesService: RolesService) {}

  @Get()
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Получить все роли' })
  @ApiResponse({ status: 200, description: 'Список ролей' })
  async findAll() {
    return this.rolesService.findAll();
  }

  @Get('permissions')
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Получить все разрешения' })
  @ApiResponse({ status: 200, description: 'Список всех разрешений' })
  async getAllPermissions() {
    return this.rolesService.getAllPermissions();
  }

  @Get('matrix')
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Получить матрицу прав (роли × разрешения)' })
  @ApiResponse({ status: 200, description: 'Матрица прав' })
  async getPermissionsMatrix() {
    return this.rolesService.getPermissionsMatrix();
  }

  @Get(':id')
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Получить роль по ID' })
  @ApiResponse({ status: 200, description: 'Роль' })
  @ApiResponse({ status: 404, description: 'Роль не найдена' })
  async findOne(@Param('id') id: string) {
    return this.rolesService.findOne(id);
  }
}