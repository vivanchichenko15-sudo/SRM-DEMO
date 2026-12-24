import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { CreateContractDto, UpdateContractDto } from './dto/contracts.dto';

const ALLOWED_CONTRACT_EXTENSIONS = ['.pdf', '.xls', '.xlsx'];

@Injectable()
export class ContractsService {
  constructor(private prisma: PrismaService) {}

  private readonly include = {
    partList: {
      select: {
        id: true,
        number: true,
        project: { select: { id: true, name: true, code: true } },
        model: {
          select: {
            id: true,
            name: true,
            code: true,
            generation: { select: { id: true, code: true, name: true } },
          },
        },
      },
    },
    quotation: {
      select: {
        id: true,
        quotationNumber: true,
        totalAmount: true,
        currency: true,
        supplier: { select: { id: true, name: true } },
      },
    },
    supplier: { select: { id: true, name: true } },
    files: { orderBy: { createdAt: 'desc' as const } },
  };

  private uploadDir() {
    const dir = path.join(process.cwd(), 'uploads', 'procurement');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  private linkedOrdersWhere(contract: { partListId?: string | null; quotationId?: string | null }) {
    const OR: Array<{ partListId?: string; quotationId?: string }> = [];
    if (contract.partListId) OR.push({ partListId: contract.partListId });
    if (contract.quotationId) OR.push({ quotationId: contract.quotationId });
    return OR.length ? { OR } : null;
  }

  private async syncOrderStatus(
    contract: { partListId?: string | null; quotationId?: string | null },
    status: string,
    userId?: string,
  ) {
    const where = this.linkedOrdersWhere(contract);
    if (!where) return;
    const orders = await this.prisma.purchaseOrder.findMany({
      where,
      select: { id: true, contractStatus: true },
    });
    for (const order of orders) {
      if (order.contractStatus === status) continue;
      await this.prisma.$transaction([
        this.prisma.purchaseOrder.update({
          where: { id: order.id },
          data: { contractStatus: status },
        }),
        this.prisma.purchaseOrderStatusHistory.create({
          data: {
            purchaseOrderId: order.id,
            track: 'contract',
            status,
            source: 'system',
            comment: 'Статус договора синхронизирован с блоком «Договор»',
            changedById: userId || null,
          },
        }),
      ]);
    }
  }

  private async resolveLinks(dto: { partListId?: string; quotationId?: string; supplierId?: string }) {
    let quotationId = dto.quotationId || null;
    let supplierId = dto.supplierId || null;
    if (dto.partListId) {
      const partList = await this.prisma.partList.findUnique({
        where: { id: dto.partListId },
        include: { decision: true },
      });
      if (!partList) throw new NotFoundException('Part List не найден');
      const selectedQuotationId = partList.decision?.selectedQuotationId || partList.selectedQuotationId;
      if (!quotationId && selectedQuotationId) quotationId = selectedQuotationId;
    }
    if (quotationId) {
      const quotation = await this.prisma.quotation.findUnique({ where: { id: quotationId } });
      if (!quotation) {
        if (dto.quotationId) throw new BadRequestException('КП не найдено');
      } else {
        supplierId = supplierId || quotation.supplierId;
      }
    }
    return { quotationId, supplierId };
  }

  async findAll() {
    return this.prisma.contract.findMany({
      include: this.include,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const contract = await this.prisma.contract.findUnique({ where: { id }, include: this.include });
    if (!contract) throw new NotFoundException('Договор не найден');
    return contract;
  }

  async create(dto: CreateContractDto, userId?: string) {
    if (dto.partListId) {
      const existing = await this.prisma.contract.findUnique({ where: { partListId: dto.partListId } });
      if (existing) throw new BadRequestException('Договор для этого Part List уже создан');
    }
    const links = await this.resolveLinks(dto);
    const created = await this.prisma.contract.create({
      data: {
        partListId: dto.partListId || null,
        quotationId: links.quotationId,
        supplierId: links.supplierId,
        number: dto.number?.trim() || null,
        receivedAt: dto.receivedAt ? new Date(dto.receivedAt) : null,
        status: dto.status || 'in_progress',
        notes: dto.notes?.trim() || null,
        createdById: userId || null,
      },
      include: this.include,
    });
    await this.syncOrderStatus(created, created.status, userId);
    return created;
  }

  async update(id: string, dto: UpdateContractDto, userId?: string) {
    const contract = await this.prisma.contract.findUnique({ where: { id } });
    if (!contract) throw new NotFoundException('Договор не найден');
    const data: Record<string, unknown> = {};
    if (dto.number !== undefined) data.number = dto.number === null ? null : dto.number.trim() || null;
    if (dto.receivedAt !== undefined) data.receivedAt = dto.receivedAt ? new Date(dto.receivedAt) : null;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.notes !== undefined) data.notes = dto.notes === null ? null : dto.notes.trim() || null;
    const updated = await this.prisma.contract.update({ where: { id }, data, include: this.include });
    if (dto.status !== undefined && updated.status !== contract.status) {
      await this.syncOrderStatus(updated, updated.status, userId);
    }
    return updated;
  }

  async remove(id: string) {
    const contract = await this.prisma.contract.findUnique({ where: { id }, include: { files: true } });
    if (!contract) throw new NotFoundException('Договор не найден');
    for (const file of contract.files) {
      try {
        const fullPath = path.join(this.uploadDir(), file.path);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      } catch {
        // ignore disk cleanup errors
      }
    }
    const where = this.linkedOrdersWhere(contract);
    if (where) {
      await this.prisma.purchaseOrder.updateMany({
        where: { ...where, contractStatus: contract.status },
        data: { contractStatus: 'not_started' },
      });
    }
    return this.prisma.contract.delete({ where: { id } });
  }

  async attachFile(contractId: string, file: Express.Multer.File, userId?: string) {
    if (!file) throw new BadRequestException('Файл не загружен');
    const contract = await this.prisma.contract.findUnique({ where: { id: contractId } });
    if (!contract) throw new NotFoundException('Договор не найден');
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_CONTRACT_EXTENSIONS.includes(ext)) {
      throw new BadRequestException('Допустимы только файлы Excel (.xls, .xlsx) и PDF');
    }
    const dir = this.uploadDir();
    const fileName = `${randomUUID()}${ext}`;
    fs.writeFileSync(path.join(dir, fileName), file.buffer);
    return this.prisma.procurementFile.create({
      data: {
        contractId,
        kind: 'contract',
        fileName,
        originalName: file.originalname || fileName,
        mimeType: file.mimetype || 'application/octet-stream',
        size: file.size ?? file.buffer.length,
        path: fileName,
        uploadedById: userId || null,
      },
    });
  }
}
