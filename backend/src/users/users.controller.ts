import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateUserDto, UpdateUserDto, ResetPasswordDto } from './dto/users.dto';

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get()
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Получить всех пользователей' })
  @ApiResponse({ status: 200, description: 'Список пользователей' })
  async findAll() {
    return this.usersService.findAll();
  }

  @Get('statistics')
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Получить статистику по пользователям' })
  @ApiResponse({ status: 200, description: 'Статистика пользователей' })
  async getStatistics() {
    return this.usersService.getStatistics();
  }

  @Get(':id')
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Получить пользователя по ID' })
  @ApiResponse({ status: 200, description: 'Пользователь' })
  @ApiResponse({ status: 404, description: 'Пользователь не найден' })
  async findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Post()
  @RequirePermissions('users.create')
  @ApiOperation({ summary: 'Создать нового пользователя' })
  @ApiResponse({ status: 201, description: 'Пользователь создан' })
  @ApiResponse({ status: 400, description: 'Невалидные данные' })
  @ApiResponse({ status: 409, description: 'Пользователь уже существует' })
  async create(@Body() data: CreateUserDto) {
    return this.usersService.create(data);
  }

  @Put(':id')
  @RequirePermissions('users.update')
  @ApiOperation({ summary: 'Обновить пользователя' })
  @ApiResponse({ status: 200, description: 'Пользователь обновлен' })
  @ApiResponse({ status: 404, description: 'Пользователь не найден' })
  @ApiResponse({ status: 409, description: 'Email уже используется' })
  async update(@Param('id') id: string, @Body() data: UpdateUserDto) {
    return this.usersService.update(id, data);
  }

  @Delete(':id')
  @RequirePermissions('users.delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Удалить пользователя' })
  @ApiResponse({ status: 200, description: 'Пользователь удален' })
  @ApiResponse({ status: 400, description: 'Нельзя удалить последнего админа' })
  @ApiResponse({ status: 404, description: 'Пользователь не найден' })
  async remove(@Param('id') id: string) {
    return this.usersService.remove(id);
  }

  @Patch(':id/approve')
  @RequirePermissions('users.approve')
  @ApiOperation({ summary: 'Подтвердить пользователя' })
  @ApiResponse({ status: 200, description: 'Пользователь подтвержден' })
  @ApiResponse({ status: 404, description: 'Пользователь не найден' })
  async approve(@Param('id') id: string) {
    return this.usersService.approve(id);
  }

  @Patch(':id/reject')
  @RequirePermissions('users.approve')
  @ApiOperation({ summary: 'Отклонить пользователя' })
  @ApiResponse({ status: 200, description: 'Пользователь отклонен' })
  @ApiResponse({ status: 404, description: 'Пользователь не найден' })
  async reject(@Param('id') id: string) {
    return this.usersService.reject(id);
  }

  @Patch(':id/deactivate')
  @RequirePermissions('users.update')
  @ApiOperation({ summary: 'Деактивировать пользователя' })
  @ApiResponse({ status: 200, description: 'Пользователь деактивирован' })
  @ApiResponse({ status: 404, description: 'Пользователь не найден' })
  async deactivate(@Param('id') id: string) {
    return this.usersService.deactivate(id);
  }

  @Patch(':id/activate')
  @RequirePermissions('users.update')
  @ApiOperation({ summary: 'Активировать пользователя' })
  @ApiResponse({ status: 200, description: 'Пользователь активирован' })
  @ApiResponse({ status: 404, description: 'Пользователь не найден' })
  async activate(@Param('id') id: string) {
    return this.usersService.activate(id);
  }

  @Post(':id/reset-password')
  @RequirePermissions('users.update')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Сбросить пароль пользователя' })
  @ApiResponse({ status: 200, description: 'Пароль сброшен' })
  @ApiResponse({ status: 400, description: 'Невалидный пароль' })
  @ApiResponse({ status: 404, description: 'Пользователь не найден' })
  async resetPassword(@Param('id') id: string, @Body() body: ResetPasswordDto) {
    return this.usersService.resetPassword(id, body.newPassword);
  }
}