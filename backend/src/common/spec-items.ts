import type { Prisma, PrismaClient } from '@prisma/client';

export type SpecItemClient = PrismaClient | Prisma.TransactionClient;

/** Ключ позиции спецификации: trim + lower (совпадает с нормализацией импорта и покрытия). */
export const normalizeSpecDecimal = (value?: string | null) =>
  String(value ?? '').trim().toLowerCase();

export const normalizeSpecRevision = (value?: string | null) => {
  const text = String(value ?? '').trim().toLowerCase();
  return text || '00';
};

export const specItemKey = (decimalNumber?: string | null, revision?: string | null) =>
  `${normalizeSpecDecimal(decimalNumber)}||${normalizeSpecRevision(revision)}`;

type SpecKeyInput = { decimalNumber?: string | null; revision?: string | null };

/**
 * Гарантирует наличие стабильных SpecItem для набора позиций модели.
 * Возвращает карту `decimal||revision` -> `spec_items.id`.
 */
export async function ensureSpecItemsForModel(
  client: SpecItemClient,
  modelId: string,
  entries: SpecKeyInput[],
): Promise<Map<string, string>> {
  const needed = new Map<string, { decimalNumber: string; revision: string }>();
  for (const entry of entries) {
    const decimalNumber = normalizeSpecDecimal(entry.decimalNumber);
    if (!decimalNumber) continue;
    const revision = normalizeSpecRevision(entry.revision);
    const key = `${decimalNumber}||${revision}`;
    if (!needed.has(key)) needed.set(key, { decimalNumber, revision });
  }
  const result = new Map<string, string>();
  if (!modelId || needed.size === 0) return result;

  const load = async () => {
    const rows = await client.specItem.findMany({
      where: { modelId },
      select: { id: true, decimalNumber: true, revision: true },
    });
    for (const row of rows) {
      const key = `${row.decimalNumber}||${row.revision}`;
      if (needed.has(key)) result.set(key, row.id);
    }
  };

  await load();
  const missing = [...needed.entries()].filter(([key]) => !result.has(key));
  if (missing.length) {
    await client.specItem.createMany({
      data: missing.map(([, value]) => ({ modelId, ...value })),
      skipDuplicates: true,
    });
    await load();
  }
  return result;
}

/** Возвращает id стабильной позиции спецификации, создавая её при необходимости. */
export async function ensureSpecItemId(
  client: SpecItemClient,
  modelId: string | null | undefined,
  decimalNumber?: string | null,
  revision?: string | null,
): Promise<string | null> {
  const keyDecimal = normalizeSpecDecimal(decimalNumber);
  if (!modelId || !keyDecimal) return null;
  const revisionKey = normalizeSpecRevision(revision);
  const row = await client.specItem.upsert({
    where: {
      modelId_decimalNumber_revision: {
        modelId,
        decimalNumber: keyDecimal,
        revision: revisionKey,
      },
    },
    update: {},
    create: { modelId, decimalNumber: keyDecimal, revision: revisionKey },
    select: { id: true },
  });
  return row.id;
}
