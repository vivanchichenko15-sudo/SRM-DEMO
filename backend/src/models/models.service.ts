import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateModelDto, UpdateModelDto } from './dto/models.dto';
import {
  buildVersionLabel,
  parseLegacyVersionCode,
  refreshVersionAutoSerials,
} from '../common/model-structure';

const modelInclude = {
  project: { select: { id: true, name: true, code: true } },
  generation: { select: { id: true, code: true, name: true } },
  instances: {
    orderBy: [{ code: 'asc' as const }],
    include: { wave: { select: { id: true, waveNumber: true, status: true } } },
  },
};

@Injectable()
export class ModelsService {
  constructor(private prisma: PrismaService) {}

  private withFullCode<T extends { code: string; project?: { code: string } | null; generation?: { code: string } | null }>(model: T) {
    return {
      ...model,
      fullCode: buildVersionLabel(model.project?.code, model.generation?.code, model.code),
    };
  }

  async findAll(projectId?: string, generationId?: string) {
    const where: any = {};
    if (projectId) where.projectId = projectId;
    if (generationId) where.generationId = generationId;

    const models = await this.prisma.model.findMany({
      where,
      include: {
        ...modelInclude,
        nodes: { select: { id: true, name: true } },
        waves: {
          select: {
            id: true,
            waveNumber: true,
            instancesCount: true,
            status: true,
            isSupplementary: true,
          },
        },
        _count: { select: { nodes: true, waves: true, instances: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return models.map((model) => this.withFullCode(model));
  }

  async findOne(id: string) {
    const model = await this.prisma.model.findUnique({
      where: { id },
      include: {
        ...modelInclude,
        nodes: {
          include: {
            subnodes: {
              include: {
                items: true,
              },
            },
          },
        },
        waves: { include: { instances: { orderBy: { code: 'asc' } } } },
        _count: { select: { nodes: true, waves: true, instances: true } },
      },
    });

    if (!model) {
      throw new NotFoundException('Версия модели не найдена');
    }

    return this.withFullCode(model);
  }

  async create(data: CreateModelDto) {
    if (!data.generationId && !data.projectId) {
      throw new BadRequestException('Укажите generationId или projectId');
    }

    let generationId = data.generationId;
    let projectId = data.projectId;
    let code = data.code.trim();

    return this.prisma.$transaction(async (tx) => {
      if (!generationId) {
        const project = await tx.project.findUnique({ where: { id: projectId! } });
        if (!project) throw new NotFoundException('Проект не найден');
        const parsed = parseLegacyVersionCode(code, project.code);
        let generation = await tx.modelGeneration.findUnique({
          where: { projectId_code: { projectId: project.id, code: parsed.generationCode } },
        });
        if (!generation) {
          generation = await tx.modelGeneration.create({
            data: {
              projectId: project.id,
              code: parsed.generationCode,
              name: `Модель ${project.code}${parsed.generationCode}`,
            },
          });
        }
        generationId = generation.id;
        projectId = project.id;
        code = parsed.versionCode;
      } else {
        const generation = await tx.modelGeneration.findUnique({ where: { id: generationId } });
        if (!generation) throw new NotFoundException('Модель (поколение) не найдена');
        if (projectId && projectId !== generation.projectId) {
          throw new BadRequestException('Версия должна принадлежать тому же проекту, что и модель');
        }
        projectId = generation.projectId;
      }

      let finalCode = code;
      const duplicate = await tx.model.findUnique({
        where: { generationId_code: { generationId: generationId!, code: finalCode } },
      });
      if (duplicate) {
        throw new BadRequestException(`Версия с кодом ${finalCode} уже существует в этой модели`);
      }

      const created = await tx.model.create({
        data: {
          projectId: projectId!,
          generationId: generationId!,
          name: data.name.trim(),
          code: finalCode,
          description: data.description,
          status: data.status || 'planning',
          deadlineDate: data.deadlineDate,
        },
        include: modelInclude,
      });
      return this.withFullCode(created);
    });
  }

  async update(id: string, data: UpdateModelDto) {
    const model = await this.prisma.model.findUnique({ where: { id } });
    if (!model) throw new NotFoundException('Версия модели не найдена');

    return this.prisma.$transaction(async (tx) => {
      let generationId = data.generationId ?? model.generationId;

      if (data.generationId && data.generationId !== model.generationId) {
        const generation = await tx.modelGeneration.findUnique({ where: { id: data.generationId } });
        if (!generation) throw new NotFoundException('Модель (поколение) не найдена');
        if (generation.projectId !== model.projectId) {
          throw new BadRequestException('Версия должна принадлежать тому же проекту, что и модель');
        }
        generationId = generation.id;
      }

      if (data.code !== undefined && data.code.trim() !== model.code || generationId !== model.generationId) {
        const nextCode = data.code !== undefined ? data.code.trim() : model.code;
        const duplicate = await tx.model.findUnique({
          where: { generationId_code: { generationId, code: nextCode } },
        });
        if (duplicate && duplicate.id !== id) {
          throw new BadRequestException(`Версия с кодом ${nextCode} уже существует в этой модели`);
        }
      }

      const updated = await tx.model.update({
        where: { id },
        data: {
          generationId,
          name: data.name !== undefined ? data.name.trim() : undefined,
          code: data.code !== undefined ? data.code.trim() : undefined,
          description: data.description,
          status: data.status,
          deadlineDate: data.deadlineDate,
        },
        include: modelInclude,
      });

      if (
        (data.code !== undefined && data.code.trim() !== model.code) ||
        generationId !== model.generationId
      ) {
        await refreshVersionAutoSerials(tx, id);
      }

      return this.withFullCode(updated);
    });
  }

  async remove(id: string) {
    const model = await this.prisma.model.findUnique({ where: { id } });
    if (!model) throw new NotFoundException('Версия модели не найдена');
    return this.prisma.model.delete({ where: { id } });
  }
}
