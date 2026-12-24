import type { Item, Node as SpecNode, Subnode } from '../types'
import { inputCls, FormField } from './ui'

export interface SpecFormState {
  code: string
  name: string
  description: string
  revision: string
  quantity: string
  itemType: string
  material: string
  finish: string
  status: string
  level: string
  revisionApplicability: string
  unitMass: string
  assemblyMass: string
  isComposite: string
  overallLength: string
  overallWidth: string
  overallHeight: string
  lastModifiedAt: string
  sortOrder: string
  link: string
  comment: string
}

export const emptySpecForm: SpecFormState = {
  code: '',
  name: '',
  description: '',
  revision: '00',
  quantity: '',
  itemType: '',
  material: '',
  finish: '',
  status: '',
  level: '',
  revisionApplicability: '',
  unitMass: '',
  assemblyMass: '',
  isComposite: '',
  overallLength: '',
  overallWidth: '',
  overallHeight: '',
  lastModifiedAt: '',
  sortOrder: '',
  link: '',
  comment: '',
}

const str = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v))

export function toLocalInput(value?: string | null): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function specFormFromItem(item: Item): SpecFormState {
  return {
    code: item.decimalNumber,
    name: item.name,
    description: '',
    revision: item.revision || '00',
    quantity: str(item.quantityPerInstance),
    itemType: item.itemType || '',
    material: item.material || '',
    finish: item.finish || '',
    status: item.status || '',
    level: str(item.level),
    revisionApplicability: item.revisionApplicability || '',
    unitMass: str(item.unitMass),
    assemblyMass: str(item.assemblyMass),
    isComposite: item.isComposite === null || item.isComposite === undefined ? '' : String(item.isComposite),
    overallLength: str(item.overallLength),
    overallWidth: str(item.overallWidth),
    overallHeight: str(item.overallHeight),
    lastModifiedAt: toLocalInput(item.lastModifiedAt),
    sortOrder: str(item.sortOrder),
    link: item.link || '',
    comment: item.comment || '',
  }
}

export function specFormFromSubnode(sn: Subnode): SpecFormState {
  return {
    code: sn.plmCode,
    name: sn.plmName,
    description: '',
    revision: sn.revision || '00',
    quantity: str(sn.quantity),
    itemType: sn.itemType || '',
    material: sn.material || '',
    finish: sn.finish || '',
    status: sn.revisionStatus || '',
    level: str(sn.level),
    revisionApplicability: sn.revisionApplicability || '',
    unitMass: str(sn.unitMass),
    assemblyMass: str(sn.assemblyMass),
    isComposite: sn.isComposite === null || sn.isComposite === undefined ? '' : String(sn.isComposite),
    overallLength: str(sn.overallLength),
    overallWidth: str(sn.overallWidth),
    overallHeight: str(sn.overallHeight),
    lastModifiedAt: toLocalInput(sn.lastModifiedAt),
    sortOrder: str(sn.sortOrder),
    link: '',
    comment: '',
  }
}

export function specFormFromNode(node: SpecNode): SpecFormState {
  return {
    code: node.code || '',
    name: node.name,
    description: node.description || '',
    revision: node.revision || '00',
    quantity: str(node.quantity),
    itemType: node.itemType || '',
    material: node.material || '',
    finish: node.finish || '',
    status: node.revisionStatus || '',
    level: str(node.level),
    revisionApplicability: node.revisionApplicability || '',
    unitMass: str(node.unitMass),
    assemblyMass: str(node.assemblyMass),
    isComposite: node.isComposite === null || node.isComposite === undefined ? '' : String(node.isComposite),
    overallLength: str(node.overallLength),
    overallWidth: str(node.overallWidth),
    overallHeight: str(node.overallHeight),
    lastModifiedAt: toLocalInput(node.lastModifiedAt),
    sortOrder: str(node.sortOrder),
    link: '',
    comment: '',
  }
}

export function buildSpecPayload(form: SpecFormState) {
  const textOrNull = (v: string) => (v.trim() === '' ? null : v.trim())
  const numOrNull = (v: string) => {
    const t = v.trim()
    if (t === '') return null
    const n = Number(t.replace(',', '.'))
    return Number.isNaN(n) ? null : n
  }
  const intOrNull = (v: string) => {
    const t = v.trim()
    if (t === '') return null
    const n = parseInt(t, 10)
    return Number.isNaN(n) ? null : n
  }
  return {
    revision: textOrNull(form.revision),
    itemType: textOrNull(form.itemType),
    material: textOrNull(form.material),
    finish: textOrNull(form.finish),
    revisionStatus: textOrNull(form.status),
    revisionApplicability: textOrNull(form.revisionApplicability),
    quantity: intOrNull(form.quantity),
    unitMass: numOrNull(form.unitMass),
    assemblyMass: numOrNull(form.assemblyMass),
    isComposite: form.isComposite === '' ? null : form.isComposite === 'true',
    overallLength: numOrNull(form.overallLength),
    overallWidth: numOrNull(form.overallWidth),
    overallHeight: numOrNull(form.overallHeight),
    lastModifiedAt: form.lastModifiedAt ? new Date(form.lastModifiedAt).toISOString() : null,
    level: intOrNull(form.level),
    sortOrder: intOrNull(form.sortOrder),
  }
}

