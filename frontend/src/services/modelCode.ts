type ModelLike = {
  code?: string | null
  fullCode?: string | null
  generation?: { code?: string | null } | null
  project?: { code?: string | null } | null
}

export function modelCode(model?: ModelLike | null, projectCode?: string | null): string {
  if (!model) return ''
  if (model.fullCode) return model.fullCode
  const project = model.project?.code || projectCode || ''
  const generation = model.generation?.code || ''
  if (project && generation) return `${project}${generation}.${model.code || ''}`
  return model.code || ''
}

export function modelLabel(
  model?: (ModelLike & { name?: string | null }) | null,
  projectCode?: string | null,
): string {
  if (!model) return ''
  const code = modelCode(model, projectCode)
  return model.name ? `${code} — ${model.name}` : code
}

export function defaultSerial(
  projectCode: string | null | undefined,
  generationCode: string | null | undefined,
  versionCode: string | null | undefined,
  instanceCode: string,
): string {
  return `${String(projectCode || '').trim()}${String(generationCode || '').trim()}.${String(versionCode || '').trim()}-${String(instanceCode || '').trim()}`
}
