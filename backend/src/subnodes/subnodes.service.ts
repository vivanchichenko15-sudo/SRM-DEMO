import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSubnodeDto, UpdateSubnodeDto } from './dto/subnodes.dto';

@Injectable()
export class SubnodesService {
  constructor(private prisma: PrismaService) {}

  async findAll(nodeId?: string) {
    const where = nodeId ? { nodeId } : {};

    return this.prisma.subnode.findMany({
      where,
      include: {
        node: {
          select: {
            id: true,
            name: true,
          },
        },
        items: {
          select: {
            id: true,
            decimalNumber: true,
            name: true,
            revision: true,
            itemType: true,
            sortOrder: true,
          },
        },
        children: true,
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async findOne(id: string) {
    const subnode = await this.prisma.subnode.findUnique({
      where: { id },
      include: {
        node: {
          select: {
            id: true,
            name: true,
          },
        },
        items: true,
        children: {
          include: {
            items: true,
            children: true,
          },
        },
      },
    });

    if (!subnode) {
      throw new NotFoundException('Подсборка не найдена');
    }

    return subnode;
  }

  async create(data: CreateSubnodeDto) {
    return this.prisma.subnode.create({
      data: {
        nodeId: data.nodeId,
        parentId: data.parentId,
        plmCode: data.plmCode,
        plmName: data.plmName,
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
        node: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  async update(id: string, data: UpdateSubnodeDto) {
    const subnode = await this.prisma.subnode.findUnique({
      where: { id },
    });

    if (!subnode) {
      throw new NotFoundException('Подсборка не найдена');
    }

    return this.prisma.subnode.update({
      where: { id },
      data: {
        plmCode: data.plmCode,
        plmName: data.plmName,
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
        node: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  }

  async remove(id: string) {
    const subnode = await this.prisma.subnode.findUnique({
      where: { id },
    });

    if (!subnode) {
      throw new NotFoundException('Подсборка не найдена');
    }

    return this.prisma.subnode.delete({
      where: { id },
    });
  }
}