import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { ProcurementService } from './procurement.service';
import {
  AddPartListLinesDto,
  CreatePartListDto,
  CreateQuoteRequestDto,
  SelectQuotationDto,
  SaveProcurementDecisionDto,
  UpdatePartListDto,
  UpdatePartListLineDto,
  UpdateQuoteRequestDto,
  UpdateRecipientDto,
} from './dto/procurement.dto';

@ApiTags('procurement')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller()
export class ProcurementController {
  constructor(private readonly service: ProcurementService) {}

  @Get('part-lists')
  @RequirePermissions('waves.read')
  findAll(@Query('projectId') projectId?: string, @Query('status') status?: string) {
    return this.service.findAll(projectId, status);
  }

  @Get('part-lists/:id')
  @RequirePermissions('waves.read')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Get('part-lists/:id/workflow')
  @RequirePermissions('waves.read')
  getWorkflow(@Param('id') id: string) {
    return this.service.getWorkflow(id);
  }

  @Get('part-lists/:id/versions')
  @RequirePermissions('waves.read')
  listVersions(@Param('id') id: string) {
    return this.service.listVersions(id);
  }

  @Post('part-lists')
  @RequirePermissions('waves.create')
  create(@Body() dto: CreatePartListDto, @Req() req: Request & { user?: { id?: string } }) {
    return this.service.create(dto, req.user?.id);
  }

