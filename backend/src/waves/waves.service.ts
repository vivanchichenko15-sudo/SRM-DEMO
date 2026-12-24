import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { createInstancesForVersion } from '../common/model-structure';

@Injectable()
export class WavesService {
  constructor(private prisma: PrismaService) {}

  private modelSelect() {
    return {
      id: true,
      name: true,
      code: true,
      generation: { select: { id: true, code: true, name: true } },
      project: { select: { id: true, name: true, code: true } },
    };
  }

  async findAll(modelId?: string) {
    const where = modelId ? { modelId } : {};

    const waves = await this.prisma.wave.findMany({
      where,
      include: {
        model: { select: this.modelSelect() },
        instances: { orderBy: { code: 'asc' } },
        quotations: {
          select: {
            id: true,
            quotationNumber: true,
            status: true,
            quotationDate: true,
            totalAmount: true,
            currency: true,
            currencyRate: true,
            supplier: { select: { id: true, name: true } },
          },
        },
        purchaseOrders: {
          select: {
            id: true,
            orderNumber: true,
            procurementStatus: true,
            orderDate: true,
            totalAmount: true,
            currency: true,
            supplier: { select: { id: true, name: true } },
            quotation: { select: { currencyRate: true } },
            batches: {
              select: {
                id: true,
                batchNumber: true,
                batchDate: true,
                status: true,
                trackingNumber: true,
                totalItems: true,
                receivedItems: true,
                agent: { select: { id: true, name: true } },
                items: {
                  select: {
                    id: true,
                    decimalNumber: true,
                    name: true,
                    quantityExpected: true,
                    quantityReceived: true,
                    status: true,
                  },
                  orderBy: { id: 'asc' as const },
                },
              },
              orderBy: { batchNumber: 'asc' as const },
            },
          },
        },
      },
      orderBy: [{ modelId: 'asc' }, { waveNumber: 'asc' }],
    });

    return waves.map((wave) => ({
      ...wave,
      instancesCount: wave.isSupplementary ? wave.instancesCount : wave.instances.length,
    }));
  }

  async findOne(id: string) {
    const wave = await this.prisma.wave.findUnique({
      where: { id },
      include: {
        model: { select: this.modelSelect() },
        instances: { orderBy: { code: 'asc' } },
        quotations: true,
        purchaseOrders: {
          include: {
            batches: {
              include: {
                items: true,
              },
            },
          },
        },
      },
    });

    if (!wave) {
      throw new NotFoundException('Волна не найдена');
    }

    return {
      ...wave,
      instancesCount: wave.isSupplementary ? wave.instancesCount : wave.instances.length,
    };
  }

  async create(data: { modelId: string; waveNumber: number; instancesCount: number; status?: string; isSupplementary?: boolean }) {
    return this.prisma.$transaction(async (tx) => {
      const model = await tx.model.findUnique({ where: { id: data.modelId }, select: { id: true, projectId: true } });
      if (!model) throw new NotFoundException('Версия модели не найдена');

      const isSupplementary = data.isSupplementary ?? false;
      const wave = await tx.wave.create({
        data: {
          modelId: data.modelId,
          waveNumber: data.waveNumber,
          instancesCount: isSupplementary ? Math.max(data.instancesCount, 0) : 0,
          status: data.status || 'planned',
          isSupplementary,
        },
      });

      if (!isSupplementary) {
        const instancesCount = Math.max(0, data.instancesCount || 0);
        const unassigned = await tx.modelInstance.findMany({
          where: { versionId: data.modelId, waveId: null },
          orderBy: [{ code: 'asc' }],
        });
        const toAssign = unassigned.slice(0, instancesCount);
        if (toAssign.length) {
          await tx.modelInstance.updateMany({
            where: { id: { in: toAssign.map((instance) => instance.id) } },
            data: { waveId: wave.id },
          });
        }
        const needed = instancesCount - toAssign.length;
        if (needed > 0) {
          try {
            await createInstancesForVersion(tx, data.modelId, needed, wave.id);
          } catch (error) {
            throw new BadRequestException((error as Error).message || 'Не удалось создать экземпляры для волны');
          }
        }
        const actualCount = await tx.modelInstance.count({ where: { waveId: wave.id } });
        await tx.wave.update({ where: { id: wave.id }, data: { instancesCount: actualCount } });
      }

      const created = await tx.wave.findUnique({
        where: { id: wave.id },
        include: {
          model: { select: this.modelSelect() },
          instances: { orderBy: { code: 'asc' } },
        },
      });
      const isSupplementaryActual = created?.isSupplementary ?? false;
      return {
        ...created,
        instancesCount: isSupplementaryActual ? created?.instancesCount ?? 0 : created?.instances.length ?? 0,
      };
    });
  }

  async update(id: string, data: Partial<{ instancesCount: number; status: string; isSupplementary: boolean }>) {
    const wave = await this.prisma.wave.findUnique({ where: { id } });
    if (!wave) throw new NotFoundException('Волна не найдена');

    return this.prisma.$transaction(async (tx) => {
      const isSupplementary = data.isSupplementary !== undefined ? data.isSupplementary : wave.isSupplementary;
      const linkedCount = await tx.modelInstance.count({ where: { waveId: id } });
      const targetCount = data.instancesCount !== undefined
        ? Math.max(0, data.instancesCount)
        : (wave.isSupplementary ? Math.max(wave.instancesCount, 0) : linkedCount);

      if (isSupplementary) {
        if (linkedCount > 0) {
          await tx.modelInstance.updateMany({ where: { waveId: id }, data: { waveId: null } });
        }
      } else {
        const linked = await tx.modelInstance.findMany({
          where: { waveId: id },
          orderBy: [{ code: 'asc' }],
        });
        if (targetCount < linked.length) {
          const toUnlink = linked.slice(targetCount);
          if (toUnlink.length) {
            await tx.modelInstance.updateMany({
              where: { id: { in: toUnlink.map((instance) => instance.id) } },
              data: { waveId: null },
            });
          }
        } else if (targetCount > linked.length) {
          const unassigned = await tx.modelInstance.findMany({
            where: { versionId: wave.modelId, waveId: null },
            orderBy: [{ code: 'asc' }],
          });
          const toAssign = unassigned.slice(0, targetCount - linked.length);
          if (toAssign.length) {
            await tx.modelInstance.updateMany({
              where: { id: { in: toAssign.map((instance) => instance.id) } },
              data: { waveId: id },
            });
          }
          const needed = targetCount - linked.length - toAssign.length;
          if (needed > 0) {
            try {
              await createInstancesForVersion(tx, wave.modelId, needed, id);
            } catch (error) {
              throw new BadRequestException((error as Error).message || 'Не удалось создать экземпляры для волны');
            }
          }
        }
      }

      const actualCount = await tx.modelInstance.count({ where: { waveId: id } });
      const updated = await tx.wave.update({
        where: { id },
        data: {
          status: data.status,
          isSupplementary,
          instancesCount: isSupplementary ? targetCount : actualCount,
        },
        include: {
          model: { select: this.modelSelect() },
          instances: { orderBy: { code: 'asc' } },
        },
      });

      return {
        ...updated,
        instancesCount: isSupplementary ? updated.instancesCount : updated.instances.length,
      };
    });
  }

  async remove(id: string) {
    const wave = await this.prisma.wave.findUnique({ where: { id } });
    if (!wave) throw new NotFoundException('Волна не найдена');
    return this.prisma.wave.delete({ where: { id } });
  }
}
