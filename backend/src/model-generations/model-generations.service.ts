import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateModelGenerationDto, UpdateModelGenerationDto } from './dto/model-generations.dto';
import { refreshVersionAutoSerials } from '../common/model-structure';

@Injectable()
export class ModelGenerationsService {
  constructor(private prisma: PrismaService) {}

  async findAll(projectId?: string) {
    return this.prisma.modelGeneration.findMany({
      where: projectId ? { projectId } : {},
      include: {
        project: { select: { id: true, name: true, code: true } },
        versions: {
          orderBy: { createdAt: 'asc' },
          include: {
            generation: { select: { id: true, code: true, name: true } },
            project: { select: { id: true, name: true, code: true } },
            instances: { orderBy: { code: 'asc' } },
            _count: { select: { nodes: true, waves: true, instances: true, partLists: true } },
          },
        },
      },
      orderBy: [{ code: 'asc' }],
    });
  }

  async create(dto: CreateModelGenerationDto) {
    const project = await this.prisma.project.findUnique({ where: { id: dto.projectId } });
    if (!project) throw new NotFoundException('Проект не найден');
    const code = dto.code.trim();
    const exists = await this.prisma.modelGeneration.findUnique({
      where: { projectId_code: { projectId: dto.projectId, code } },
    });
    if (exists) throw new BadRequestException(`Модель с кодом ${project.code}${code} уже существует в проекте`);
    return this.prisma.modelGeneration.create({
      data: {
        projectId: dto.projectId,
        code,
        name: dto.name?.trim() || `Модель ${project.code}${code}`,
        description: dto.description?.trim() || null,
      },
      include: { project: { select: { id: true, name: true, code: true } }, versions: true },
    });
  }

  async update(id: string, dto: UpdateModelGenerationDto) {
    const generation = await this.prisma.modelGeneration.findUnique({
      where: { id },
      include: { versions: { select: { id: true } } },
    });
    if (!generation) throw new NotFoundException('Модель (поколение) не найдена');

    if (dto.code !== undefined) {
      const code = dto.code.trim();
      if (code !== generation.code) {
        const exists = await this.prisma.modelGeneration.findUnique({
          where: { projectId_code: { projectId: generation.projectId, code } },
        });
        if (exists) throw new BadRequestException(`Модель с кодом ${code} уже существует в проекте`);
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.modelGeneration.update({
        where: { id },
        data: {
          code: dto.code !== undefined ? dto.code.trim() : undefined,
          name: dto.name !== undefined ? dto.name.trim() : undefined,
          description: dto.description !== undefined ? dto.description.trim() || null : undefined,
        },
      });
      if (dto.code !== undefined && dto.code.trim() !== generation.code) {
        for (const version of generation.versions) {
          await refreshVersionAutoSerials(tx, version.id);
        }
      }
      return updated;
    });
  }

  async remove(id: string) {
    const generation = await this.prisma.modelGeneration.findUnique({
      where: { id },
      include: { _count: { select: { versions: true } } },
    });
    if (!generation) throw new NotFoundException('Модель (поколение) не найдена');
    if (generation._count.versions > 0) {
      throw new BadRequestException('Нельзя удалить модель, у которой есть версии. Сначала удалите версии.');
    }
    return this.prisma.modelGeneration.delete({ where: { id } });
  }
}