  @Put('part-lists/:id')
  @RequirePermissions('waves.update')
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePartListDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.update(id, dto, req.user?.id);
  }

  @Delete('part-lists/:id')
  @RequirePermissions('waves.delete')
  remove(
    @Param('id') id: string,
    @Req() req: Request & { user?: { id?: string; role?: string } },
  ) {
    return this.service.remove(id, req.user?.role === 'admin');
  }

  @Post('part-lists/:id/lines')
  @RequirePermissions('waves.update')
  addLines(@Param('id') id: string, @Body() dto: AddPartListLinesDto) {
    return this.service.addLines(id, dto);
  }

  @Put('part-lists/:id/lines/:lineId')
  @RequirePermissions('waves.update')
  updateLine(
    @Param('lineId') lineId: string,
    @Body() dto: UpdatePartListLineDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.updateLine(lineId, dto, req.user?.id);
  }

  @Delete('part-lists/:id/lines/:lineId')
  @RequirePermissions('waves.update')
  deleteLine(@Param('lineId') lineId: string) {
    return this.service.deleteLine(lineId);
  }

  @Post('part-lists/:id/select-quotation')
  @RequirePermissions('waves.update')
  selectQuotation(
    @Param('id') id: string,
    @Body() dto: SelectQuotationDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.selectQuotation(id, dto, req.user?.id);
  }

  @Put('part-lists/:id/decision')
  @RequirePermissions('waves.update')
  saveDecision(
    @Param('id') id: string,
    @Body() dto: SaveProcurementDecisionDto,
    @Req() req: Request & { user?: { id?: string } },
  ) {
    return this.service.saveProcurementDecision(id, dto, req.user?.id);
  }

  @Get('procurement/sla-settings')
  @RequirePermissions('projects.read')
  getSlaSettings() {
    return this.service.getSlaSettings();
  }

  @Put('procurement/sla-settings')
  @RequirePermissions('settings.update')
  updateSlaSettings(@Body() body: any) {
    return this.service.updateSlaSettings(body || {});
  }

  @Post('part-lists/:id/quote-requests')
  @RequirePermissions('quotations.create')
  createQuoteRequest(@Param('id') id: string, @Body() dto: CreateQuoteRequestDto) {
    return this.service.createQuoteRequest(id, dto);
  }

  @Post('part-lists/:id/create-orders')
  @RequirePermissions('purchase_orders.create')
  createOrders(@Param('id') id: string, @Req() req: Request & { user?: { id?: string } }) {
    return this.service.createOrdersFromPartList(id, req.user?.id);
  }

  @Get('part-lists/:id/export')
  @RequirePermissions('waves.read')
  async exportPartList(@Param('id') id: string, @Res() res: Response) {
    const { buffer, fileName } = await this.service.exportPartList(id);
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

  @Post('part-lists/:id/files')
  @RequirePermissions('quotations.create')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  attachPartListFile(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('kind') kind?: string,
    @Req() req?: Request & { user?: { id?: string } },
  ) {
    return this.service.attachPartListFile(id, file, kind || 'part_list', req?.user?.id);
  }

  @Post('quote-requests/:id/generate-document')
  @RequirePermissions('quotations.update')
  generateQuoteRequestDocument(@Param('id') id: string) {
    return this.service.regenerateQuoteRequestDocument(id);
  }

  @Get('quote-requests/:id/document-versions')
  @RequirePermissions('quotations.read')
  getQuoteRequestDocumentVersions(@Param('id') id: string) {
    return this.service.getQuoteRequestDocumentVersions(id);
  }

  @Get('currencies/rates')
  @RequirePermissions('projects.read')
  getCurrencyRates() {
    return this.service.getCurrencyRates();
  }

  @Put('currencies/rates')
  @RequirePermissions('settings.update')
  updateCurrencyRates(@Body() body: { rates?: Record<string, number> }) {
    return this.service.updateCurrencyRates(body?.rates || {});
  }

  @Post('currencies/rates/refresh')
  @RequirePermissions('settings.update')
  refreshCurrencyRates() {
    return this.service.refreshCurrencyRates();
  }

  @Put('quote-requests/:id')
  @RequirePermissions('quotations.update')
  updateQuoteRequest(@Param('id') id: string, @Body() dto: UpdateQuoteRequestDto) {
    return this.service.updateQuoteRequest(id, dto);
  }

  @Patch('quote-requests/recipients/:recipientId')
  @RequirePermissions('quotations.update')
  updateRecipient(@Param('recipientId') recipientId: string, @Body() dto: UpdateRecipientDto) {
    return this.service.updateRecipient(recipientId, dto);
  }

  @Delete('quote-requests/:id')
  @RequirePermissions('quotations.delete')
  deleteQuoteRequest(@Param('id') id: string) {
    return this.service.deleteQuoteRequest(id);
  }

  @Post('quote-requests/:id/files')
  @RequirePermissions('quotations.create')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  attachQuoteRequestFile(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('kind') kind?: string,
    @Req() req?: Request & { user?: { id?: string } },
  ) {
    return this.service.attachQuoteRequestFile(id, file, kind || 'rfq', req?.user?.id);
  }

  @Post('quotations/preview-file')
  @RequirePermissions('quotations.create')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  previewQuotationFile(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Файл КП не загружен');
    return this.service.previewQuotationFile(file.buffer, file.originalname || 'quote.xlsx');
  }

  @Post('quotations/:id/import-items')
  @RequirePermissions('quotations.update')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  importQuotationItems(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { mapping?: string; skipUnmatched?: string },
  ) {
    if (!file) throw new BadRequestException('Файл КП не загружен');
    const skipUnmatched = body?.skipUnmatched !== 'false' && body?.skipUnmatched !== '0';
    return this.service.importQuotationItems(id, file, body?.mapping, skipUnmatched);
  }

  @Post('quotations/:id/files')
  @RequirePermissions('quotations.create')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  attachQuotationFile(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('kind') kind?: string,
    @Req() req?: Request & { user?: { id?: string } },
  ) {
    return this.service.attachQuotationFile(id, file, kind || 'quotation', req?.user?.id);
  }

  @Get('procurement/files/:id/download')
  @RequirePermissions('projects.read')
  async downloadFile(@Param('id') id: string, @Res() res: Response) {
    const { file, fullPath } = await this.service.getFile(id);
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.fileName}"; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
    );
    res.sendFile(fullPath);
  }

  @Delete('procurement/files/:id')
  @RequirePermissions('quotations.delete')
  removeFile(@Param('id') id: string) {
    return this.service.removeFile(id);
  }
}
