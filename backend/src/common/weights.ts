export const roundWeight = (value: number, digits = 6) => {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

export const toNumberOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const unitMassFromSpecItem = (specItem: any, preferredItemId?: string | null): number | null => {
  const rows: any[] = Array.isArray(specItem?.items) ? specItem.items : [];
  const preferred = preferredItemId ? rows.find((row) => row.id === preferredItemId) : null;
  const ordered = preferred ? [preferred, ...rows.filter((row) => row !== preferred)] : rows;
  for (const row of ordered) {
    const mass = toNumberOrNull(row?.unitMass);
    if (mass !== null) return mass;
  }
  return null;
};

export async function loadSourceItemMasses(prisma: any, lines: any[]): Promise<Map<string, number | null>> {
  const ids = Array.from(
    new Set(
      (lines || [])
        .filter((line) => line?.sourceType === 'item' && line?.sourceId)
        .map((line) => String(line.sourceId)),
    ),
  );
  if (!ids.length) return new Map();
  const items = await prisma.item.findMany({
    where: { id: { in: ids } },
    select: { id: true, unitMass: true },
  });
  return new Map(items.map((item: any) => [item.id, toNumberOrNull(item.unitMass)]));
}

export const decoratePartListLine = (line: any, sourceMasses?: Map<string, number | null>) => {
  const fromSpec = unitMassFromSpecItem(line?.specItem, line?.sourceId);
  const fromSource =
    line?.sourceId && sourceMasses && sourceMasses.has(line.sourceId)
      ? (sourceMasses.get(line.sourceId) ?? null)
      : null;
  const unitMass = fromSpec ?? fromSource;
  const quantity = Number(line?.totalQuantity || line?.quantity || 0);
  const weight = unitMass !== null ? roundWeight(unitMass * quantity) : null;
  return { ...line, unitMass, weight };
};

export const summarizePartListWeight = (lines: any[]) => {
  let total = 0;
  let known = 0;
  let missing = 0;
  for (const line of lines || []) {
    if (line?.weight === null || line?.weight === undefined) {
      missing++;
    } else {
      known++;
      total += Number(line.weight);
    }
  }
  return {
    totalWeight: known > 0 ? roundWeight(total) : null,
    weightComplete: missing === 0,
    linesWithoutWeight: missing,
  };
};

export const batchItemUnitMass = (batchItem: any): number | null => {
  const direct = toNumberOrNull(batchItem?.item?.unitMass);
  if (direct !== null) return direct;
  const orderItem = toNumberOrNull(batchItem?.purchaseOrderItem?.item?.unitMass);
  if (orderItem !== null) return orderItem;
  const fromLine = unitMassFromSpecItem(
    batchItem?.purchaseOrderItem?.partListLine?.specItem,
    batchItem?.purchaseOrderItem?.itemId,
  );
  return fromLine;
};

export const decorateDeliveryBatch = (batch: any) => {
  const items: any[] = Array.isArray(batch?.items) ? batch.items : [];
  let total = 0;
  let known = 0;
  let missing = 0;
  for (const item of items) {
    const unitMass = batchItemUnitMass(item);
    if (unitMass === null) {
      missing++;
      continue;
    }
    known++;
    total += unitMass * Number(item?.quantityExpected || 0);
  }
  const calculatedWeight =
    items.length === 0 ? 0 : known > 0 ? roundWeight(total) : null;
  const manualWeight = toNumberOrNull(batch?.manualWeight);
  const weight = manualWeight !== null ? manualWeight : calculatedWeight;
  return {
    ...batch,
    calculatedWeight,
    manualWeight,
    weight,
    weightOverridden: manualWeight !== null,
    weightComplete: items.length === 0 ? true : missing === 0,
    itemsWithoutWeight: missing,
  };
};

export const decorateAgentBatch = (batch: any) => {
  const deliveryBatches: any[] = Array.isArray(batch?.deliveryBatches)
    ? batch.deliveryBatches.map(decorateDeliveryBatch)
    : [];
  const known = deliveryBatches.filter((row) => row.weight !== null && row.weight !== undefined);
  const calculatedWeight =
    deliveryBatches.length === 0
      ? 0
      : known.length > 0
        ? roundWeight(known.reduce((sum, row) => sum + Number(row.weight), 0))
        : null;
  const manualWeight = toNumberOrNull(batch?.manualWeight);
  const weight = manualWeight !== null ? manualWeight : calculatedWeight;
  const weightComplete =
    deliveryBatches.length === 0
      ? true
      : deliveryBatches.every((row) => row.weight !== null && row.weightComplete);
  return {
    ...batch,
    deliveryBatches,
    calculatedWeight,
    manualWeight,
    weight,
    weightOverridden: manualWeight !== null,
    weightComplete,
  };
};
