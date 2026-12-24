import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, Req } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateNotificationDto } from './dto/notifications.dto';

@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Получить уведомления текущего пользователя' })
  @ApiQuery({ name: 'userId', required: false })
  async findAll(@Req() req, @Query('userId') userId?: string) {
    const targetUserId = req.user.role === 'admin' && userId ? userId : req.user.id;
    return this.notificationsService.findAll(targetUserId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Получить уведомление по ID' })
  async findOne(@Param('id') id: string) {
    return this.notificationsService.findOne(id);
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Пересчитать уведомления о просрочках и изменениях' })
  async refresh(@Req() req) {
    return this.notificationsService.refreshAlerts(req.user.id);
  }

  @Post()
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Создать уведомление' })
  async create(@Req() req, @Body() data: CreateNotificationDto) {
    return this.notificationsService.create({ ...data, userId: data.userId ?? req.user.id });
  }

  @Post(':id/read')
  @ApiOperation({ summary: 'Отметить как прочитанное' })
  async markAsRead(@Param('id') id: string) {
    return this.notificationsService.markAsRead(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Удалить уведомление' })
  async remove(@Param('id') id: string) {
    return this.notificationsService.remove(id);
  }
}