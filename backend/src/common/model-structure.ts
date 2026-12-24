export const INSTANCE_STATUSES = [
  'planned',
  'in_production',
  'assembled',
  'in_operation',
  'decommissioned',
] as const;

export const NUMERIC_CODE_RE = /^\d+$/;

export function normalizeCode(value: string) {
  return String(value ?? '').trim();
}

export function formatInstanceCode(ordinal: number) {
  return String(ordinal).padStart(3, '0');
}

export function nextInstanceCode(codes: string[]) {
  let max = 0;
  for (const code of codes) {
    if (NUMERIC_CODE_RE.test(code)) {
      const value = Number(code);
      if (Number.isFinite(value) && value > max) max = value;
    }
  }
  return formatInstanceCode(max + 1);
}

export function buildVersionLabel(
  projectCode: string | null | undefined,
  generationCode: string | null | undefined,
  versionCode: string | null | undefined,
) {
  const project = String(projectCode ?? '').trim();
  const generation = String(generationCode ?? '').trim();
  const version = String(versionCode ?? '').trim();
  return `${project}${generation}${version ? `.${version}` : ''}`;
}

export function buildInstanceSerial(
  projectCode: string | null | undefined,
  generationCode: string | null | undefined,
  versionCode: string | null | undefined,
  instanceCode: string,
) {
  const project = String(projectCode ?? '').trim();
  const generation = String(generationCode ?? '').trim();
  const version = String(versionCode ?? '').trim();
  const instance = String(instanceCode ?? '').trim();
  return `${project}${generation}.${version}-${instance}`;
}

export function parseLegacyVersionCode(rawCode: string, projectCode?: string | null) {
  const code = String(rawCode ?? '').trim();
  const digits = code.replace(/[^0-9.]+/g, '').replace(/^\.+/, '');
  const [first, second] = digits.split('.');
  if (first && second) return { generationCode: first, versionCode: second };
  if (first && !second) {
    const project = String(projectCode ?? '').trim();
    if (project && code.toUpperCase().startsWith(project.toUpperCase()) && code.length > project.length) {
      return { generationCode: first, versionCode: '1' };
    }
    return { generationCode: first, versionCode: '1' };
  }
  return { generationCode: '1', versionCode: '1' };
}

export async function refreshVersionAutoSerials(tx: any, versionId: string) {
  const version = await tx.model.findUnique({
    where: { id: versionId },
    include: {
      project: { select: { code: true } },
      generation: { select: { code: true } },
      instances: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!version) return;
  for (const instance of version.instances) {
    if (instance.serialIsManual) continue;
    const serial = buildInstanceSerial(
      version.project?.code,
      version.generation?.code,
      version.code,
      instance.code,
    );
    if (serial !== instance.serial) {
      await tx.modelInstance.update({ where: { id: instance.id }, data: { serial } });
    }
  }
}

export async function createInstancesForVersion(
  tx: any,
  versionId: string,
  count: number,
  waveId?: string | null,
) {
  if (count <= 0) return [];
  const version = await tx.model.findUnique({
    where: { id: versionId },
    include: {
      project: { select: { code: true } },
      generation: { select: { code: true } },
      instances: { select: { code: true, serial: true } },
    },
  });
  if (!version) throw new Error('Версия не найдена');

  let max = 0;
  const usedCodes = new Set<string>();
  for (const instance of version.instances) {
    usedCodes.add(instance.code);
    if (NUMERIC_CODE_RE.test(instance.code)) {
      const value = Number(instance.code);
      if (Number.isFinite(value) && value > max) max = value;
    }
  }

  const created: any[] = [];
  for (let i = 0; i < count; i += 1) {
    let next = max + 1;
    let code = formatInstanceCode(next);
    while (usedCodes.has(code)) {
      next += 1;
      code = formatInstanceCode(next);
    }
    max = next;
    usedCodes.add(code);
    const serial = buildInstanceSerial(
      version.project?.code,
      version.generation?.code,
      version.code,
      code,
    );
    const existingSerial = await tx.modelInstance.findUnique({ where: { serial }, select: { id: true } });
    if (existingSerial) {
      throw new Error(`Серийный номер ${serial} уже используется`);
    }
    const instance = await tx.modelInstance.create({
      data: {
        versionId,
        waveId: waveId || null,
        code,
        serial,
        serialIsManual: false,
        status: 'planned',
      },
    });
    created.push(instance);
  }
  return created;
}

export async function syncWaveInstancesCount(tx: any, waveId: string | null | undefined) {
  if (!waveId) return;
  const wave = await tx.wave.findUnique({ where: { id: waveId }, select: { id: true, isSupplementary: true } });
  if (!wave || wave.isSupplementary) return;
  const count = await tx.modelInstance.count({ where: { waveId } });
  await tx.wave.update({ where: { id: waveId }, data: { instancesCount: count } });
}
