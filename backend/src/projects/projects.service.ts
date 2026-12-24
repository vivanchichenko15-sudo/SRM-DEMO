import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProjectDto, UpdateProjectDto } from './dto/projects.dto';
import { buildVersionLabel, refreshVersionAutoSerials } from '../common/model-structure';

interface SubnodeLike {
  id: string;
  parentId?: string | null;
  sortOrder?: number | null;
  createdAt?: Date | string;
  items?: { sortOrder?: number | null }[];
}

function buildSubnodeTree<T extends SubnodeLike>(subnodes: T[]): (T & { children: any[] })[] {
  const map = new Map<string, T & { children: any[] }>();
  for (const s of subnodes) {
    map.set(s.id, { ...s, children: [] });
  }
  const roots: (T & { children: any[] })[] = [];
  for (const s of map.values()) {
    if (s.parentId && map.has(s.parentId)) {
      map.get(s.parentId)!.children.push(s);
    } else {
      roots.push(s);
    }
  }
  const sortOrder = (v?: number | null) => (v === null || v === undefined ? Number.MAX_SAFE_INTEGER : v);
  const sortRec = (list: (T & { children: any[] })[]) => {
    list.sort((a, b) => sortOrder(a.sortOrder) - sortOrder(b.sortOrder));
    for (const node of list) {
      if (node.items) {
        node.items.sort((a, b) => sortOrder(a.sortOrder) - sortOrder(b.sortOrder));
      }
      sortRec(node.children);
    }
  };
  sortRec(roots);
  return roots;
}

