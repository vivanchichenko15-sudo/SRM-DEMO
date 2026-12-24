import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ensureSpecItemsForModel, specItemKey } from '../common/spec-items';
import * as ExcelJS from 'exceljs';

export const IMPORT_FIELDS = [
  { key: 'order', label: 'Главная (№ / ссылка)' },
  { key: 'decimalNumber', label: 'ID элемента' },
  { key: 'name', label: 'Имя ревизии' },
  { key: 'revision', label: 'Ревизия' },
  { key: 'quantity', label: 'Количество' },
  { key: 'itemType', label: 'Тип элемента' },
  { key: 'material', label: 'Материал' },
  { key: 'finish', label: 'Покрытие' },
  { key: 'revisionStatus', label: 'Статус ревизии элемента' },
  { key: 'level', label: 'Уровень' },
  { key: 'revisionApplicability', label: 'Применяемость ревизии' },
  { key: 'unitMass', label: 'Масса на единицу' },
  { key: 'assemblyMass', label: 'Масса на сборку' },
  { key: 'isComposite', label: 'Составное?' },
  { key: 'overallLength', label: 'Габаритная длина Д' },
  { key: 'overallWidth', label: 'Габаритная ширина Д' },
  { key: 'overallHeight', label: 'Габаритная высота Д' },
  { key: 'lastModifiedAt', label: 'Дата последнего изменения' },
];

type Mapping = Record<string, number | null>;

interface NxRow {
  order: number;
  decimalNumber: string;
  name: string;
  revision: string;
  quantity: number | null;
  itemType: string;
  material: string | null;
  finish: string | null;
  revisionStatus: string | null;
  level: number;
  revisionApplicability: string | null;
  unitMass: string | null;
  assemblyMass: string | null;
  isComposite: boolean | null;
  overallLength: string | null;
  overallWidth: string | null;
  overallHeight: string | null;
  lastModifiedAt: Date | null;
  link: string | null;
  isAssembly: boolean;
}

interface ParsedFile {
  sourceSheet: string;
  headerRowIndex: number;
  headers: { index: number; name: string }[];
  table: string[][];
  hyperlinks: (string | null)[][];
}

const MONTHS: Record<string, number> = {
  янв: 0,
  фев: 1,
  мар: 2,
  апр: 3,
  май: 4,
  мая: 4,
  июн: 5,
  июл: 6,
  авг: 7,
  сен: 8,
  окт: 9,
  ноя: 10,
  дек: 11,
};

interface ImportChangeMeta {
  uploadedAt: Date;
  changeType: string | null;
  previousRevision: string | null;
  changeReason: string | null;
  changeDetails: any | null;
  changedAt: Date | null;
}

interface SpecGroupSummary {
  key: string;
  decimalNumber: string;
  revision: string;
  name: string;
  signature: Record<string, string>;
}

const IMPORT_CHANGE_LABELS: Record<string, string> = {
  name: 'наименование',
  itemType: 'тип элемента',
  material: 'материал',
  finish: 'покрытие',
  revisionStatus: 'статус ревизии',
  revisionApplicability: 'применяемость',
  unitMass: 'масса на единицу',
  assemblyMass: 'масса на сборку',
  isComposite: 'составное',
  overallLength: 'длина',
  overallWidth: 'ширина',
  overallHeight: 'высота',
  lastModifiedAt: 'дата последнего изменения',
  link: 'ссылка',
  occurrenceCount: 'количество вхождений',
  quantity: 'количество',
  totalQuantity: 'количество',
  revision: 'ревизия',
};