export function stripNulls<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const result: Partial<T> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (value !== null && value !== undefined) {
      result[key as keyof T] = value as T[keyof T]
    }
  }
  return result
}

export default function SpecFields({
  form,
  onChange,
  showDescription,
  showItemFields,
}: {
  form: SpecFormState
  onChange: (next: SpecFormState) => void
  showDescription?: boolean
  showItemFields?: boolean
}) {
  const set = (patch: Partial<SpecFormState>) => onChange({ ...form, ...patch })

  return (
    <div className="space-y-4">
      <datalist id="spec-item-types">
        <option value="Деталь" />
        <option value="Стандартное изделие" />
        <option value="Покупное изделие" />
        <option value="Сборочная единица" />
        <option value="detail" />
        <option value="standard" />
        <option value="purchased" />
        <option value="assembly" />
      </datalist>
      <datalist id="spec-item-statuses">
        <option value="Рекомендовано" />
        <option value="Утверждено" />
        <option value="approved" />
        <option value="recommended" />
      </datalist>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField label="ID элемента" required>
          <input className={inputCls} value={form.code} onChange={(e) => set({ code: e.target.value })} placeholder="SAR04.01.021.05" />
        </FormField>
        <div className="sm:col-span-2">
          <FormField label="Имя ревизии / наименование" required>
            <input className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </FormField>
        </div>
      </div>

      {showDescription && (
        <FormField label="Описание">
          <textarea className={inputCls} rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </FormField>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <FormField label="Ревизия">
          <input className={inputCls} value={form.revision} onChange={(e) => set({ revision: e.target.value })} />
        </FormField>
        <FormField label="Количество">
          <input type="number" min={1} className={inputCls} value={form.quantity} onChange={(e) => set({ quantity: e.target.value })} />
        </FormField>
        <FormField label="Уровень">
          <input type="number" min={0} className={inputCls} value={form.level} onChange={(e) => set({ level: e.target.value })} />
        </FormField>
        <FormField label="№ (порядок)">
          <input type="number" min={0} className={inputCls} value={form.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} />
        </FormField>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField label="Тип элемента">
          <input list="spec-item-types" className={inputCls} value={form.itemType} onChange={(e) => set({ itemType: e.target.value })} />
        </FormField>
        <FormField label="Статус ревизии элемента">
          <input list="spec-item-statuses" className={inputCls} value={form.status} onChange={(e) => set({ status: e.target.value })} />
        </FormField>
        <FormField label="Материал">
          <input className={inputCls} value={form.material} onChange={(e) => set({ material: e.target.value })} />
        </FormField>
        <FormField label="Покрытие">
          <input className={inputCls} value={form.finish} onChange={(e) => set({ finish: e.target.value })} />
        </FormField>
        <FormField label="Применяемость ревизии">
          <input className={inputCls} value={form.revisionApplicability} onChange={(e) => set({ revisionApplicability: e.target.value })} />
        </FormField>
        <FormField label="Составное?">
          <select className={inputCls} value={form.isComposite} onChange={(e) => set({ isComposite: e.target.value })}>
            <option value="">— не указано —</option>
            <option value="true">Да</option>
            <option value="false">Нет</option>
          </select>
        </FormField>
      </div>

      {showItemFields && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Ссылка">
            <input className={inputCls} value={form.link} onChange={(e) => set({ link: e.target.value })} placeholder="nx://... или https://..." />
          </FormField>
          <FormField label="Комментарий">
            <input className={inputCls} value={form.comment} onChange={(e) => set({ comment: e.target.value })} />
          </FormField>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <FormField label="Масса на единицу">
          <input type="number" step="any" className={inputCls} value={form.unitMass} onChange={(e) => set({ unitMass: e.target.value })} />
        </FormField>
        <FormField label="Масса на сборку">
          <input type="number" step="any" className={inputCls} value={form.assemblyMass} onChange={(e) => set({ assemblyMass: e.target.value })} />
        </FormField>
        <FormField label="Дата последнего изменения">
          <input type="datetime-local" className={inputCls} value={form.lastModifiedAt} onChange={(e) => set({ lastModifiedAt: e.target.value })} />
        </FormField>
        <FormField label="Габаритная длина Д">
          <input type="number" step="any" className={inputCls} value={form.overallLength} onChange={(e) => set({ overallLength: e.target.value })} />
        </FormField>
        <FormField label="Габаритная ширина Д">
          <input type="number" step="any" className={inputCls} value={form.overallWidth} onChange={(e) => set({ overallWidth: e.target.value })} />
        </FormField>
        <FormField label="Габаритная высота Д">
          <input type="number" step="any" className={inputCls} value={form.overallHeight} onChange={(e) => set({ overallHeight: e.target.value })} />
        </FormField>
      </div>
    </div>
  )
}