@Injectable()
export class ProjectsService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.project.findMany({
      include: {
        responsibleUser: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        models: {
          select: {
            id: true,
            name: true,
            code: true,
            status: true,
            generation: { select: { id: true, code: true, name: true } },
          },
        },
        modelGenerations: {
          orderBy: { code: 'asc' },
          select: {
            id: true,
            code: true,
            name: true,
            _count: { select: { versions: true } },
          },
        },
        _count: {
          select: { models: true, modelGenerations: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        responsibleUser: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        modelGenerations: {
          orderBy: { code: 'asc' },
          include: {
            versions: {
              orderBy: { createdAt: 'asc' },
              include: {
                project: { select: { id: true, name: true, code: true } },
                generation: { select: { id: true, code: true, name: true } },
                nodes: {
                  orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                  include: {
                    subnodes: {
                      include: {
                        items: true,
                      },
                    },
                  },
                },
                waves: {
                  orderBy: { waveNumber: 'asc' },
                  include: { instances: { orderBy: { code: 'asc' } } },
                },
                instances: {
                  orderBy: { code: 'asc' },
                  include: { wave: { select: { id: true, waveNumber: true, status: true } } },
                },
                specSnapshots: { orderBy: { capturedAt: 'desc' }, take: 1 },
              },
            },
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException('Проект не найден');
    }

    const normalizeSpecText = (value: unknown) => String(value ?? '').trim();
    const normalizeSpecRevision = (value: unknown) => normalizeSpecText(value) || '00';
    const specKey = (decimalNumber: unknown, revision: unknown) =>
      `${normalizeSpecText(decimalNumber).toLowerCase()}||${normalizeSpecRevision(revision).toLowerCase()}`;

    const allModels = project.modelGenerations.flatMap((generation) =>
      generation.versions.map((model) => {
        const { specSnapshots, ...modelData } = model;
        const snapshot = specSnapshots?.[0] || null;
        const snapshotItems = Array.isArray(snapshot?.items) ? (snapshot!.items as any[]) : [];
        const snapshotByKey = new Map<string, any>();
        const snapshotByDecimal = new Map<string, any[]>();
        for (const snapshotItem of snapshotItems) {
          snapshotByKey.set(specKey(snapshotItem.decimalNumber, snapshotItem.revision), snapshotItem);
          const decimal = normalizeSpecText(snapshotItem.decimalNumber).toLowerCase();
          const list = snapshotByDecimal.get(decimal) || [];
          list.push(snapshotItem);
          snapshotByDecimal.set(decimal, list);
        }

        const enrichItem = (item: any) => {
          if (!snapshot || item.changeType || item.previousRevision || item.changedAt) return item;
          const key = specKey(item.decimalNumber, item.revision);
          const exact = snapshotByKey.get(key);
          if (!exact) {
            const sameDecimal = snapshotByDecimal.get(normalizeSpecText(item.decimalNumber).toLowerCase()) || [];
            if (sameDecimal.length > 0) {
              const previousRevision = Array.from(
                new Set(sameDecimal.map((snapshotItem) => normalizeSpecRevision(snapshotItem.revision))),
              ).join(', ');
              return {
                ...item,
                changeType: 'revision_changed',
                previousRevision,
                changeReason: 'Обновлена спецификация',
                changedAt: item.changedAt || item.updatedAt || item.createdAt || snapshot.capturedAt,
                changeDetails: { fields: ['revision'], fieldLabels: ['ревизия'] },
              };
            }
            return {
              ...item,
              changeType: 'added',
              changeReason: 'Добавлено при обновлении спецификации',
              changedAt: item.changedAt || item.updatedAt || item.createdAt || snapshot.capturedAt,
              changeDetails: { fields: ['added'], fieldLabels: ['добавлено'] },
            };
          }

          const changedFields: string[] = [];
          if (normalizeSpecText(exact.name) !== normalizeSpecText(item.name)) changedFields.push('name');
          if (normalizeSpecText(exact.material) !== normalizeSpecText(item.material)) changedFields.push('material');
          if (normalizeSpecText(exact.finish) !== normalizeSpecText(item.finish)) changedFields.push('finish');
          if (normalizeSpecText(exact.itemType) !== normalizeSpecText(item.itemType)) changedFields.push('itemType');
          if (changedFields.length === 0) return item;
          return {
            ...item,
            changeType: 'changed',
            changeReason: 'Обновлена спецификация',
            changedAt: item.changedAt || item.updatedAt || item.createdAt || snapshot.capturedAt,
            changeDetails: { fields: changedFields },
          };
        };

        const enrichSubnode = (subnode: any): any => ({
          ...subnode,
          items: (subnode.items || []).map(enrichItem),
          children: (subnode.children || []).map(enrichSubnode),
        });

        return {
          ...modelData,
          fullCode: buildVersionLabel(project.code, generation.code, model.code),
          nodes: model.nodes
            .map((node) => ({
              ...node,
              subnodes: buildSubnodeTree(node.subnodes).map(enrichSubnode),
            }))
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        };
      }),
    );

    const generationIds = new Set(project.modelGenerations.map((generation) => generation.id));

    return {
      ...project,
      models: allModels.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      ),
      modelGenerations: project.modelGenerations.map((generation) => ({
        ...generation,
        versions: allModels.filter((model) => model.generationId === generation.id),
      })),
      generationIds: Array.from(generationIds),
    };
  }

  async create(data: CreateProjectDto) {
    return this.prisma.project.create({
      data: {
        name: data.name,
        code: data.code,
        description: data.description,
        customer: data.customer,
        team: data.team,
        status: data.status,
        responsibleUserId: data.responsibleUserId,
        startDate: data.startDate,
        deadlineDate: data.deadlineDate,
      },
      include: {
        responsibleUser: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });
  }

  async update(id: string, data: UpdateProjectDto) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: { modelGenerations: { include: { versions: { select: { id: true } } } } },
    });

    if (!project) {
      throw new NotFoundException('Проект не найден');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.project.update({
        where: { id },
        data: {
          name: data.name,
          code: data.code,
          description: data.description,
          customer: data.customer,
          team: data.team,
          status: data.status,
          responsibleUserId: data.responsibleUserId,
          startDate: data.startDate,
          deadlineDate: data.deadlineDate,
        },
        include: {
          responsibleUser: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
      });

      if (data.code !== undefined && data.code.trim() && data.code.trim() !== project.code) {
        for (const generation of project.modelGenerations) {
          for (const version of generation.versions) {
            await refreshVersionAutoSerials(tx, version.id);
          }
        }
      }

      return updated;
    });
  }

  async remove(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
    });

    if (!project) {
      throw new NotFoundException('Проект не найден');
    }

    return this.prisma.project.delete({
      where: { id },
    });
  }
}
