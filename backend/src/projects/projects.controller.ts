import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { CreateProjectDto, UpdateProjectDto } from './dto/projects.dto';

@ApiTags('projects')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('projects')
export class ProjectsController {
  constructor(private projectsService: ProjectsService) {}

  @Get()
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Получить все проекты' })
  @ApiResponse({ status: 200, description: 'Список проектов' })
  async findAll() {
    return this.projectsService.findAll();
  }

  @Get(':id')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Получить проект по ID' })
  @ApiResponse({ status: 200, description: 'Проект' })
  @ApiResponse({ status: 404, description: 'Проект не найден' })
  async findOne(@Param('id') id: string) {
    return this.projectsService.findOne(id);
  }

  @Post()
  @RequirePermissions('projects.create')
  @ApiOperation({ summary: 'Создать новый проект' })
  @ApiResponse({ status: 201, description: 'Проект создан' })
  @ApiResponse({ status: 400, description: 'Невалидные данные' })
  async create(@Body() data: CreateProjectDto) {
    return this.projectsService.create(data);
  }

  @Put(':id')
  @RequirePermissions('projects.update')
  @ApiOperation({ summary: 'Обновить проект' })
  @ApiResponse({ status: 200, description: 'Проект обновлен' })
  @ApiResponse({ status: 404, description: 'Проект не найден' })
  async update(@Param('id') id: string, @Body() data: UpdateProjectDto) {
    return this.projectsService.update(id, data);
  }

  @Delete(':id')
  @RequirePermissions('projects.delete')
  @ApiOperation({ summary: 'Удалить проект' })
  @ApiResponse({ status: 200, description: 'Проект удален' })
  @ApiResponse({ status: 404, description: 'Проект не найден' })
  async remove(@Param('id') id: string) {
    return this.projectsService.remove(id);
  }
}