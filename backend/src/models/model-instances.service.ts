import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInstanceDto, CreateInstancesBulkDto, UpdateInstanceDto } from './dto/model-instances.dto';
import {
  buildInstanceSerial,
  createInstancesForVersion,
  nextInstanceCode,
  syncWaveInstancesCount,
} from '../common/model-structure';

@Injectable()
export class ModelInstancesService {
  constructor(private prisma: PrismaService) {}

  async findAll(versionId: string) {
    const version = await this.prisma.model.findUnique({ where: { id: versionId }, select: { id: true } });
    if (!version) throw new NotFoundException('Версия модели не найдена');
    return this.prisma.modelInstance.findMany({
      where: { versionId },
      include: { wave: { select: { id: true, waveNumber: true, status: true } } },
      orderBy: [{ code: 'asc' }],
    });
  }

  async create(versionId: string, dto: CreateInstanceDto) {
    return this.prisma.$transaction(async (tx) => {
      const version = await tx.model.findUnique({
        where: { id: versionId },
        include: {
          project: { select: { code: true } },
          generation: { select: { code: true } },
          instances: { select: { code: true } },
        },
      });
      if (!version) throw new NotFoundException('Версия модели не найдена');

      const code = dto.code?.trim() || nextInstanceCode(version.instances.map((instance) => instance.code));
      const duplicateCode = version.instances.some((instance) => instance.code === code);
      if (duplicateCode) throw new BadRequestException(`Экземпляр с номером ${code} уже существует`);

      const manualSerial = dto.serial?.trim() || '';
      const serial = manualSerial || buildInstanceSerial(
        version.project?.code,
        version.generation?.code,
        version.code,
        code,
      );
      const duplicateSerial = await tx.modelInstance.findUnique({ where: { serial }, select: { id: true } });
      if (duplicateSerial) throw new BadRequestException(`Серийный номер ${serial} уже используется`);

      if (dto.waveId) {
        const wave = await tx.wave.findUnique({ where: { id: dto.waveId } });
        if (!wave || wave.modelId !== versionId) {
          throw new BadRequestException('Волна не относится к выбранной версии модели');
        }
      }

      const created = await tx.modelInstance.create({
        data: {
          versionId,
          waveId: dto.waveId || null,
          code,
          name: dto.name?.trim() || null,
          serial,
          serialIsManual: !!manualSerial,
          status: dto.status || 'planned',
          notes: dto.notes?.trim() || null,
        },
        include: { wave: { select: { id: true, waveNumber: true, status: true } } },
      });
      if (created.waveId) await syncWaveInstancesCount(tx, created.waveId);
      return created;
    });
  }

  async createMany(versionId: string, dto: CreateInstancesBulkDto) {
    return this.prisma.$transaction(async (tx) => {
      const version = await tx.model.findUnique({ where: { id: versionId }, select: { id: true } });
      if (!version) throw new NotFoundException('Версия модели не найдена');
      try {
        return await createInstancesForVersion(tx, versionId, dto.count);
      } catch (error) {
        if (error instanceof BadRequestException) throw error;
        throw new BadRequestException((error as Error).message || 'Не удалось создать экземпляры');
      }
    });
  }

  async update(id: string, dto: UpdateInstanceDto) {
    const instance = await this.prisma.modelInstance.findUnique({ where: { id } });
    if (!instance) throw new NotFoundException('Экземпляр не найден');

    return this.prisma.$transaction(async (tx) => {
      const version = await tx.model.findUnique({
        where: { id: instance.versionId },
        include: {
          project: { select: { code: true } },
          generation: { select: { code: true } },
          instances: { select: { id: true, code: true } },
        },
      });
      if (!version) throw new NotFoundException('Версия модели не найдена');

      const nextCode = dto.code !== undefined ? dto.code.trim() : instance.code;
      if (nextCode !== instance.code) {
        const duplicateCode = version.instances.some((other) => other.id !== id && other.code === nextCode);
        if (duplicateCode) throw new BadRequestException(`Экземпляр с номером ${nextCode} уже существует`);
      }

      let nextSerial = instance.serial;
      let serialIsManual = instance.serialIsManual;

      if (dto.serial !== undefined) {
        const manualSerial = dto.serial?.trim() || '';
        if (manualSerial) {
          nextSerial = manualSerial;
          serialIsManual = true;
        } else {
          nextSerial = buildInstanceSerial(
            version.project?.code,
            version.generation?.code,
            version.code,
            nextCode,
          );
          serialIsManual = false;
        }
      } else if (!instance.serialIsManual && nextCode !== instance.code) {
        nextSerial = buildInstanceSerial(
          version.project?.code,
          version.generation?.code,
          version.code,
          nextCode,
        );
        serialIsManual = false;
      }

      if (nextSerial !== instance.serial) {
        const duplicateSerial = await tx.modelInstance.findUnique({ where: { serial: nextSerial }, select: { id: true } });
        if (duplicateSerial && duplicateSerial.id !== id) {
          throw new BadRequestException(`Серийный номер ${nextSerial} уже используется`);
        }
      }

      let nextWaveId = instance.waveId;
      if (dto.waveId !== undefined) {
        if (dto.waveId === null || dto.waveId === '') {
          nextWaveId = null;
        } else {
          const wave = await tx.wave.findUnique({ where: { id: dto.waveId } });
          if (!wave || wave.modelId !== instance.versionId) {
            throw new BadRequestException('Волна не относится к выбранной версии модели');
          }
          nextWaveId = wave.id;
        }
      }

      const updated = await tx.modelInstance.update({
        where: { id },
        data: {
          code: nextCode,
          name: dto.name !== undefined ? (dto.name === null ? null : dto.name.trim() || null) : undefined,
          serial: nextSerial,
          serialIsManual,
          status: dto.status !== undefined ? dto.status : undefined,
          notes: dto.notes !== undefined ? (dto.notes === null ? null : dto.notes.trim() || null) : undefined,
          waveId: nextWaveId,
        },
        include: { wave: { select: { id: true, waveNumber: true, status: true } } },
      });

      if (instance.waveId !== nextWaveId) {
        await syncWaveInstancesCount(tx, instance.waveId);
        await syncWaveInstancesCount(tx, nextWaveId);
      }
      return updated;
    });
  }

  async remove(id: string) {
    const instance = await this.prisma.modelInstance.findUnique({ where: { id } });
    if (!instance) throw new NotFoundException('Экземпляр не найден');
    return this.prisma.$transaction(async (tx) => {
      const removed = await tx.modelInstance.delete({ where: { id } });
      await syncWaveInstancesCount(tx, instance.waveId);
      return removed;
    });
  }
}