const formatReportDate = (value: Date | string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const sanitizeFileName = (value: string) =>
  String(value || 'file')
    .replace(/\.[^.]+$/, '')
    .replace(/[^\wА-Яа-яЁё.-]+/g, '_')
    .slice(0, 60);

const importNormText = (value: unknown) => String(value ?? '').trim();
const importNormDecimal = (value: unknown) => importNormText(value).toLowerCase();
const importNormRevision = (value: unknown) => importNormText(value) || '00';
const importGroupKey = (decimalNumber: unknown, revision: unknown) =>
  `${importNormDecimal(decimalNumber)}||${importNormRevision(revision).toLowerCase()}`;

function importNumKey(value: unknown) {
  if (value === null || value === undefined || value === '') return '';
  const number = Number(value);
  if (!Number.isFinite(number)) return importNormText(value);
  return String(Math.round(number * 1e9) / 1e9);
}

function importDateKey(value: unknown) {
  if (!value) return '';
  const date = new Date(value as any);
  return Number.isNaN(date.getTime()) ? importNormText(value) : date.toISOString();
}

function buildOldSpecGroups(items: any[]) {
  const groups = new Map<string, { summary: SpecGroupSummary; items: any[] }>();
  for (const item of items) {
    const key = importGroupKey(item.decimalNumber, item.revision);
    let group = groups.get(key);
    if (!group) {
      group = {
        summary: {
          key,
          decimalNumber: importNormText(item.decimalNumber),
          revision: importNormRevision(item.revision),
          name: importNormText(item.name) || importNormText(item.decimalNumber),
          signature: {},
        },
        items: [],
      };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  for (const group of groups.values()) {
    const first = group.items[0] || {};
    group.summary.name = importNormText(first.name) || group.summary.name;
    group.summary.signature = {
      name: importNormText(first.name),
      itemType: importNormText(first.itemType),
      material: importNormText(first.material),
      finish: importNormText(first.finish),
      revisionStatus: importNormText(first.status),
      revisionApplicability: importNormText(first.revisionApplicability),
      unitMass: importNumKey(first.unitMass),
      assemblyMass: importNumKey(first.assemblyMass),
      isComposite: first.isComposite === null || first.isComposite === undefined ? '' : String(Boolean(first.isComposite)),
      overallLength: importNumKey(first.overallLength),
      overallWidth: importNumKey(first.overallWidth),
      overallHeight: importNumKey(first.overallHeight),
      lastModifiedAt: importDateKey(first.lastModifiedAt),
      link: importNormText(first.link),
      quantity: importNumKey(first.quantityPerInstance ?? 1),
      occurrenceCount: String(group.items.length),
      totalQuantity: importNumKey(
        group.items.reduce((sum, item) => sum + Number(item.quantityPerNode ?? item.quantityPerInstance ?? 1), 0),
      ),
    };
  }
  return groups;
}

function computeRowQuantitiesPerNode(rows: NxRow[]) {
  const result = new Map<number, number>();
  const stack: { level: number; multiplier: number }[] = [];
  rows.forEach((row, index) => {
    while (stack.length && stack[stack.length - 1].level >= row.level) stack.pop();
    if (row.isAssembly) {
      const parentMultiplier = stack.length ? stack[stack.length - 1].multiplier : 1;
      stack.push({ level: row.level, multiplier: parentMultiplier * (row.quantity || 1) });
    } else {
      const multiplier = stack.length ? stack[stack.length - 1].multiplier : 1;
      result.set(index, (row.quantity ?? 1) * multiplier);
    }
  });
  return result;
}

function buildNewSpecGroups(rows: NxRow[]) {
  const quantities = computeRowQuantitiesPerNode(rows);
  const groups = new Map<string, { summary: SpecGroupSummary; rows: NxRow[]; totalQuantity: number }>();
  rows.forEach((row, index) => {
    if (row.isAssembly) return;
    const key = importGroupKey(row.decimalNumber, row.revision);
    let group = groups.get(key);
    if (!group) {
      group = {
        summary: {
          key,
          decimalNumber: importNormText(row.decimalNumber),
          revision: importNormRevision(row.revision),
          name: importNormText(row.name) || importNormText(row.decimalNumber),
          signature: {},
        },
        rows: [],
        totalQuantity: 0,
      };
      groups.set(key, group);
    } else if (group.summary.name !== importNormText(row.name) && importNormText(row.name)) {
      group.summary.name = importNormText(row.name);
    }
    group.rows.push(row);
    group.totalQuantity += quantities.get(index) ?? (row.quantity ?? 1);
  });
  for (const group of groups.values()) {
    const first = group.rows[0];
    group.summary.signature = {
      name: importNormText(first.name),
      itemType: importNormText(first.itemType) || 'Деталь',
      material: importNormText(first.material),
      finish: importNormText(first.finish),
      revisionStatus: importNormText(first.revisionStatus) || 'Рекомендовано',
      revisionApplicability: importNormText(first.revisionApplicability),
      unitMass: importNumKey(first.unitMass),
      assemblyMass: importNumKey(first.assemblyMass),
      isComposite: first.isComposite === null || first.isComposite === undefined ? '' : String(Boolean(first.isComposite)),
      overallLength: importNumKey(first.overallLength),
      overallWidth: importNumKey(first.overallWidth),
      overallHeight: importNumKey(first.overallHeight),
      lastModifiedAt: importDateKey(first.lastModifiedAt),
      link: importNormText(first.link),
      quantity: importNumKey(first.quantity ?? 1),
      occurrenceCount: String(group.rows.length),
      totalQuantity: importNumKey(group.totalQuantity),
    };
  }
  return groups;
}

@Injectable()
export class ImportService {
  constructor(private prisma: PrismaService) {}

  async previewFile(projectId: string, fileBuffer: Buffer, fileName = 'import.xlsx') {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      throw new NotFoundException('Проект не найден');
    }

    const parsed = await this.parseFile(fileBuffer, fileName);
    const mapping = this.autoMapColumns(parsed.table[parsed.headerRowIndex] || []);

    const dataRows: { rowIndex: number; cells: string[] }[] = [];
    for (let i = parsed.headerRowIndex + 1; i < parsed.table.length; i++) {
      const cells = parsed.table[i] || [];
      if (cells.every((c) => !c || !c.trim())) continue;
      dataRows.push({ rowIndex: i, cells });
    }

    const previewRows = dataRows.slice(0, 5).map(({ rowIndex, cells }) => {
      const row: Record<string, string> = {};
      for (const field of IMPORT_FIELDS) {
        const col = mapping[field.key];
        row[field.key] = col !== null && col >= 0 && col < cells.length ? cells[col] ?? '' : '';
      }
      if (mapping.order !== null) {
        const link = this.extractLink(parsed, rowIndex, mapping.order, cells);
        if (link) row.link = link;
      }
      return row;
    });

    return {
      sourceSheet: parsed.sourceSheet,
      columns: parsed.headers,
      mapping,
      fields: IMPORT_FIELDS,
      previewRows,
      totalRows: dataRows.length,
    };
  }

  async importFromExcel(
    projectId: string,
    fileBuffer: Buffer,
    modelId?: string,
    fileName = 'import.xlsx',
    mappingInput?: Record<string, number | string | null> | string,
    userId?: string,
    restoredFromImportId?: string | null,
  ) {
    try {
      const project = await this.prisma.project.findUnique({ where: { id: projectId } });
      if (!project) {
        throw new NotFoundException('Проект не найден');
      }

      const parsed = await this.parseFile(fileBuffer, fileName);
      const autoMapping = this.autoMapColumns(parsed.table[parsed.headerRowIndex] || []);
      const mapping = this.normalizeMapping(mappingInput, autoMapping);
      const rows = this.parseTable(parsed, mapping);
      if (rows.length === 0) {
        throw new BadRequestException('В файле не найдено строк спецификации');
      }

      let model = modelId
        ? await this.prisma.model.findUnique({ where: { id: modelId } })
        : null;

      if (modelId && !model) {
        throw new NotFoundException('Модель не найдена');
      }

      const existingModel = !!model;
      if (!model) {
        const rootRow = rows.find((r) => r.isAssembly) || rows[0];
        const generation = await this.prisma.modelGeneration.upsert({
          where: { projectId_code: { projectId, code: '1' } },
          update: {},
          create: { projectId, code: '1', name: `Модель ${project.code}1` },
        });
        const versionNumber = (await this.prisma.model.count({ where: { generationId: generation.id } })) + 1;
        model = await this.prisma.model.create({
          data: {
            projectId,
            generationId: generation.id,
            name: rootRow.name || `${project.name} — импорт ${versionNumber}`,
            code: String(versionNumber),
            status: 'planning',
          },
        });
      }

      const oldItems = existingModel
        ? await this.prisma.item.findMany({
            where: { subnode: { node: { modelId: model!.id } } },
          })
        : [];
      const oldSubnodes = existingModel
        ? await this.prisma.subnode.findMany({
            where: { node: { modelId: model!.id } },
            select: { id: true, parentId: true, plmCode: true },
          })
        : [];
      const oldSubnodeById = new Map(oldSubnodes.map((sub) => [sub.id, sub]));
      const oldPathKeys = new Map<string, string>();
      const resolveOldPathKey = (subnodeId: string): string => {
        const cached = oldPathKeys.get(subnodeId);
        if (cached) return cached;
        const codes: string[] = [];
        const visited = new Set<string>();
        let current = oldSubnodeById.get(subnodeId);
        while (current && !visited.has(current.id)) {
          visited.add(current.id);
          codes.unshift(importNormText(current.plmCode).toLowerCase());
          current = current.parentId ? oldSubnodeById.get(current.parentId) : undefined;
        }
        const key = codes.join('\u0001');
        oldPathKeys.set(subnodeId, key);
        return key;
      };
      const manualEntries = oldItems
        .filter((item) => item.isManual)
        .map((item) => ({ item, pathKey: resolveOldPathKey(item.subnodeId) }));

      const oldPreserveByKey = new Map<string, { comment: string | null; link: string | null; linkManual: boolean }>();
      const oldPreserveByDecimal = new Map<string, { comment: string | null; link: string | null; linkManual: boolean }>();
      for (const [key, group] of buildOldSpecGroups(oldItems)) {
        const withComment = group.items.find((item) => item.comment && String(item.comment).trim());
        const manualLinkItem = group.items.find((item) => item.linkManual);
        if (withComment || manualLinkItem) {
          const preservedEntry = {
            comment: withComment?.comment || null,
            link: manualLinkItem?.link ?? null,
            linkManual: !!manualLinkItem,
          };
          oldPreserveByKey.set(key, preservedEntry);
          const decimalKey = importNormDecimal(group.summary.decimalNumber);
          if (decimalKey && !oldPreserveByDecimal.has(decimalKey)) {
            oldPreserveByDecimal.set(decimalKey, preservedEntry);
          }
        }
      }
      const oldExclusions = existingModel
        ? await this.prisma.modelItemExclusion.findMany({ where: { modelId: model!.id } })
        : [];
      const previousImport = existingModel
        ? await this.prisma.modelSpecImport.findFirst({
            where: { modelId: model!.id },
            orderBy: { importedAt: 'desc' },
            select: { changes: true },
          })
        : null;
      const previousRemoved = Array.isArray((previousImport?.changes as any)?.removed)
        ? ((previousImport!.changes as any).removed as any[])
        : [];
      const importedAt = new Date();
      const specDiff = this.buildSpecImportDiff(oldItems, rows, importedAt, fileName, previousRemoved);

      const specItemIds = await ensureSpecItemsForModel(this.prisma, model.id, [
        ...rows
          .filter((row) => !row.isAssembly)
          .map((row) => ({ decimalNumber: row.decimalNumber, revision: row.revision })),
        ...manualEntries.map((entry) => ({
          decimalNumber: entry.item.decimalNumber,
          revision: entry.item.revision,
        })),
      ]);

      for (const entry of manualEntries) {
        const originalPathKey = entry.item.originalPathKey || entry.pathKey;
        await this.prisma.item.update({
          where: { id: entry.item.id },
          data: {
            originalPathKey,
            originalSubnodeId: entry.item.originalSubnodeId || entry.item.subnodeId,
          },
        });
        entry.item.originalPathKey = originalPathKey;
        entry.item.originalSubnodeId = entry.item.originalSubnodeId || entry.item.subnodeId;
      }

      if (existingModel) {
        await this.prisma.node.deleteMany({ where: { modelId: model.id } });
      }

      const stats = {
        assemblies: 0,
        details: 0,
        nodes: 0,
        subnodes: 0,
        created: 0,
        updated: 0,
        maxLevel: 0,
      };

      let nodeId: string | null = null;
      let rootSubnodeId: string | null = null;
      const stack: { level: number; subnodeId: string; multiplier: number }[] = [];

      const ensureRoot = async () => {
        if (nodeId && rootSubnodeId) return;
        const rootRow = rows.find((r) => r.isAssembly);
        const node = await this.prisma.node.create({
          data: {
            modelId: model!.id,
            name: rootRow?.name || 'Спецификация',
            code: rootRow?.decimalNumber || null,
            ...this.rowMetadata(rootRow),
          },
        });
        nodeId = node.id;
        const rootSubnode = await this.prisma.subnode.create({
          data: {
            nodeId: node.id,
            plmCode: rootRow?.decimalNumber || 'ROOT',
            plmName: rootRow?.name || 'Корень',
            ...this.rowMetadata(rootRow),
          },
        });
        rootSubnodeId = rootSubnode.id;
        stats.nodes++;
        stats.subnodes++;
      };

      for (const row of rows) {
        stats.maxLevel = Math.max(stats.maxLevel, row.level);

        while (stack.length && stack[stack.length - 1].level >= row.level) {
          stack.pop();
        }

        if (row.isAssembly) {
          stats.assemblies++;

          let parentSubnodeId: string | null = null;
          if (stack.length) {
            parentSubnodeId = stack[stack.length - 1].subnodeId;
          }

          if (!parentSubnodeId) {
            await ensureRoot();
            if (nodeId && rootSubnodeId && stack.length === 0 && stats.subnodes === 1 && stats.assemblies === 1) {
              const existingRoot = await this.prisma.subnode.findUnique({ where: { id: rootSubnodeId } });
              if (existingRoot && existingRoot.plmCode === row.decimalNumber) {
                await this.prisma.subnode.update({
                  where: { id: rootSubnodeId },
                  data: {
                    plmCode: row.decimalNumber,
                    plmName: row.name || 'Спецификация',
                    ...this.rowMetadata(row),
                  },
                });
                stack.push({
                  level: row.level,
                  subnodeId: rootSubnodeId,
                  multiplier: row.quantity || 1,
                });
                continue;
              }
            }
          }

          const subnode = await this.prisma.subnode.create({
            data: {
              nodeId: nodeId!,
              parentId: parentSubnodeId,
              plmCode: row.decimalNumber,
              plmName: row.name,
              ...this.rowMetadata(row),
            },
          });
          if (!parentSubnodeId && !rootSubnodeId) {
            rootSubnodeId = subnode.id;
          }
          stats.subnodes++;

          const parentMultiplier = parentSubnodeId && stack.length ? stack[stack.length - 1].multiplier : 1;
          stack.push({
            level: row.level,
            subnodeId: subnode.id,
            multiplier: parentMultiplier * (row.quantity || 1),
          });
        } else {
          stats.details++;
          await ensureRoot();

          const targetSubnodeId = stack.length ? stack[stack.length - 1].subnodeId : rootSubnodeId!;
          const multiplier = stack.length ? stack[stack.length - 1].multiplier : 1;
          const qty = row.quantity ?? 1;
          const itemGroupKey = importGroupKey(row.decimalNumber, row.revision);
          const changeMeta = specDiff.metaByKey.get(itemGroupKey);
          const preserved =
            oldPreserveByKey.get(itemGroupKey) || oldPreserveByDecimal.get(importNormDecimal(row.decimalNumber));

          await this.prisma.item.create({
            data: {
              subnodeId: targetSubnodeId,
              specItemId: specItemIds.get(specItemKey(row.decimalNumber, row.revision)) ?? null,
              decimalNumber: row.decimalNumber,
              name: row.name,
              revision: row.revision || '00',
              material: row.material,
              finish: row.finish,
              quantityPerInstance: qty,
              quantityPerNode: qty * multiplier,
              itemType: row.itemType || 'Деталь',
              status: row.revisionStatus || 'Рекомендовано',
              revisionApplicability: row.revisionApplicability,
              unitMass: row.unitMass,
              assemblyMass: row.assemblyMass,
              isComposite: row.isComposite,
              overallLength: row.overallLength,
              overallWidth: row.overallWidth,
              overallHeight: row.overallHeight,
              lastModifiedAt: row.lastModifiedAt,
              link: preserved?.linkManual ? preserved.link : row.link,
              linkManual: preserved?.linkManual ?? false,
              comment: preserved?.comment ?? null,
              isManual: false,
              level: row.level,
              sortOrder: row.order,
              uploadedAt: changeMeta?.uploadedAt ?? importedAt,
              changeType: changeMeta?.changeType ?? null,
              previousRevision: changeMeta?.previousRevision ?? null,
              changeReason: changeMeta?.changeReason ?? null,
              changeDetails: changeMeta?.changeDetails ?? undefined,
              changedAt: changeMeta?.changedAt ?? null,
            },
          });
          stats.created++;
        }
      }

      if (manualEntries.length) {
        const newSubnodes = await this.prisma.subnode.findMany({
          where: { node: { modelId: model.id } },
          select: { id: true, parentId: true, plmCode: true },
        });
        const newById = new Map(newSubnodes.map((sub) => [sub.id, sub]));
        const newPathMap = new Map<string, string>();
        const newPathResolved = new Map<string, string>();
        const resolveNewPath = (subnodeId: string): string => {
          const cached = newPathResolved.get(subnodeId);
          if (cached) return cached;
          const codes: string[] = [];
          const visited = new Set<string>();
          let current = newById.get(subnodeId);
          while (current && !visited.has(current.id)) {
            visited.add(current.id);
            codes.unshift(importNormText(current.plmCode).toLowerCase());
            current = current.parentId ? newById.get(current.parentId) : undefined;
          }
          const key = codes.join('\u0001');
          newPathResolved.set(subnodeId, key);
          return key;
        };
        for (const sub of newSubnodes) newPathMap.set(resolveNewPath(sub.id), sub.id);
        const newByCode = new Map<string, string>();
        for (const sub of newSubnodes) {
          const code = importNormText(sub.plmCode).toLowerCase();
          if (code && !newByCode.has(code)) newByCode.set(code, sub.id);
        }
        for (const entry of manualEntries) {
          const pathKey = entry.item.originalPathKey || entry.pathKey;
          const lastCode = pathKey.split('\u0001').filter(Boolean).pop() || '';
          const targetId =
            newPathMap.get(pathKey) ||
            newByCode.get(lastCode) ||
            rootSubnodeId ||
            newSubnodes[0]?.id;
          if (!targetId) continue;
          const oldItem: any = entry.item;
          const {
            id,
            subnodeId,
            originalSubnodeId,
            originalPathKey,
            ...restFields
          } = oldItem;
          await this.prisma.item.create({
            data: {
              ...restFields,
              id,
              subnodeId: targetId,
              specItemId:
                specItemIds.get(specItemKey(oldItem.decimalNumber, oldItem.revision)) ?? null,
              originalSubnodeId: targetId,
              originalPathKey: pathKey,
            },
          });
        }
      }

      for (const change of specDiff.changes.changed) {
        if (change.type !== 'revision_changed' || !change.previousRevision) continue;
        const previousRevisions = String(change.previousRevision)
          .split(',')
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean);
        for (const exclusion of oldExclusions) {
          if (importNormDecimal(exclusion.decimalNumber) !== importNormDecimal(change.decimalNumber)) continue;
          if (!previousRevisions.includes(exclusion.revision.trim().toLowerCase())) continue;
          if (exclusion.revision === change.revision) continue;
          const conflict = oldExclusions.find(
            (entry) =>
              entry.id !== exclusion.id &&
              importNormDecimal(entry.decimalNumber) === importNormDecimal(change.decimalNumber) &&
              entry.revision === change.revision,
          );
          if (conflict) continue;
          await this.prisma.modelItemExclusion.update({
            where: { id: exclusion.id },
            data: { revision: change.revision },
          });
        }
      }

      const importSummary = {
        ...stats,
        added: specDiff.stats.added,
        changed: specDiff.stats.changed,
        removed: specDiff.stats.removed,
        unchanged: specDiff.stats.unchanged,
        baseline: specDiff.stats.baseline,
        preservedManualItems: manualEntries.length,
      };

      const savedImport = await this.prisma.modelSpecImport.create({
        data: {
          modelId: model.id,
          importedById: userId || null,
          fileName: fileName || null,
          sourceSheet: parsed.sourceSheet || null,
          importedAt,
          stats: importSummary as any,
          changes: specDiff.changes as any,
          snapshot: { rows, ...(restoredFromImportId ? { restoredFromImportId } : {}) } as any,
        },
      });

      const totalChanges =
        specDiff.stats.added + specDiff.stats.changed + specDiff.stats.removed;
      if (totalChanges > 0 && existingModel) {
        const targetUsers = new Set<string>();
        const projectRow = await this.prisma.project.findUnique({
          where: { id: projectId },
          select: { responsibleUserId: true },
        });
        if (projectRow?.responsibleUserId) targetUsers.add(projectRow.responsibleUserId);
        if (!targetUsers.size && userId) targetUsers.add(userId);
        for (const targetUserId of targetUsers) {
          await this.prisma.notification.create({
            data: {
              userId: targetUserId,
              type: 'spec_changed',
              priority: 'high',
              title: 'Изменения в спецификации модели',
              message: `Модель «${model.name}»: добавлено ${specDiff.stats.added}, изменено ${specDiff.stats.changed}, удалено ${specDiff.stats.removed}. Файл: ${fileName}`,
              entityType: 'model',
              entityId: model.id,
              dedupeKey: `spec_changed:${savedImport.id}:${targetUserId}`,
            },
          }).catch(() => undefined);
        }
      }

    return {
      modelId: model.id,
      importId: savedImport.id,
      restoredFromImportId: restoredFromImportId || null,
      sourceSheet: parsed.sourceSheet,
        stats: importSummary,
        changes: specDiff.changes,
        columns: parsed.headers.map((h) => h.name),
        appliedMapping: mapping,
      };
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof NotFoundException) {
        throw error;
      }
      throw new BadRequestException(`Ошибка импорта: ${(error as Error).message}`);
    }
  }

  async listImports(modelId: string) {
    const model = await this.prisma.model.findUnique({ where: { id: modelId }, select: { id: true } });
    if (!model) throw new NotFoundException('Модель не найдена');
    const imports = await this.prisma.modelSpecImport.findMany({
      where: { modelId },
      orderBy: { importedAt: 'desc' },
      include: {
        importedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
    });
    return imports.map((item) => {
      const { snapshot, importedBy, ...rest } = item;
      return {
        ...rest,
        hasSnapshot: !!(snapshot as any)?.rows?.length,
        rowsCount: Array.isArray((snapshot as any)?.rows) ? (snapshot as any).rows.length : 0,
        importedByName:
          [importedBy?.firstName, importedBy?.lastName].filter(Boolean).join(' ') ||
          importedBy?.email ||
          null,
      };
    });
  }

  private async buildRowsWorkbook(rows: NxRow[]): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('NX');
    const header = [
      'Главная',
      'Идентификатор элемента',
      'Имя ревизии',
      'Ревизия',
      'Количество',
      'Тип элемента',
      'Материал',
      'Покрытие',
      'Статус ревизии элемента',
      'Уровень',
      'Применяемость ревизии',
      'Масса на единицу',
      'Масса на сборку',
      'Составное?',
      'Габаритная длина Д',
      'Габаритная ширина Д',
      'Габаритная высота Д',
      'Дата последнего изменения',
    ];
    const headerRow = sheet.addRow(header);
    headerRow.font = { bold: true };
    for (const row of rows) {
      const rowObj = sheet.addRow([
        row.order,
        row.decimalNumber,
        row.name,
        row.revision || '00',
        row.quantity ?? '',
        row.itemType || '',
        row.material || '',
        row.finish || '',
        row.revisionStatus || '',
        row.level,
        row.revisionApplicability || '',
        row.unitMass || '',
        row.assemblyMass || '',
        row.isComposite === null || row.isComposite === undefined ? '' : row.isComposite ? 'Да' : 'Нет',
        row.overallLength || '',
        row.overallWidth || '',
        row.overallHeight || '',
        row.lastModifiedAt ? new Date(row.lastModifiedAt).toISOString() : '',
      ]);
      if (row.link) {
        rowObj.getCell(1).value = { text: String(row.order), hyperlink: row.link };
      }
    }
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async restoreImport(modelId: string, importId: string, userId?: string) {
    const model = await this.prisma.model.findUnique({ where: { id: modelId } });
    if (!model) throw new NotFoundException('Модель не найдена');
    const target = await this.prisma.modelSpecImport.findFirst({ where: { id: importId, modelId } });
    if (!target) throw new NotFoundException('Выгрузка не найдена');
    const rows = (target.snapshot as any)?.rows;
    if (!Array.isArray(rows) || !rows.length) {
      throw new BadRequestException('Для этой выгрузки не сохранён снимок — откат недоступен');
    }
    const buffer = await this.buildRowsWorkbook(rows as NxRow[]);
    const fileName = target.fileName ? `Восстановление: ${target.fileName}` : 'Восстановление версии';
    const mapping = {
      order: 0,
      decimalNumber: 1,
      name: 2,
      revision: 3,
      quantity: 4,
      itemType: 5,
      material: 6,
      finish: 7,
      revisionStatus: 8,
      level: 9,
      revisionApplicability: 10,
      unitMass: 11,
      assemblyMass: 12,
      isComposite: 13,
      overallLength: 14,
      overallWidth: 15,
      overallHeight: 16,
      lastModifiedAt: 17,
    };
    const result = await this.importFromExcel(model.projectId, buffer, modelId, fileName, mapping, userId, target.id);
    return { ...result, restoredFrom: { id: target.id, fileName: target.fileName || null, importedAt: target.importedAt } };
  }

  async compareImports(modelId: string, baseId: string, targetId: string) {
    const [base, target] = await Promise.all([
      this.prisma.modelSpecImport.findFirst({ where: { id: baseId, modelId } }),
      this.prisma.modelSpecImport.findFirst({ where: { id: targetId, modelId } }),
    ]);
    if (!base || !target) throw new NotFoundException('Выгрузка не найдена');
    const baseRows = (base.snapshot as any)?.rows;
    const targetRows = (target.snapshot as any)?.rows;
    if (!Array.isArray(baseRows) || !Array.isArray(targetRows)) {
      throw new BadRequestException('Для сравнения нужны выгрузки с сохранёнными снимками');
    }
    const oldGroups = buildNewSpecGroups(baseRows as NxRow[]);
    const newGroups = buildNewSpecGroups(targetRows as NxRow[]);
    const oldByDecimal = new Map<string, string[]>();
    for (const [key, group] of oldGroups) {
      const decimal = importNormDecimal(group.summary.decimalNumber);
      const list = oldByDecimal.get(decimal) || [];
      list.push(key);
      oldByDecimal.set(decimal, list);
    }
    const added: any[] = [];
    const changed: any[] = [];
    const removed: any[] = [];
    const consumed = new Set<string>();
    const makeFields = (oldSignature: Record<string, string>, newSignature: Record<string, string>) => {
      const fields = Object.keys(newSignature).filter(
        (field) => newSignature[field] !== oldSignature[field],
      );
      const fieldChanges: Record<string, { label: string; oldValue: string; newValue: string }> = {};
      for (const field of fields) {
        fieldChanges[field] = {
          label: IMPORT_CHANGE_LABELS[field] || field,
          oldValue: oldSignature[field] ?? '',
          newValue: newSignature[field] ?? '',
        };
      }
      return { fields, fieldChanges };
    };
    for (const [key, group] of newGroups) {
      const next = group.summary;
      const oldSame = oldGroups.get(key);
      if (oldSame) {
        consumed.add(key);
        const { fields, fieldChanges } = makeFields(oldSame.summary.signature, next.signature);
        if (!fields.length) continue;
        changed.push({
          key,
          type: 'changed',
          decimalNumber: next.decimalNumber,
          revision: next.revision,
          name: next.name,
          fields,
          fieldLabels: Array.from(new Set(fields.map((field) => IMPORT_CHANGE_LABELS[field] || field))),
          fieldChanges,
        });
        continue;
      }
      const candidates = (oldByDecimal.get(importNormDecimal(next.decimalNumber)) || []).filter(
        (candidateKey) => !newGroups.has(candidateKey) && !consumed.has(candidateKey),
      );
      if (candidates.length) {
        candidates.forEach((candidateKey) => consumed.add(candidateKey));
        const oldSummaries = candidates.map((candidateKey) => oldGroups.get(candidateKey)!.summary);
        const oldSummary = oldSummaries[0];
        const previousRevision = Array.from(new Set(oldSummaries.map((summary) => summary.revision))).join(', ');
        const { fields, fieldChanges } = makeFields(oldSummary.signature, next.signature);
        if (!fields.includes('revision')) fields.unshift('revision');
        fieldChanges.revision = {
          label: 'ревизия',
          oldValue: previousRevision,
          newValue: next.revision,
        };
        changed.push({
          key,
          type: 'revision_changed',
          decimalNumber: next.decimalNumber,
          revision: next.revision,
          previousRevision,
          name: next.name,
          fields,
          fieldLabels: Array.from(new Set(fields.map((field) => IMPORT_CHANGE_LABELS[field] || field))),
          fieldChanges,
        });
        continue;
      }
      added.push({
        key,
        type: 'added',
        decimalNumber: next.decimalNumber,
        revision: next.revision,
        name: next.name,
        previousValues: next.signature,
      });
    }
    for (const [key, group] of oldGroups) {
      if (newGroups.has(key) || consumed.has(key)) continue;
      removed.push({
        key,
        type: 'removed',
        decimalNumber: group.summary.decimalNumber,
        revision: group.summary.revision,
        name: group.summary.name,
        previousValues: group.summary.signature,
      });
    }
    return {
      base: { id: base.id, fileName: base.fileName, importedAt: base.importedAt },
      target: { id: target.id, fileName: target.fileName, importedAt: target.importedAt },
      stats: {
        added: added.length,
        changed: changed.length,
        removed: removed.length,
        unchanged: Math.max(0, newGroups.size - added.length - changed.length),
      },
      added,
      changed,
      removed,
    };
  }

  private writeChangesSheet(
    workbook: ExcelJS.Workbook,
    sheetName: string,
    title: string,
    metaLines: string[],
    added: any[],
    changed: any[],
    removed: any[],
  ) {
    const sheet = workbook.addWorksheet(sheetName);
    sheet.mergeCells('A1:J1');
    sheet.getCell('A1').value = title;
    sheet.getCell('A1').font = { bold: true, size: 13 };
    let rowIndex = 2;
    for (const line of metaLines) {
      sheet.getCell(`A${rowIndex}`).value = line;
      rowIndex++;
    }
    rowIndex++;
    const header = [
      'Тип',
      'ID элемента',
      'Наименование',
      'Ревизия',
      'Поле',
      'Было',
      'Стало',
      'Причина',
      'Файл',
      'Дата изменения',
    ];
    const headerRow = sheet.getRow(rowIndex);
    headerRow.values = header;
    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } } };
    });
    const typeLabels: Record<string, string> = {
      added: 'Добавлено',
      changed: 'Изменено',
      revision_changed: 'Изменена ревизия',
      removed: 'Удалено',
    };
    const pushRow = (values: any[]) => {
      sheet.addRow(values);
    };
    for (const item of added) {
      pushRow([
        typeLabels.added,
        item.decimalNumber || '',
        item.name || '',
        item.revision || '',
        'добавлено',
        '',
        'добавлено',
        item.reason || '',
        item.fileName || '',
        item.changedAt ? formatReportDate(item.changedAt) : '',
      ]);
    }
    for (const item of changed) {
      const fields = item.fieldChanges && typeof item.fieldChanges === 'object' ? Object.entries(item.fieldChanges) : [];
      const reason = item.reason || '';
      const fileName = item.fileName || '';
      const changedAt = item.changedAt ? formatReportDate(item.changedAt) : '';
      if (!fields.length) {
        pushRow([
          typeLabels[item.type] || 'Изменено',
          item.decimalNumber || '',
          item.name || '',
          item.revision || '',
          (item.fieldLabels || []).join(', '),
          '',
          '',
          reason,
          fileName,
          changedAt,
        ]);
      } else {
        for (const [field, change] of fields) {
          const detail = change as { label?: string; oldValue?: any; newValue?: any };
          pushRow([
            typeLabels[item.type] || 'Изменено',
            item.decimalNumber || '',
            item.name || '',
            item.revision || '',
            detail.label || IMPORT_CHANGE_LABELS[field] || field,
            detail.oldValue ?? '',
            detail.newValue ?? '',
            reason,
            fileName,
            changedAt,
          ]);
        }
      }
    }
    for (const item of removed) {
      const previous = item.previousValues || {};
      pushRow([
        typeLabels.removed,
        item.decimalNumber || '',
        item.name || '',
        item.revision || '',
        'удалено',
        previous.name || previous.revision || '',
        '',
        item.reason || '',
        item.fileName || '',
        item.changedAt ? formatReportDate(item.changedAt) : '',
      ]);
    }
    sheet.columns.forEach((column, index) => {
      column.width = [16, 28, 42, 12, 20, 26, 26, 40, 32, 20][index] || 18;
    });
    sheet.views = [{ state: 'frozen', ySplit: rowIndex }];
  }

  async exportImportChanges(modelId: string, importId: string) {
    const model = await this.prisma.model.findUnique({
      where: { id: modelId },
      select: { id: true, name: true },
    });
    if (!model) throw new NotFoundException('Модель не найдена');
    const target = await this.prisma.modelSpecImport.findFirst({ where: { id: importId, modelId } });
    if (!target) throw new NotFoundException('Выгрузка не найдена');
    const changes: any = target.changes && typeof target.changes === 'object' ? target.changes : {};
    const workbook = new ExcelJS.Workbook();
    this.writeChangesSheet(
      workbook,
      'Изменения',
      `Изменения спецификации: ${model.name}`,
      [
        `Выгрузка: ${target.fileName || 'без имени файла'} от ${formatReportDate(target.importedAt)}`,
        `Добавлено: ${(changes.added || []).length}, изменено: ${(changes.changed || []).length}, удалено: ${(changes.removed || []).length}`,
      ],
      changes.added || [],
      changes.changed || [],
      changes.removed || [],
    );
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return {
      buffer,
      fileName: `spec-changes-${sanitizeFileName(target.fileName || target.id)}.xlsx`,
    };
  }

  async exportCompareChanges(modelId: string, baseId: string, targetId: string) {
    const comparison = await this.compareImports(modelId, baseId, targetId);
    const workbook = new ExcelJS.Workbook();
    this.writeChangesSheet(
      workbook,
      'Сравнение',
      'Сравнение выгрузок спецификации',
      [
        `База: ${comparison.base.fileName || comparison.base.id} от ${formatReportDate(comparison.base.importedAt)}`,
        `Новая: ${comparison.target.fileName || comparison.target.id} от ${formatReportDate(comparison.target.importedAt)}`,
        `Добавлено: ${comparison.stats.added}, изменено: ${comparison.stats.changed}, удалено: ${comparison.stats.removed}`,
      ],
      comparison.added,
      comparison.changed,
      comparison.removed,
    );
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return {
      buffer,
      fileName: `spec-compare-${sanitizeFileName(comparison.base.fileName || baseId)}-${sanitizeFileName(comparison.target.fileName || targetId)}.xlsx`,
    };
  }

  private buildSpecImportDiff(
    oldItems: any[],
    rows: NxRow[],
    importedAt: Date,
    fileName: string,
    previousRemoved: any[] = [],
  ) {
    const oldGroups = buildOldSpecGroups(oldItems);
    const newGroups = buildNewSpecGroups(rows);
    const oldByDecimal = new Map<string, string[]>();
    const oldDecimalTotals = new Map<string, { occurrences: number; quantity: number }>();
    for (const [key, group] of oldGroups) {
      const decimal = importNormDecimal(group.summary.decimalNumber);
      const list = oldByDecimal.get(decimal) || [];
      list.push(key);
      oldByDecimal.set(decimal, list);
      const totals = oldDecimalTotals.get(decimal) || { occurrences: 0, quantity: 0 };
      totals.occurrences += Number(group.summary.signature.occurrenceCount || 0);
      totals.quantity += Number(group.summary.signature.totalQuantity || 0);
      oldDecimalTotals.set(decimal, totals);
    }
    const newDecimalTotals = new Map<string, { occurrences: number; quantity: number }>();
    for (const group of newGroups.values()) {
      const decimal = importNormDecimal(group.summary.decimalNumber);
      const totals = newDecimalTotals.get(decimal) || { occurrences: 0, quantity: 0 };
      totals.occurrences += Number(group.summary.signature.occurrenceCount || 0);
      totals.quantity += Number(group.summary.signature.totalQuantity || 0);
      newDecimalTotals.set(decimal, totals);
    }
    const isRevisionRedistribution = (decimal: string) => {
      const oldTotals = oldDecimalTotals.get(decimal);
      const newTotals = newDecimalTotals.get(decimal);
      if (!oldTotals || !newTotals) return false;
      return (
        oldTotals.occurrences === newTotals.occurrences &&
        Math.abs(oldTotals.quantity - newTotals.quantity) <= 1e-9
      );
    };

    const metaByKey = new Map<string, ImportChangeMeta>();
    const changes: { baseline: boolean; added: any[]; changed: any[]; removed: any[] } = {
      baseline: oldGroups.size === 0,
      added: [],
      changed: [],
      removed: [],
    };
    const consumedOldKeys = new Set<string>();
    const fileSuffix = fileName ? `: ${fileName}` : '';
    const importReason = `Обновлена спецификация${fileSuffix}`.slice(0, 500);
    const importedIso = importedAt.toISOString();
    const mergePreviousRemoved = () => {
      const currentKeys = new Set(newGroups.keys());
      const removedKeys = new Set(changes.removed.map((item: any) => item.key));
      for (const previous of previousRemoved) {
        if (!previous || !previous.key) continue;
        if (currentKeys.has(previous.key) || removedKeys.has(previous.key)) continue;
        changes.removed.push({ ...previous, carriedOver: true });
        removedKeys.add(previous.key);
      }
    };
    const buildFieldChanges = (
      fieldsToUse: string[],
      oldSignature: Record<string, string>,
      newSignature: Record<string, string>,
      extra: Record<string, { label: string; oldValue: string; newValue: string }> = {},
    ) => {
      const result: Record<string, { label: string; oldValue: string; newValue: string }> = { ...extra };
      for (const field of fieldsToUse) {
        if (field === 'revision' && extra.revision) continue;
        result[field] = {
          label: IMPORT_CHANGE_LABELS[field] || field,
          oldValue: oldSignature[field] ?? '',
          newValue: newSignature[field] ?? '',
        };
      }
      return result;
    };

    if (oldGroups.size === 0) {
      for (const key of newGroups.keys()) {
        metaByKey.set(key, {
          uploadedAt: importedAt,
          changeType: null,
          previousRevision: null,
          changeReason: null,
          changeDetails: null,
          changedAt: null,
        });
      }
      mergePreviousRemoved();
      return {
        metaByKey,
        changes,
        stats: { added: 0, changed: 0, unchanged: newGroups.size, removed: changes.removed.length, baseline: true },
      };
    }

    for (const [key, newGroup] of newGroups) {
      const newSummary = newGroup.summary;
      const oldSame = oldGroups.get(key);
      if (oldSame) {
        consumedOldKeys.add(key);
        const decimal = importNormDecimal(newSummary.decimalNumber);
        const redistribution = isRevisionRedistribution(decimal);
        let diffFields = Object.keys(newSummary.signature).filter(
          (field) =>
            field !== 'link' &&
            newSummary.signature[field] !== oldSame.summary.signature[field] &&
            !(redistribution && (field === 'occurrenceCount' || field === 'totalQuantity')),
        );
        if (diffFields.length === 0) {
          const representative =
            oldSame.items.find((item) => item.changeType || item.previousRevision) || oldSame.items[0];
          metaByKey.set(key, {
            uploadedAt: representative?.uploadedAt || representative?.createdAt || importedAt,
            changeType: representative?.changeType || null,
            previousRevision: representative?.previousRevision || null,
            changeReason: representative?.changeReason || null,
            changeDetails: representative?.changeDetails || null,
            changedAt: representative?.changedAt || null,
          });
          continue;
        }

        const previousRevision = oldSame.items.find((item) => item.previousRevision)?.previousRevision || null;
        const fieldLabels = Array.from(new Set(diffFields.map((field) => IMPORT_CHANGE_LABELS[field] || field)));
        const fieldChanges = buildFieldChanges(diffFields, oldSame.summary.signature, newSummary.signature);
        const message = `Обновлена спецификация: изменено ${fieldLabels.join(', ')}`;
        const changeDetails = {
          fields: diffFields,
          fieldLabels,
          fieldChanges,
          fileName: fileName || null,
          previousRevision,
          source: 'import',
        };
        metaByKey.set(key, {
          uploadedAt: importedAt,
          changeType: 'changed',
          previousRevision,
          changeReason: importReason,
          changeDetails,
          changedAt: importedAt,
        });
        changes.changed.push({
          key,
          type: 'changed',
          decimalNumber: newSummary.decimalNumber,
          revision: newSummary.revision,
          previousRevision,
          name: newSummary.name,
          fields: diffFields,
          fieldLabels,
          fieldChanges,
          message,
          reason: importReason,
          changedAt: importedIso,
        });
        continue;
      }

      const decimal = importNormDecimal(newSummary.decimalNumber);
      const allOldByDecimal = (oldByDecimal.get(decimal) || [])
        .map((oldKey) => oldGroups.get(oldKey))
        .filter((group): group is NonNullable<typeof group> => !!group);
      const preferredCandidates = allOldByDecimal.filter(
        (group) => !newGroups.has(group.summary.key) && !consumedOldKeys.has(group.summary.key),
      );
      const candidates = preferredCandidates.length > 0 ? preferredCandidates : allOldByDecimal;

      if (candidates.length > 0) {
        candidates.forEach((candidate) => {
          if (!newGroups.has(candidate.summary.key)) consumedOldKeys.add(candidate.summary.key);
        });
        const previousRevision = Array.from(new Set(candidates.map((candidate) => candidate.summary.revision))).join(', ');
        const oldSummary = candidates[0].summary;
        const diffFields = ['revision'];
        for (const field of Object.keys(newSummary.signature)) {
          if (newSummary.signature[field] !== oldSummary.signature[field] && !diffFields.includes(field)) {
            diffFields.push(field);
          }
        }
        const labels = Array.from(new Set(diffFields.map((field) => IMPORT_CHANGE_LABELS[field] || field)));
        const fieldChanges = buildFieldChanges(
          diffFields.filter((field) => field !== 'revision'),
          oldSummary.signature,
          newSummary.signature,
          {
            revision: {
              label: 'ревизия',
              oldValue: previousRevision,
              newValue: newSummary.revision,
            },
          },
        );
        const message = `Обновлена спецификация: ревизия ${previousRevision} → ${newSummary.revision}`;
        const changeDetails = {
          fields: diffFields,
          fieldLabels: labels,
          fieldChanges,
          fileName: fileName || null,
          previousRevision,
          oldRevision: previousRevision,
          newRevision: newSummary.revision,
          source: 'import',
        };
        metaByKey.set(key, {
          uploadedAt: importedAt,
          changeType: 'revision_changed',
          previousRevision,
          changeReason: importReason,
          changeDetails,
          changedAt: importedAt,
        });
        changes.changed.push({
          key,
          type: 'revision_changed',
          decimalNumber: newSummary.decimalNumber,
          revision: newSummary.revision,
          previousRevision,
          name: newSummary.name,
          fields: diffFields,
          fieldLabels: labels,
          fieldChanges,
          message,
          reason: importReason,
          changedAt: importedIso,
        });
        continue;
      }

      const reason = `Добавлено при обновлении спецификации${fileSuffix}`.slice(0, 500);
      const changeDetails = {
        fields: ['added'],
        fieldLabels: ['добавлено'],
        fileName: fileName || null,
        source: 'import',
      };
      metaByKey.set(key, {
        uploadedAt: importedAt,
        changeType: 'added',
        previousRevision: null,
        changeReason: reason,
        changeDetails,
        changedAt: importedAt,
      });
      changes.added.push({
        key,
        type: 'added',
        decimalNumber: newSummary.decimalNumber,
        revision: newSummary.revision,
        previousRevision: null,
        name: newSummary.name,
        fields: ['added'],
        message: 'Добавлено при обновлении спецификации',
        reason,
        changedAt: importedIso,
      });
    }

    for (const [oldKey, oldGroup] of oldGroups) {
      if (newGroups.has(oldKey) || consumedOldKeys.has(oldKey)) continue;
      const oldSummary = oldGroup.summary;
      const oldSignature = oldSummary.signature || {};
      const firstItem = oldGroup.items[0] || {};
      changes.removed.push({
        key: oldKey,
        type: 'removed',
        decimalNumber: oldSummary.decimalNumber,
        revision: oldSummary.revision,
        previousRevision: oldGroup.items.find((item) => item.previousRevision)?.previousRevision || null,
        name: oldSummary.name,
        itemType: oldSignature.itemType || firstItem.itemType || null,
        material: oldSignature.material || firstItem.material || null,
        finish: oldSignature.finish || firstItem.finish || null,
        quantityPerModel: Number(oldSignature.totalQuantity || 0) || Number(firstItem.quantityPerInstance ?? 1),
        quantity: Number(firstItem.quantityPerInstance ?? oldSignature.quantity ?? 1) || 1,
        occurrenceCount: oldGroup.items.length,
        uploadedAt: firstItem.uploadedAt || firstItem.createdAt || importedAt,
        fields: ['removed'],
        fieldLabels: ['удалено'],
        message: 'Позиция удалена из спецификации при обновлении',
        reason: importReason,
        fileName: fileName || null,
        changedAt: importedIso,
        previousValues: {
          name: oldSignature.name || oldSummary.name,
          revision: oldSummary.revision,
          itemType: oldSignature.itemType || firstItem.itemType || '',
          material: oldSignature.material || firstItem.material || '',
          finish: oldSignature.finish || firstItem.finish || '',
          quantity: oldSignature.quantity || String(firstItem.quantityPerInstance ?? ''),
          totalQuantity: oldSignature.totalQuantity || String(firstItem.quantityPerNode ?? firstItem.quantityPerInstance ?? ''),
        },
      });
    }

    mergePreviousRemoved();
    const unchangedCount = Math.max(0, newGroups.size - changes.added.length - changes.changed.length);
    return {
      metaByKey,
      changes,
      stats: {
        added: changes.added.length,
        changed: changes.changed.length,
        unchanged: unchangedCount,
        removed: changes.removed.length,
        baseline: false,
      },
    };
  }

  private normalizeMapping(
    input: Record<string, number | string | null> | string | undefined,
    auto: Mapping,
  ): Mapping {
    if (!input) return auto;
    let parsed: Record<string, number | string | null> = {};
    if (typeof input === 'string') {
      try {
        parsed = JSON.parse(input);
      } catch {
        throw new BadRequestException('Некорректный формат сопоставления колонок');
      }
    } else {
      parsed = input;
    }

    const result: Mapping = {};
    for (const field of IMPORT_FIELDS) {
      const raw = parsed[field.key];
      if (raw === undefined) {
        result[field.key] = auto[field.key] ?? null;
      } else if (raw === null || raw === '') {
        result[field.key] = null;
      } else {
        const num = Number(raw);
        result[field.key] = Number.isFinite(num) && num >= 0 ? num : null;
      }
    }
    return result;
  }

  private rowMetadata(row?: NxRow) {
    if (!row) {
      return {
        quantity: null,
        level: null,
        sortOrder: null,
      };
    }
    return {
      revision: row.revision || null,
      itemType: row.itemType || null,
      material: row.material,
      finish: row.finish,
      revisionStatus: row.revisionStatus,
      revisionApplicability: row.revisionApplicability,
      quantity: row.quantity,
      unitMass: row.unitMass,
      assemblyMass: row.assemblyMass,
      isComposite: row.isComposite,
      overallLength: row.overallLength,
      overallWidth: row.overallWidth,
      overallHeight: row.overallHeight,
      lastModifiedAt: row.lastModifiedAt,
      level: row.level,
      sortOrder: row.order,
    };
  }

  private async parseFile(fileBuffer: Buffer, fileName: string): Promise<ParsedFile> {
    let table: string[][];
    let hyperlinks: (string | null)[][];
    let sourceSheet: string;

    const looksLikeXlsx =
      fileBuffer.length > 1 &&
      fileBuffer[0] === 0x50 &&
      fileBuffer[1] === 0x4b;
    if (fileName.toLowerCase().endsWith('.csv') && !looksLikeXlsx) {
      const text = this.decodeText(fileBuffer);
      table = this.parseCsv(text);
      hyperlinks = table.map((row) => row.map(() => null));
      sourceSheet = fileName;
    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(fileBuffer as any);
      const worksheet = workbook.worksheets[0];
      if (!worksheet) {
        throw new BadRequestException('Файл не содержит листов');
      }
      table = [];
      hyperlinks = [];
      for (let r = 1; r <= worksheet.rowCount; r++) {
        const rowObj = worksheet.getRow(r);
        const cells: string[] = [];
        const links: (string | null)[] = [];
        const maxCols = Math.max(20, rowObj.cellCount);
        for (let c = 1; c <= maxCols; c++) {
          const cell = rowObj.getCell(c);
          cells.push(this.cellToString(cell.value));
          links.push(this.cellHyperlink(cell));
        }
        table.push(cells);
        hyperlinks.push(links);
      }
      sourceSheet = worksheet.name || 'Лист 1';
    }

    const headerRowIndex = this.findHeaderRow(table);
    if (headerRowIndex < 0) {
      throw new BadRequestException('Не удалось найти строку заголовков спецификации');
    }

    const headerRow = table[headerRowIndex] || [];
    const headers = headerRow
      .map((name, index) => ({ index, name: (name || '').replace(/^\uFEFF/, '').trim() }))
      .filter((h) => h.name.length > 0);

    if (headers.length === 0) {
      throw new BadRequestException('Строка заголовков пуста');
    }

    return { sourceSheet, headerRowIndex, headers, table, hyperlinks };
  }

  private cellHyperlink(cell: ExcelJS.Cell): string | null {
    const direct = (cell as unknown as { hyperlink?: string }).hyperlink;
    if (direct) return direct;
    const value = cell.value as { hyperlink?: string } | null;
    if (value && typeof value === 'object' && typeof value.hyperlink === 'string') {
      return value.hyperlink;
    }
    return null;
  }

  private decodeText(buffer: Buffer): string {
    const utf8 = buffer.toString('utf8');
    if (utf8.includes('\uFFFD')) {
      try {
        return new TextDecoder('windows-1251').decode(buffer);
      } catch {
        return utf8;
      }
    }
    return utf8.replace(/^\uFEFF/, '');
  }

  private parseCsv(text: string): string[][] {
    const firstLine = text.split(/\r?\n/)[0] || '';
    const delimiter = this.detectDelimiter(firstLine);
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  private detectDelimiter(line: string): string {
    let commas = 0;
    let semicolons = 0;
    let inQuotes = false;
    for (const ch of line) {
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === ',') commas++;
      else if (!inQuotes && ch === ';') semicolons++;
    }
    return semicolons > commas ? ';' : ',';
  }

  private normalize(value: string): string {
    return (value || '')
      .replace(/^\uFEFF/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  private findHeaderRow(table: string[][]): number {
    for (let i = 0; i < Math.min(10, table.length); i++) {
      const cells = (table[i] || []).map((c) => this.normalize(c));
      const hasId = cells.some((c) => c.includes('идентификатор') || c.includes('обозначение') || c.includes('decimal'));
      const hasName = cells.some((c) => c.includes('имя ревизии') || c.includes('наименование') || c.includes('имя'));
      if (hasId && hasName) return i;
    }
    return -1;
  }

  private autoMapColumns(headerRow: string[]): Mapping {
    const header = headerRow.map((c) => this.normalize(c));
    const find = (...keys: string[]) => {
      for (const key of keys) {
        const exact = header.findIndex((h) => h === key);
        if (exact >= 0) return exact;
      }
      return header.findIndex((h) => h && keys.some((k) => h.includes(k)));
    };

    return {
      order: find('главная', 'row', 'п/п'),
      decimalNumber: find('идентификатор элемента', 'идентификатор', 'обозначение', 'decimal'),
      name: find('имя ревизии', 'наименование', 'имя', 'name'),
      revision: find('ревизия'),
      quantity: find('количество', 'qty', 'кол'),
      itemType: find('тип элемента', 'тип'),
      material: find('материал'),
      finish: find('покрытие', 'finish'),
      revisionStatus: find('статус ревизии', 'статус'),
      level: find('уровень', 'level'),
      revisionApplicability: find('применяемость'),
      unitMass: find('масса на единицу'),
      assemblyMass: find('масса на сборку'),
      isComposite: find('составное'),
      overallLength: find('габаритная длина'),
      overallWidth: find('габаритная ширина'),
      overallHeight: find('габаритная высота'),
      lastModifiedAt: find('дата последнего изменения', 'дата'),
    };
  }

  private parseTable(parsed: ParsedFile, mapping: Mapping): NxRow[] {
    if (mapping.decimalNumber === null || mapping.decimalNumber < 0) {
      throw new BadRequestException('Не сопоставлена колонка «ID элемента» (Идентификатор элемента)');
    }
    if (mapping.name === null || mapping.name < 0) {
      throw new BadRequestException('Не сопоставлена колонка «Имя ревизии»');
    }

    const rows: NxRow[] = [];
    let sequence = 0;

    for (let i = parsed.headerRowIndex + 1; i < parsed.table.length; i++) {
      const cells = parsed.table[i] || [];
      if (cells.every((c) => !c || !c.trim())) continue;

      const get = (key: string) => {
        const col = mapping[key];
        if (col === null || col === undefined || col < 0 || col >= cells.length) return '';
        return cells[col] ?? '';
      };

      const decimalNumber = get('decimalNumber').trim();
      const name = get('name').trim();
      if (!decimalNumber && !name) continue;

      sequence++;
      const rawLevel = get('level');
      const parsedLevel = parseInt(rawLevel, 10);
      const level = Number.isNaN(parsedLevel) ? 0 : parsedLevel;

      const orderRaw = parseInt(get('order'), 10);
      const itemType = get('itemType').trim();
      const isAssembly =
        itemType.toLowerCase().includes('сбороч') ||
        itemType.toLowerCase().includes('assembly') ||
        (this.normalize(name).includes('assembly') && !itemType);

      const orderCol = mapping.order;
      const link = orderCol !== null && orderCol !== undefined && orderCol >= 0
        ? this.extractLink(parsed, i, orderCol, cells)
        : null;

      rows.push({
        order: Number.isNaN(orderRaw) ? sequence : orderRaw,
        decimalNumber: decimalNumber || `ROW-${sequence}`,
        name: name || decimalNumber,
        revision: get('revision').trim() || '00',
        quantity: this.parseIntOrNull(get('quantity')),
        itemType,
        material: this.emptyToNull(get('material')),
        finish: this.emptyToNull(get('finish')),
        revisionStatus: this.emptyToNull(get('revisionStatus')),
        level,
        revisionApplicability: this.emptyToNull(get('revisionApplicability')),
        unitMass: this.parseDecimalOrNull(get('unitMass')),
        assemblyMass: this.parseDecimalOrNull(get('assemblyMass')),
        isComposite: this.parseBoolOrNull(get('isComposite')),
        overallLength: this.parseDecimalOrNull(get('overallLength')),
        overallWidth: this.parseDecimalOrNull(get('overallWidth')),
        overallHeight: this.parseDecimalOrNull(get('overallHeight')),
        lastModifiedAt: this.parseDateOrNull(get('lastModifiedAt')),
        link,
        isAssembly,
      });
    }

    for (let i = 0; i < rows.length; i++) {
      const next = rows[i + 1];
      if (next && next.level > rows[i].level) {
        rows[i].isAssembly = true;
      }
    }

    return rows;
  }

  private extractLink(parsed: ParsedFile, rowIndex: number, col: number, cells: string[]): string | null {
    const hyperlink = parsed.hyperlinks[rowIndex]?.[col];
    if (hyperlink && hyperlink.trim()) {
      return hyperlink.trim();
    }
    const text = (cells[col] || '').trim();
    if (/^(https?:\/\/|nx:\/\/|file:\/\/)/i.test(text)) {
      return text;
    }
    return null;
  }

  private cellToString(value: unknown): string {
    if (value == null) return '';
    if (value instanceof Date) {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${pad(value.getDate())} ${value.toLocaleString('ru-RU', { month: 'short' })} ${value.getFullYear()} ${pad(value.getHours())}:${pad(value.getMinutes())}`;
    }
    if (typeof value === 'string') return value.replace(/^\uFEFF/, '').trim();
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (typeof value === 'object') {
      const v = value as { text?: string; result?: unknown; richText?: { text: string }[]; hyperlink?: string };
      if (v.text != null) return String(v.text).trim();
      if (v.result != null) return this.cellToString(v.result);
      if (v.richText) return v.richText.map((s) => s.text).join('');
    }
    return '';
  }

  private emptyToNull(value: string): string | null {
    const trimmed = (value || '').trim();
    return trimmed ? trimmed : null;
  }

  private parseIntOrNull(value: string): number | null {
    if (!value) return null;
    const cleaned = value.replace(/\s/g, '').replace(',', '.');
    const parsed = parseFloat(cleaned);
    return Number.isNaN(parsed) ? null : Math.round(parsed);
  }

  private parseDecimalOrNull(value: string): string | null {
    if (!value) return null;
    const cleaned = value.replace(/\s/g, '').replace(',', '.');
    if (cleaned === '' || cleaned === '-') return null;
    const parsed = Number(cleaned);
    if (Number.isNaN(parsed)) return null;
    return cleaned;
  }

  private parseBoolOrNull(value: string): boolean | null {
    if (!value) return null;
    const v = value.trim().toLowerCase();
    if (['да', 'yes', 'true', '1', '+', 'x'].includes(v)) return true;
    if (['нет', 'no', 'false', '0', '-'].includes(v)) return false;
    return null;
  }

  private parseDateOrNull(value: string): Date | null {
    if (!value) return null;
    const trimmed = value.trim();

    const match = trimmed.match(
      /^(\d{1,2})\s+([A-Za-zА-Яа-яЁё]+)\.?\s+(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2}))?/
    );
    if (match) {
      const day = parseInt(match[1], 10);
      const monthKey = match[2].toLowerCase().slice(0, 3);
      const month = MONTHS[monthKey];
      const year = parseInt(match[3], 10);
      if (month !== undefined) {
        const hours = match[4] ? parseInt(match[4], 10) : 0;
        const minutes = match[5] ? parseInt(match[5], 10) : 0;
        return new Date(year, month, day, hours, minutes, 0, 0);
      }
    }

    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
}