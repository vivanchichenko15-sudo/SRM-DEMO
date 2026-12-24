import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ensureSpecItemId } from '../common/spec-items';
import { CreateItemDto, UpdateItemDto } from './dto/items.dto';

@Injectable()
export class ItemsService {
  constructor(private prisma: PrismaService) {}

  async findAll(subnodeId?: string) {
    const where = subnodeId ? { subnodeId } : {};

    return this.prisma.item.findMany({
      where,
      include: {
        subnode: {
          select: {
            id: true,
            plmCode: true,
            plmName: true,
            node: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        revisions: {
          orderBy: { changedAt: 'desc' },
          take: 5,
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async findOne(id: string) {
    const item = await this.prisma.item.findUnique({
      where: { id },
      include: {
        subnode: {
          select: {
            id: true,
            plmCode: true,
            plmName: true,
            node: {
              select: {
                id: true,
                name: true,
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
          },
        },
        revisions: {
          orderBy: { changedAt: 'desc' },
        },
        quotationItems: {
          include: {
            quotation: {
              select: {
                id: true,
                quotationNumber: true,
                supplier: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
          },
        },
        purchaseOrderItems: {
          include: {
            purchaseOrder: {
              select: {
                id: true,
                orderNumber: true,
                procurementStatus: true,
              },
            },
          },
        },
        batchItems: {
          include: {
            batch: {
              select: {
                id: true,
                batchNumber: true,
                status: true,
                batchDate: true,
              },
            },
          },
        },
      },
    });

    if (!item) {
      throw new NotFoundException('Элемент не найден');
    }

    return item;
  }

  async create(data: CreateItemDto) {
    const subnode = await this.prisma.subnode.findUnique({
      where: { id: data.subnodeId },
      select: { node: { select: { modelId: true } } },
    });
    const subnodeModelId = subnode?.node?.modelId;
    const revision = data.revision || '00';
    const specItemId = subnodeModelId
      ? await ensureSpecItemId(this.prisma, subnodeModelId, data.decimalNumber, revision)
      : null;
    return this.prisma.item.create({
      data: {
        subnodeId: data.subnodeId,
        specItemId,
        isManual: true,
        linkManual: !!data.link,
        decimalNumber: data.decimalNumber,
        name: data.name,
        revision,
        material: data.material,
        finish: data.finish,
        quantityPerInstance: data.quantityPerInstance ?? 1,
        quantityPerNode: data.quantityPerNode,
        itemType: data.itemType || 'detail',
        status: data.status || 'recommended',
        revisionApplicability: data.revisionApplicability,
        unitMass: data.unitMass,
        assemblyMass: data.assemblyMass,
        isComposite: data.isComposite,
        overallLength: data.overallLength,
        overallWidth: data.overallWidth,
        overallHeight: data.overallHeight,
        lastModifiedAt: data.lastModifiedAt,
        link: data.link,
        comment: data.comment,
        level: data.level,
        sortOrder: data.sortOrder,
      },
      include: {
        subnode: {
          select: {
            id: true,
            plmCode: true,
            plmName: true,
          },
        },
      },
    });
  }

  async update(id: string, data: UpdateItemDto, userId?: string) {
    const item = await this.prisma.item.findUnique({
      where: { id },
      include: { subnode: { select: { node: { select: { modelId: true } } } } },
    });

    if (!item) {
      throw new NotFoundException('Элемент не найден');
    }

    if (data.revision && data.revision !== item.revision) {
      await this.prisma.itemRevision.create({
        data: {
          itemId: id,
          oldRevision: item.revision,
          newRevision: data.revision,
          changeType: 'changed',
        },
      });
    }

    const linkChanged = data.link !== undefined && data.link !== item.link;
    const logFields: (keyof UpdateItemDto)[] = [
      'decimalNumber',
      'name',
      'revision',
      'material',
      'finish',
      'quantityPerInstance',
      'itemType',
      'link',
      'comment',
    ];
    const logs = logFields
      .filter((field) => data[field] !== undefined && data[field] !== (item as any)[field])
      .map((field) => ({
        userId: userId || null,
        modelId: item.subnode?.node?.modelId || null,
        entityType: 'item',
        entityId: id,
        action: 'update',
        fieldName: String(field),
        oldValue: (item as any)[field] === null || (item as any)[field] === undefined ? null : String((item as any)[field]),
        newValue: data[field] === null || data[field] === undefined ? null : String(data[field]),
      }));
    if (logs.length) {
      await this.prisma.changeLog.createMany({ data: logs });
    }

    const modelId = item.subnode?.node?.modelId;
    const nextDecimalNumber = data.decimalNumber ?? item.decimalNumber;
    const nextRevision = data.revision ?? item.revision;
    const specIdentityChanged =
      nextDecimalNumber !== item.decimalNumber || nextRevision !== item.revision || !item.specItemId;
    const nextSpecItemId =
      specIdentityChanged && modelId
        ? await ensureSpecItemId(this.prisma, modelId, nextDecimalNumber, nextRevision)
        : undefined;

    return this.prisma.item.update({
      where: { id },
      data: {
        ...(linkChanged ? { linkManual: true } : {}),
        ...(nextSpecItemId !== undefined ? { specItemId: nextSpecItemId } : {}),
        decimalNumber: data.decimalNumber,
        name: data.name,
        revision: data.revision,
        material: data.material,
        finish: data.finish,
        quantityPerInstance: data.quantityPerInstance,
        quantityPerNode: data.quantityPerNode,
        itemType: data.itemType,
        status: data.status,
        revisionApplicability: data.revisionApplicability,
        unitMass: data.unitMass,
        assemblyMass: data.assemblyMass,
        isComposite: data.isComposite,
        overallLength: data.overallLength,
        overallWidth: data.overallWidth,
        overallHeight: data.overallHeight,
        lastModifiedAt: data.lastModifiedAt,
        link: data.link,
        comment: data.comment,
        level: data.level,
        sortOrder: data.sortOrder,
      },
      include: {
        subnode: {
          select: {
            id: true,
            plmCode: true,
            plmName: true,
          },
        },
      },
    });
  }

  async remove(id: string) {
    const item = await this.prisma.item.findUnique({
      where: { id },
    });

    if (!item) {
      throw new NotFoundException('Элемент не найден');
    }

    return this.prisma.item.delete({
      where: { id },
    });
  }
}