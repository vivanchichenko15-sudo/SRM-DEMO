import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AgentsService } from './agents.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateAgentDto, UpdateAgentDto } from './dto/agents.dto';

@ApiTags('agents')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('agents')
export class AgentsController {
  constructor(private agentsService: AgentsService) {}

  @Get()
  @RequirePermissions('suppliers.read')
  @ApiOperation({ summary: 'Получить всех агентов' })
  @ApiResponse({ status: 200, description: 'Список агентов' })
  async findAll() {
    return this.agentsService.findAll();
  }

  @Get(':id')
  @RequirePermissions('suppliers.read')
  @ApiOperation({ summary: 'Получить агента по ID' })
  @ApiResponse({ status: 200, description: 'Агент' })
  async findOne(@Param('id') id: string) {
    return this.agentsService.findOne(id);
  }

  @Post()
  @RequirePermissions('suppliers.create')
  @ApiOperation({ summary: 'Создать агента' })
  @ApiResponse({ status: 201, description: 'Агент создан' })
  async create(@Body() data: CreateAgentDto) {
    return this.agentsService.create(data);
  }

  @Put(':id')
  @RequirePermissions('suppliers.update')
  @ApiOperation({ summary: 'Обновить агента' })
  @ApiResponse({ status: 200, description: 'Агент обновлён' })
  async update(@Param('id') id: string, @Body() data: UpdateAgentDto) {
    return this.agentsService.update(id, data);
  }

  @Delete(':id')
  @RequirePermissions('suppliers.delete')
  @ApiOperation({ summary: 'Удалить агента' })
  @ApiResponse({ status: 200, description: 'Агент удалён' })
  async remove(@Param('id') id: string) {
    return this.agentsService.remove(id);
  }
}
