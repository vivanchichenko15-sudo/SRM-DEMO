import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateNodeDto, UpdateNodeDto } from './dto/nodes.dto';

@Injectable()
export class NodesService {
  constructor(private prisma: PrismaService) {}

  async findAll(modelId?: string) {
    const where = modelId ? { modelId } : {};

    return this.prisma.node.findMany({
      where,
      include: {
        model: {
          select: {
            id: true,
            name: true,
            code: true,
            generation: { select: { id: true, code: true, name: true } },
          },
        },
        subnodes: {
          include: {
            _count: {
              select: { items: true },
            },
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async findOne(id: string) {
    const node = await this.prisma.node.findUnique({
      where: { id },
      include: {
        model: {
          select: {
            id: true,
            name: true,
            code: true,
            generation: { select: { id: true, code: true, name: true } },
          },
        },
        subnodes: {
          include: {
            items: true,
            children: true,
          },
        },
      },
    });

    if (!node) {
      throw new NotFoundException('Узел не найден');
    }

    return node;
  }

  async create(data: CreateNodeDto) {
    return this.prisma.node.create({
      data: {
        modelId: data.modelId,
        name: data.name,
        description: data.description,
        code: data.code,
        revision: data.revision,
        itemType: data.itemType,
        material: data.material,
        finish: data.finish,
        revisionStatus: data.revisionStatus,
        revisionApplicability: data.revisionApplicability,
        quantity: data.quantity,
        unitMass: data.unitMass,
        assemblyMass: data.assemblyMass,
        isComposite: data.isComposite,
        overallLength: data.overallLength,
        overallWidth: data.overallWidth,
        overallHeight: data.overallHeight,
        lastModifiedAt: data.lastModifiedAt,
        level: data.level,
        sortOrder: data.sortOrder,
      },
      include: {
        model: {
          select: {
            id: true,
            name: true,
            code: true,
            generation: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });
  }

  async update(id: string, data: UpdateNodeDto) {
    const node = await this.prisma.node.findUnique({
      where: { id },
    });

    if (!node) {
      throw new NotFoundException('Узел не найден');
    }

    return this.prisma.node.update({
      where: { id },
      data: {
        name: data.name,
        description: data.description,
        code: data.code,
        revision: data.revision,
        itemType: data.itemType,
        material: data.material,
        finish: data.finish,
        revisionStatus: data.revisionStatus,
        revisionApplicability: data.revisionApplicability,
        quantity: data.quantity,
        unitMass: data.unitMass,
        assemblyMass: data.assemblyMass,
        isComposite: data.isComposite,
        overallLength: data.overallLength,
        overallWidth: data.overallWidth,
        overallHeight: data.overallHeight,
        lastModifiedAt: data.lastModifiedAt,
        level: data.level,
        sortOrder: data.sortOrder,
      },
      include: {
        model: {
          select: {
            id: true,
            name: true,
            code: true,
            generation: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });
  }

  async remove(id: string) {
    const node = await this.prisma.node.findUnique({
      where: { id },
    });

    if (!node) {
      throw new NotFoundException('Узел не найден');
    }

    return this.prisma.node.delete({
      where: { id },
    });
  }
}