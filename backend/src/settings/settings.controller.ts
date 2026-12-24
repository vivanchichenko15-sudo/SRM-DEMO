import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SettingsService } from './settings.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { UpdateSettingDto } from './dto/settings.dto';

@ApiTags('settings')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('settings')
export class SettingsController {
  constructor(private settingsService: SettingsService) {}

  @Get(':key')
  @RequirePermissions('settings.read')
  @ApiOperation({ summary: 'Получить настройку по ключу' })
  async get(@Param('key') key: string) {
    return this.settingsService.get(key);
  }

  @Put(':key')
  @RequirePermissions('settings.update')
  @ApiOperation({ summary: 'Сохранить настройку по ключу' })
  async set(@Param('key') key: string, @Body() body: UpdateSettingDto) {
    return this.settingsService.set(key, body.value);
  }
}