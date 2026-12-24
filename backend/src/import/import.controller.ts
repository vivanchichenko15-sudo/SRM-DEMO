import { Controller, Get, Post, Param, Query, Body, UploadedFile, UseInterceptors, UseGuards, BadRequestException, Req, Res } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes, ApiQuery } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { ImportService } from './import.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

@ApiTags('import')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller()
export class ImportController {
  constructor(private importService: ImportService) {}

  @Post('import/nx/:projectId/preview')
  @RequirePermissions('import.execute')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Предпросмотр импорта: заголовки файла и автосопоставление с полями системы' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: 'Колонки файла, сопоставление и пример строк' })
  async previewFromNX(
    @Param('projectId') projectId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Файл не загружен');
    }

    return this.importService.previewFile(projectId, file.buffer, file.originalname);
  }

  @Post('import/nx/:projectId')
  @RequirePermissions('import.execute')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Импорт спецификации из NX (Excel/CSV)' })
  @ApiConsumes('multipart/form-data')
  @ApiQuery({ name: 'modelId', required: false, description: 'Модель-получатель спецификации' })
  @ApiResponse({ status: 201, description: 'Спецификация импортирована' })
  async importFromNX(
    @Param('projectId') projectId: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('modelId') modelId?: string,
    @Body() body?: { mapping?: string },
    @Req() req?: Request & { user?: { id?: string } },
  ) {
    if (!file) {
      throw new BadRequestException('Файл не загружен');
    }

    return this.importService.importFromExcel(
      projectId,
      file.buffer,
      modelId,
      file.originalname,
      body?.mapping,
      req?.user?.id,
    );
  }

  @Get('models/:modelId/spec-imports')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'История выгрузок спецификации модели' })
  async listImports(@Param('modelId') modelId: string) {
    return this.importService.listImports(modelId);
  }

  @Get('models/:modelId/spec-imports/compare')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Сравнение двух выгрузок спецификации' })
  async compareImports(
    @Param('modelId') modelId: string,
    @Query('baseId') baseId: string,
    @Query('targetId') targetId: string,
  ) {
    if (!baseId || !targetId) throw new BadRequestException('Укажите baseId и targetId');
    return this.importService.compareImports(modelId, baseId, targetId);
  }

  @Get('models/:modelId/spec-imports/compare/export')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Экспорт сравнения выгрузок в Excel' })
  async exportCompare(
    @Param('modelId') modelId: string,
    @Query('baseId') baseId: string,
    @Query('targetId') targetId: string,
    @Res() res: Response,
  ) {
    if (!baseId || !targetId) throw new BadRequestException('Укажите baseId и targetId');
    const { buffer, fileName } = await this.importService.exportCompareChanges(modelId, baseId, targetId);
    this.sendXlsx(res, buffer, fileName);
  }

  @Post('models/:modelId/spec-imports/:importId/restore')
  @RequirePermissions('import.execute')
  @ApiOperation({ summary: 'Восстановить спецификацию из сохранённой выгрузки' })
  async restoreImport(
    @Param('modelId') modelId: string,
    @Param('importId') importId: string,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.importService.restoreImport(modelId, importId, req.user?.id);
  }

  @Get('models/:modelId/spec-imports/:importId/export')
  @RequirePermissions('projects.read')
  @ApiOperation({ summary: 'Экспорт отчёта об изменениях выгрузки в Excel' })
  async exportImportChanges(
    @Param('modelId') modelId: string,
    @Param('importId') importId: string,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.importService.exportImportChanges(modelId, importId);
    this.sendXlsx(res, buffer, fileName);
  }

  private sendXlsx(res: Response, buffer: Buffer, fileName: string) {
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${fileName.replace(/[^\x20-\x7E]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    );
    res.send(buffer);
  }
}