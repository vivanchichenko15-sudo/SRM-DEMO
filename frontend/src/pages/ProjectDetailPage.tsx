import { FormEvent, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Plus,
  Trash2,
  Pencil,
  ChevronDown,
  ChevronRight,
  Layers,
  Boxes,
  Upload,
  Puzzle,
  Search,
  X,
  Settings,
  ClipboardList,
} from 'lucide-react'
import Layout from '../components/Layout'
import SpecTable from '../components/SpecTable'
import {
  StatusBadge,
  Modal,
  FormField,
  ErrorBox,
  LoadingBlock,
  EmptyState,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '../components/ui'
import SpecFields, {
  SpecFormState,
  buildSpecPayload,
  emptySpecForm,
  specFormFromItem,
  specFormFromNode,
  specFormFromSubnode,
  stripNulls,
} from '../components/SpecFields'
import { api, getErrorMessage } from '../services/api'
import {
  PROJECT_STATUSES,
  MODEL_STATUSES,
  INSTANCE_STATUSES,
  ITEM_TYPES,
  ITEM_STATUSES,
  statusOf,
  formatLifespan,
  toOptions,
} from '../services/labels'
import { defaultSerial, modelCode } from '../services/modelCode'
import { DEFAULT_SPEC_COLUMNS, SPEC_SETTINGS_KEY, useTableColumns } from '../services/tableSettings'
import type { Item, Model, ModelGeneration, ModelInstance, Node as SpecNode, ProjectDetail, Subnode } from '../types'

const emptyModel = { generationId: '', name: '', code: '', description: '', status: 'planning' }
const emptyGeneration = { code: '', name: '', description: '' }
const emptyInstance = { code: '', name: '', serial: '', status: 'planned', notes: '' }

type SpecModalState = {
  kind: 'node' | 'subnode' | 'item'
  mode: 'create' | 'edit'
  id?: string
  modelId?: string
  nodeId?: string
  parentId?: string | null
  subnodeId?: string
}

const countSubnodeItems = (sn: Subnode): number =>
  (sn.items?.length || 0) + (sn.children || []).reduce((sum, child) => sum + countSubnodeItems(child), 0)

const countModelItems = (m: Model): number =>
  (m.nodes || []).reduce(
    (sum, n) => sum + (n.subnodes || []).reduce((s, sn) => s + countSubnodeItems(sn), 0),
    0
  )

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [expandedModels, setExpandedModels] = useState<Record<string, boolean>>({})
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({})
  const [expandedSubnodes, setExpandedSubnodes] = useState<Record<string, boolean>>({})

  const [generationModal, setGenerationModal] = useState(false)
  const [editingGeneration, setEditingGeneration] = useState<ModelGeneration | null>(null)
  const [generationForm, setGenerationForm] = useState(emptyGeneration)

  const [modelModal, setModelModal] = useState(false)
  const [editingModel, setEditingModel] = useState<Model | null>(null)
  const [modelForm, setModelForm] = useState(emptyModel)

  const [expandedInstances, setExpandedInstances] = useState<Record<string, boolean>>({})
  const [instanceModal, setInstanceModal] = useState<{ version: Model; instance?: ModelInstance } | null>(null)
  const [instanceForm, setInstanceForm] = useState(emptyInstance)
  const [bulkModal, setBulkModal] = useState<{ version: Model; count: number } | null>(null)

  const [specModal, setSpecModal] = useState<SpecModalState | null>(null)
  const [specForm, setSpecForm] = useState<SpecFormState>(emptySpecForm)

  const [error, setError] = useState<string | null>(null)

  const { columns: specColumns } = useTableColumns(SPEC_SETTINGS_KEY, DEFAULT_SPEC_COLUMNS)
  const [searchQuery, setSearchQuery] = useState('')
  const [nodeFilter, setNodeFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [dateSort, setDateSort] = useState<'default' | 'new' | 'old'>('default')

  const queryKey = ['project', id]
  const { data: project, isLoading, error: loadError } = useQuery({
    queryKey,
    queryFn: async () => (await api.get<ProjectDetail>(`/api/projects/${id}`)).data,
    enabled: !!id,
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey })
    qc.invalidateQueries({ queryKey: ['projects'] })
    qc.invalidateQueries({ queryKey: ['models'] })
    qc.invalidateQueries({ queryKey: ['models-all'] })
    qc.invalidateQueries({ queryKey: ['model-generations'] })
    qc.invalidateQueries({ queryKey: ['waves'] })
  }

  const saveGeneration = useMutation({
    mutationFn: async () => {
      const payload = {
        code: generationForm.code.trim(),
        name: generationForm.name.trim() || `Модель ${project?.code || ''}${generationForm.code.trim()}`,
        description: generationForm.description.trim() || undefined,
      }
      if (editingGeneration) return api.put(`/api/model-generations/${editingGeneration.id}`, payload)
      return api.post('/api/model-generations', { ...payload, projectId: id })
    },
    onSuccess: () => {
      setGenerationModal(false)
      setEditingGeneration(null)
      setGenerationForm(emptyGeneration)
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteGeneration = useMutation({
    mutationFn: async (generationId: string) => api.delete(`/api/model-generations/${generationId}`),
    onSuccess: invalidate,
    onError: (err) => setError(getErrorMessage(err)),
  })

  const saveModel = useMutation({
    mutationFn: async () => {
      const payload = {
        generationId: modelForm.generationId,
        name: modelForm.name.trim(),
        code: modelForm.code.trim(),
        description: modelForm.description.trim() || undefined,
        status: modelForm.status,
      }
      if (editingModel) return api.put(`/api/models/${editingModel.id}`, payload)
      return api.post('/api/models', payload)
    },
    onSuccess: () => { setModelModal(false); setEditingModel(null); setModelForm(emptyModel); setError(null); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteModel = useMutation({
    mutationFn: async (modelId: string) => api.delete(`/api/models/${modelId}`),
    onSuccess: invalidate,
    onError: (err) => setError(getErrorMessage(err)),
  })

  const saveInstance = useMutation({
    mutationFn: async () => {
      if (!instanceModal) throw new Error('Не выбран экземпляр')
      const serial = instanceForm.serial.trim()
      const payload: Record<string, unknown> = {
        name: instanceForm.name.trim() || null,
        status: instanceForm.status,
        notes: instanceForm.notes.trim() || null,
        serial: serial || null,
      }
      if (instanceForm.code.trim()) payload.code = instanceForm.code.trim()
      if (instanceModal.instance) {
        return api.put(`/api/model-instances/${instanceModal.instance.id}`, payload)
      }
      if (!payload.code) delete payload.code
      if (!serial) delete payload.serial
      return api.post(`/api/models/${instanceModal.version.id}/instances`, payload)
    },
    onSuccess: () => {
      setInstanceModal(null)
      setInstanceForm(emptyInstance)
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteInstance = useMutation({
    mutationFn: async (instanceId: string) => api.delete(`/api/model-instances/${instanceId}`),
    onSuccess: invalidate,
    onError: (err) => setError(getErrorMessage(err)),
  })

  const createBulkInstances = useMutation({
    mutationFn: async () => {
      if (!bulkModal) throw new Error('Не выбрана версия')
      return api.post(`/api/models/${bulkModal.version.id}/instances/bulk`, { count: bulkModal.count })
    },
    onSuccess: () => { setBulkModal(null); setError(null); invalidate() },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const saveSpec = useMutation({
    mutationFn: async () => {
      if (!specModal) throw new Error('Не указан тип сохраняемой записи')
      const name = specForm.name.trim()
      const code = specForm.code.trim()
      if (!code || !name) throw new Error('Укажите обозначение и наименование')
      const base = buildSpecPayload(specForm)

      if (specModal.kind === 'node') {
        const data: Record<string, unknown> = {
          ...base,
          name,
          code,
          description: specForm.description.trim() || undefined,
        }
        if (specModal.mode === 'create') {
          return api.post('/api/nodes', { ...stripNulls(data), modelId: specModal.modelId })
        }
        return api.put(`/api/nodes/${specModal.id}`, data)
      }

      if (specModal.kind === 'subnode') {
        const data: Record<string, unknown> = {
          ...base,
          plmCode: code,
          plmName: name,
        }
        if (specModal.mode === 'create') {
          return api.post('/api/subnodes', {
            ...stripNulls(data),
            nodeId: specModal.nodeId,
            parentId: specModal.parentId || undefined,
          })
        }
        return api.put(`/api/subnodes/${specModal.id}`, data)
      }

      const parsedQty = parseInt(specForm.quantity, 10)
      const qty = Number.isNaN(parsedQty) ? 1 : Math.max(1, parsedQty)
      const data: Record<string, unknown> = {
        decimalNumber: code,
        name,
        revision: specForm.revision.trim() || '00',
        material: base.material,
        finish: base.finish,
        quantityPerInstance: qty,
        itemType: base.itemType || 'Деталь',
        status: base.revisionStatus || 'Рекомендовано',
        revisionApplicability: base.revisionApplicability,
        unitMass: base.unitMass,
        assemblyMass: base.assemblyMass,
        isComposite: base.isComposite,
        overallLength: base.overallLength,
        overallWidth: base.overallWidth,
        overallHeight: base.overallHeight,
        lastModifiedAt: base.lastModifiedAt,
        link: specForm.link.trim() || null,
        comment: specForm.comment.trim() || null,
        level: base.level,
        sortOrder: base.sortOrder,
      }
      if (specModal.mode === 'create') {
        return api.post('/api/items', {
          ...stripNulls(data),
          subnodeId: specModal.subnodeId,
          quantityPerNode: qty,
        })
      }
      return api.put(`/api/items/${specModal.id}`, data)
    },
    onSuccess: () => {
      setSpecModal(null)
      setSpecForm(emptySpecForm)
      setError(null)
      invalidate()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const deleteEntity = useMutation({
    mutationFn: async ({ kind, entityId }: { kind: 'node' | 'subnode' | 'item'; entityId: string }) => {
      const urls = { node: '/api/nodes', subnode: '/api/subnodes', item: '/api/items' }
      return api.delete(`${urls[kind]}/${entityId}`)
    },
    onSuccess: invalidate,
    onError: (err) => setError(getErrorMessage(err)),
  })

  if (isLoading) return <Layout><LoadingBlock /></Layout>
  if (!project) {
    return (
      <Layout>
        <ErrorBox message={loadError ? getErrorMessage(loadError) : 'Проект не найден'} />
        <Link to="/projects" className={btnSecondary}><ArrowLeft className="w-4 h-4" /> К проектам</Link>
      </Layout>
    )
  }

  const pst = statusOf(PROJECT_STATUSES, project.status)

  const nextNumericCode = (values: (string | null | undefined)[], pad = false) => {
    const max = values.reduce((acc, value) => {
      if (value && /^\d+$/.test(value)) return Math.max(acc, Number(value))
      return acc
    }, 0)
    const next = max + 1
    return pad ? String(next).padStart(3, '0') : String(next)
  }

  const openGenerationCreate = () => {
    const code = nextNumericCode((project.modelGenerations || []).map((g) => g.code))
    setEditingGeneration(null)
    setGenerationForm({ ...emptyGeneration, code })
    setError(null)
    setGenerationModal(true)
  }

  const openGenerationEdit = (generation: ModelGeneration) => {
    setEditingGeneration(generation)
    setGenerationForm({
      code: generation.code,
      name: generation.name || '',
      description: generation.description || '',
    })
    setError(null)
    setGenerationModal(true)
  }

  const openModelCreate = (generationId: string) => {
    const generation = (project.modelGenerations || []).find((g) => g.id === generationId)
    const code = nextNumericCode((generation?.versions || []).map((v) => v.code))
    setEditingModel(null)
    setModelForm({ ...emptyModel, generationId, code })
    setError(null)
    setModelModal(true)
  }

  const openModelEdit = (m: Model) => {
    setEditingModel(m)
    setError(null)
    setModelForm({
      generationId: m.generationId || m.generation?.id || (project.modelGenerations || [])[0]?.id || '',
      name: m.name,
      code: m.code,
      description: m.description || '',
      status: m.status,
    })
    setModelModal(true)
  }

  const openInstanceCreate = (version: Model) => {
    const code = nextNumericCode((version.instances || []).map((inst) => inst.code), true)
    setInstanceForm({ ...emptyInstance, code })
    setInstanceModal({ version })
    setError(null)
  }

  const openInstanceEdit = (version: Model, instance: ModelInstance) => {
    setInstanceForm({
      code: instance.code,
      name: instance.name || '',
      serial: instance.serialIsManual ? instance.serial : '',
      status: instance.status,
      notes: instance.notes || '',
    })
    setInstanceModal({ version, instance })
    setError(null)
  }

  const openCreateNode = (modelId: string) => {
    setError(null)
    setSpecForm({ ...emptySpecForm, level: '0', quantity: '1', itemType: 'Сборочная единица', status: 'Рекомендовано' })
    setSpecModal({ kind: 'node', mode: 'create', modelId })
  }

  const openEditNode = (node: SpecNode) => {
    setError(null)
    setSpecForm(specFormFromNode(node))
    setSpecModal({ kind: 'node', mode: 'edit', id: node.id, modelId: node.modelId })
  }

  const openCreateSubnode = (nodeId: string, parentId: string | null, parentLevel: number) => {
    setError(null)
    setSpecForm({
      ...emptySpecForm,
      level: String(parentLevel + 1),
      quantity: '1',
      itemType: 'Сборочная единица',
      status: 'Рекомендовано',
    })
    setSpecModal({ kind: 'subnode', mode: 'create', nodeId, parentId })
  }

  const openEditSubnode = (sn: Subnode) => {
    setError(null)
    setSpecForm(specFormFromSubnode(sn))
    setSpecModal({ kind: 'subnode', mode: 'edit', id: sn.id, nodeId: sn.nodeId })
  }

  const openCreateItem = (subnodeId: string, parentLevel: number) => {
    setError(null)
    setSpecForm({
      ...emptySpecForm,
      level: String(parentLevel + 1),
      quantity: '1',
      itemType: 'Деталь',
      status: 'Рекомендовано',
    })
    setSpecModal({ kind: 'item', mode: 'create', subnodeId })
  }

  const openEditItem = (item: Item) => {
    setError(null)
    setSpecForm(specFormFromItem(item))
    setSpecModal({ kind: 'item', mode: 'edit', id: item.id, subnodeId: item.subnodeId })
  }

  const confirmDelete = (kind: 'node' | 'subnode' | 'item', entityId: string, message: string) => {
    if (window.confirm(message)) deleteEntity.mutate({ kind, entityId })
  }

  const submitGeneration = (e: FormEvent) => {
    e.preventDefault()
    if (!/^\d+$/.test(generationForm.code.trim())) {
      setError('Код модели должен состоять только из цифр')
      return
    }
    saveGeneration.mutate()
  }

  const submitModel = (e: FormEvent) => {
    e.preventDefault()
    if (!modelForm.generationId) { setError('Выберите модель (поколение)'); return }
    if (!modelForm.name.trim() || !modelForm.code.trim()) { setError('Укажите название и код версии'); return }
    if (!/^\d+$/.test(modelForm.code.trim())) { setError('Код версии должен состоять только из цифр'); return }
    saveModel.mutate()
  }

  const submitInstance = (e: FormEvent) => {
    e.preventDefault()
    if (!instanceForm.code.trim() || !/^\d+$/.test(instanceForm.code.trim())) {
      setError('Порядковый номер должен состоять только из цифр')
      return
    }
    saveInstance.mutate()
  }

  const submitSpec = (e: FormEvent) => {
    e.preventDefault()
    if (!specForm.code.trim() || !specForm.name.trim()) {
      setError('Укажите обозначение и наименование')
      return
    }
    saveSpec.mutate()
  }

  const modalTitle = () => {
    if (!specModal) return ''
    const names = { node: 'узел', subnode: 'подсборку', item: 'позицию' }
    return specModal.mode === 'create'
      ? `Добавить ${names[specModal.kind]}`
      : `Редактировать ${names[specModal.kind]}`
  }

  const renderSubnode = (sn: Subnode, depth: number) => {
    const open = !!expandedSubnodes[sn.id]
    const items = sn.items || []
    const children = sn.children || []
    const stCfg = sn.revisionStatus ? statusOf(ITEM_STATUSES, sn.revisionStatus) : null
    const typeCfg = sn.itemType ? statusOf(ITEM_TYPES, sn.itemType) : null

    return (
      <div key={sn.id} className="border border-gray-200 rounded-lg bg-white" style={{ marginLeft: Math.min(depth, 3) * 12 }}>
        <div className="px-4 py-2.5 bg-gray-50 rounded-t-lg flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            className="flex items-center gap-2 text-left min-w-0 flex-wrap"
            onClick={() => setExpandedSubnodes((s) => ({ ...s, [sn.id]: !s[sn.id] }))}
          >
            {open ? <ChevronDown className="w-4 h-4 text-gray-500 shrink-0" /> : <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />}
            <Puzzle className="w-4 h-4 text-gray-400 shrink-0" />
            <span className="font-mono text-xs bg-white border border-gray-200 px-1.5 py-0.5 rounded">{sn.plmCode}</span>
            <span className="font-medium text-gray-800 text-sm">{sn.plmName}</span>
            {sn.revision && <span className="text-xs text-gray-400">рев. {sn.revision}</span>}
            {typeCfg && <StatusBadge label={typeCfg.label} className={typeCfg.className} />}
            {stCfg && <StatusBadge label={stCfg.label} className={stCfg.className} />}
            <span className="text-xs text-gray-400">ур. {sn.level ?? depth}</span>
            <span className="text-xs text-gray-400">позиций: {countSubnodeItems(sn)}</span>
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openCreateSubnode(sn.nodeId, sn.id, sn.level ?? depth)}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs text-blue-700 hover:bg-blue-100 rounded"
            >
              <Plus className="w-3.5 h-3.5" /> Подсборка
            </button>
            <button
              type="button"
              onClick={() => openCreateItem(sn.id, sn.level ?? depth)}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs text-blue-700 hover:bg-blue-100 rounded"
            >
              <Plus className="w-3.5 h-3.5" /> Элемент
            </button>
            <button type="button" onClick={() => openEditSubnode(sn)} className="p-1.5 text-gray-500 hover:text-blue-600 rounded" title="Редактировать подсборку">
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => confirmDelete('subnode', sn.id, `Удалить подсборку «${sn.plmName}» со всеми вложенными элементами?`)}
              className="p-1.5 text-gray-500 hover:text-red-600 rounded"
              title="Удалить подсборку"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {open && (
          <div className="p-4 space-y-3 border-t border-gray-100">
            {items.length > 0 && (
              <SpecTable
                items={items}
                columns={specColumns}
                onEdit={openEditItem}
                onDelete={(it) => confirmDelete('item', it.id, `Удалить позицию «${it.name}»?`)}
                dateSort={dateSort}
                title={`Спецификация: ${sn.plmCode} ${sn.plmName}`}
              />
            )}

            {children.map((child) => renderSubnode(child, depth + 1))}

            {items.length === 0 && children.length === 0 && (
              <p className="text-sm text-gray-500">В подсборке нет элементов.</p>
            )}
          </div>
        )}
      </div>
    )
  }

  const allSpecItems: { item: Item; location: string; nodeId: string }[] = []
  const collectSubnode = (sn: Subnode, modelName: string, nodeName: string, nodeId: string) => {
    for (const it of sn.items || []) {
      allSpecItems.push({ item: it, location: `${modelName} / ${nodeName} / ${sn.plmName}`, nodeId })
    }
    for (const ch of sn.children || []) collectSubnode(ch, modelName, nodeName, nodeId)
  }
  for (const m of project.models) {
    const modelName = `${modelCode(m, project.code)} ${m.name}`
    for (const n of m.nodes || []) {
      for (const sn of n.subnodes || []) collectSubnode(sn, modelName, n.name, n.id)
    }
  }

  const nodeOptions = project.models.flatMap((m) =>
    (m.nodes || []).map((n) => ({
      id: n.id,
      label: `${modelCode(m, project.code)} ${m.name} / ${n.name}${n.code ? ' — ' + n.code : ''}`,
    }))
  )

  const q = searchQuery.trim().toLowerCase()
  const fromTs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null
  const toTs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null
  const hasGlobalFilters = q !== '' || nodeFilter !== 'all' || !!dateFrom || !!dateTo || dateSort !== 'default'

  const searchResults = allSpecItems
    .filter(({ item, location, nodeId }) => {
      if (nodeFilter !== 'all' && nodeId !== nodeFilter) return false
      const uploaded = new Date(item.uploadedAt || item.createdAt || item.updatedAt || 0).getTime()
      if (fromTs !== null && uploaded < fromTs) return false
      if (toTs !== null && uploaded > toTs) return false
      if (q) {
        const haystack = [
          item.decimalNumber,
          item.name,
          item.revision,
          item.material,
          item.finish,
          item.comment,
          item.link,
          item.itemType,
          item.status,
          item.revisionApplicability,
          location,
        ].filter(Boolean).join(' ').toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
    .map(({ item, location }) => ({ ...item, location }))

  const clearGlobalFilters = () => {
    setSearchQuery('')
    setNodeFilter('all')
    setDateFrom('')
    setDateTo('')
    setDateSort('default')
  }

  return (
    <Layout>
      <div className="mb-4">
        <button onClick={() => navigate('/projects')} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft className="w-4 h-4" /> Все проекты
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-start gap-5">
          <div className="lg:w-80 shrink-0">
            <div className="flex items-center gap-3 mb-2">
              <span className="font-mono text-xs bg-gray-100 px-2 py-1 rounded">{project.code}</span>
              <StatusBadge label={pst.label} className={pst.className} />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">{project.name}</h2>
            {project.description && <p className="text-gray-500 mt-1">{project.description}</p>}
            <p className="text-sm text-gray-500 mt-2">
              Срок жизни проекта: <span className="font-medium text-gray-700">{formatLifespan(project.startDate, project.deadlineDate)}</span>
              {project.responsibleUser && (
                <> · Ответственный: {project.responsibleUser.firstName} {project.responsibleUser.lastName}</>
              )}
            </p>
          </div>

          <div className="flex-1 min-w-0 lg:pl-5 lg:border-l border-gray-100">
            <div className="flex flex-wrap gap-2 justify-end mb-4">
              <Link to="/settings/projects" className={btnSecondary} title="Настройки таблиц блока">
                <Settings className="w-4 h-4" /> Настройки
              </Link>
              <Link to={`/procurement?projectId=${project.id}`} className={btnSecondary}>
                <ClipboardList className="w-4 h-4" /> Закупки проекта
              </Link>
              <Link to={`/import?projectId=${project.id}`} className={btnSecondary}>
                <Upload className="w-4 h-4" /> Импорт спецификации
              </Link>
              <button className={btnPrimary} onClick={openGenerationCreate}>
                <Plus className="w-4 h-4" /> Модель
              </button>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[220px]">
                <label className="block text-xs font-medium text-gray-500 mb-1">Сквозной поиск по позициям проекта</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <input
                    className={`${inputCls} pl-9`}
                    placeholder="ID элемента, имя ревизии, материал, комментарий, ссылка..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>
              <div className="w-full sm:w-52">
                <label className="block text-xs font-medium text-gray-500 mb-1">Узел для поиска</label>
                <select className={inputCls} value={nodeFilter} onChange={(e) => setNodeFilter(e.target.value)}>
                  <option value="all">Все узлы</option>
                  {nodeOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="w-full sm:w-36">
                <label className="block text-xs font-medium text-gray-500 mb-1">Дата выгрузки с</label>
                <input type="date" className={inputCls} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div className="w-full sm:w-36">
                <label className="block text-xs font-medium text-gray-500 mb-1">по</label>
                <input type="date" className={inputCls} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
              <div className="w-full sm:w-48">
                <label className="block text-xs font-medium text-gray-500 mb-1">Сортировка по дате выгрузки</label>
                <select className={inputCls} value={dateSort} onChange={(e) => setDateSort(e.target.value as 'default' | 'new' | 'old')}>
                  <option value="default">По порядку (№)</option>
                  <option value="new">Сначала новые</option>
                  <option value="old">Сначала старые</option>
                </select>
              </div>
              {hasGlobalFilters && (
                <button type="button" onClick={clearGlobalFilters} className={`${btnSecondary} shrink-0`} title="Сбросить сквозной поиск">
                  <X className="w-4 h-4" /> Сбросить
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {error && <ErrorBox message={error} />}

      {hasGlobalFilters && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 mb-6">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-semibold text-gray-900">
              Результаты сквозного поиска <span className="text-gray-400 font-normal">({searchResults.length})</span>
            </h3>
          </div>
          <SpecTable
            items={searchResults}
            columns={specColumns}
            showLocation
            dateSort={dateSort}
            onEdit={openEditItem}
            onDelete={(it) => confirmDelete('item', it.id, `Удалить позицию «${it.name}»?`)}
            title="Результаты сквозного поиска"
            emptyText="По заданным условиям позиции не найдены"
          />
        </div>
      )}

      {(project.modelGenerations || []).length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <EmptyState
            title="Моделей пока нет"
            description="Создайте модель (поколение), затем версию с собственной спецификацией, экземпляры и импортируйте спецификацию из NX"
            action={<button className={btnPrimary} onClick={openGenerationCreate}><Plus className="w-4 h-4" /> Создать модель</button>}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {(project.modelGenerations || []).map((generation) => {
            const genVersions = generation.versions || []
            const genInstances = genVersions.reduce((sum, version) => sum + (version.instances?.length || 0), 0)
            const genLabel = `Модель ${project.code}${generation.code}`
            return (
              <div key={generation.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/80 border-b border-gray-100">
                  <div className="flex items-center gap-3 min-w-0 flex-wrap">
                    <span className="font-mono text-xs bg-white border border-gray-200 px-2 py-1 rounded">{project.code}{generation.code}</span>
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase text-gray-400">Модель (поколение)</p>
                      <h3 className="font-semibold text-gray-900 truncate">{generation.name || genLabel}</h3>
                    </div>
                    <span className="text-xs text-gray-500">
                      Версий: <b className="text-gray-700">{genVersions.length}</b> · Экземпляров: <b className="text-gray-700">{genInstances}</b>
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => openModelCreate(generation.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-50 rounded-lg border border-blue-200"
                    >
                      <Plus className="w-4 h-4" /> Версия
                    </button>
                    <button type="button" onClick={() => openGenerationEdit(generation)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Редактировать модель (поколение)">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Удалить модель (поколение) «${generation.name || genLabel}»?`)) deleteGeneration.mutate(generation.id)
                      }}
                      className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                      title="Удалить модель (поколение)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4 bg-gray-50/30">
                  {genVersions.length === 0 && (
                    <p className="text-sm text-gray-500">
                      В модели ещё нет версий. Каждая версия — это новая спецификация и собственный набор экземпляров.
                    </p>
                  )}
                  {genVersions.map((m) => {
                    const mst = statusOf(MODEL_STATUSES, m.status)
                    const modelOpen = expandedModels[m.id]
                    const instancesOpen = !!expandedInstances[m.id]
                    const totalItems = countModelItems(m)
                    const nodeCount = (m.nodes || []).length
                    const instances = m.instances || []
                    const versionLabel = modelCode(m, project.code)
                    const autoSerialPlaceholder = defaultSerial(project.code, generation.code, m.code, instanceForm.code || '001')
                    return (
                      <div key={m.id} className="bg-white rounded-lg border border-gray-200">
                        <div className="p-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <button
                              type="button"
                              onClick={() => setExpandedModels((s) => ({ ...s, [m.id]: !s[m.id] }))}
                              className="mt-0.5 p-1 rounded hover:bg-gray-100 text-gray-500"
                              title="Спецификация версии"
                            >
                              {modelOpen ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                            </button>
                            <div className="min-w-0">
                              <p className="text-[11px] uppercase text-gray-400 mb-0.5">Версия</p>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs bg-indigo-50 text-indigo-800 px-2 py-0.5 rounded">{versionLabel}</span>
                                <h4 className="font-semibold text-gray-900">{m.name}</h4>
                                <StatusBadge label={mst.label} className={mst.className} />
                              </div>
                              <p className="text-xs text-gray-500 mt-1 flex flex-wrap gap-3">
                                <span className="inline-flex items-center gap-1"><Layers className="w-3.5 h-3.5" /> Узлов: {nodeCount}</span>
                                <span className="inline-flex items-center gap-1"><Boxes className="w-3.5 h-3.5" /> Позиций: {totalItems}</span>
                                <span>Экземпляров: {instances.length}</span>
                                <span>Срок жизни проекта: {formatLifespan(project.startDate, project.deadlineDate)}</span>
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setExpandedInstances((s) => ({ ...s, [m.id]: !s[m.id] }))}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 rounded-lg border border-slate-200"
                            >
                              {instancesOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                              Экземпляры: {instances.length}
                            </button>
                            <Link
                              to={`/coverage/${m.id}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-sm text-emerald-700 hover:bg-emerald-50 rounded-lg border border-emerald-200"
                              title="Покрытие спецификации версии закупками"
                            >
                              <ClipboardList className="w-4 h-4" /> Покрытие
                            </Link>
                            <button onClick={() => openCreateNode(m.id)} className="inline-flex items-center gap-1 px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-50 rounded-lg border border-blue-200">
                              <Plus className="w-4 h-4" /> Узел
                            </button>
                            <button onClick={() => openModelEdit(m)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Редактировать версию"><Pencil className="w-4 h-4" /></button>
                            <button
                              onClick={() => {
                                if (window.confirm(`Удалить версию «${versionLabel} ${m.name}» со спецификацией, волнами и экземплярами?`)) deleteModel.mutate(m.id)
                              }}
                              className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                              title="Удалить версию"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {instancesOpen && (
                          <div className="border-t border-gray-100 p-4 bg-white space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-gray-900">Экземпляры версии {versionLabel}</p>
                                <p className="text-xs text-gray-500">Серийный номер: {project.code}{generation.code}.{m.code}-[номер], например {project.code}{generation.code}.{m.code}-001</p>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => { setBulkModal({ version: m, count: 1 }); setError(null) }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded border border-slate-200"
                                >
                                  <Plus className="w-3.5 h-3.5" /> Несколько
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openInstanceCreate(m)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-blue-700 hover:bg-blue-50 rounded border border-blue-200"
                                >
                                  <Plus className="w-3.5 h-3.5" /> Экземпляр
                                </button>
                              </div>
                            </div>
                            {instances.length === 0 ? (
                              <p className="text-sm text-gray-500">Экземпляры ещё не заведены. При создании волны экземпляры создаются автоматически.</p>
                            ) : (
                              <div className="overflow-x-auto border border-gray-200 rounded-lg">
                                <table className="w-full text-sm min-w-[620px]">
                                  <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                                    <tr>
                                      <th className="px-3 py-2 text-left">№</th>
                                      <th className="px-3 py-2 text-left">Название</th>
                                      <th className="px-3 py-2 text-left">Серийный номер</th>
                                      <th className="px-3 py-2 text-left">Статус</th>
                                      <th className="px-3 py-2 text-left">Волна</th>
                                      <th className="px-3 py-2 text-left">Примечание</th>
                                      <th className="px-3 py-2 text-right">Действия</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100">
                                    {instances.map((inst) => {
                                      const ist = statusOf(INSTANCE_STATUSES, inst.status)
                                      return (
                                        <tr key={inst.id} className="hover:bg-gray-50">
                                          <td className="px-3 py-2 font-mono text-xs text-gray-700">{inst.code}</td>
                                          <td className="px-3 py-2 text-xs text-gray-800 max-w-[220px] truncate" title={inst.name || ''}>{inst.name || '—'}</td>
                                          <td className="px-3 py-2 font-mono text-xs text-gray-900">
                                            {inst.serial}
                                            {inst.serialIsManual && <span className="ml-1.5 font-sans text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">вручную</span>}
                                          </td>
                                          <td className="px-3 py-2"><StatusBadge label={ist.label} className={ist.className} /></td>
                                          <td className="px-3 py-2 text-xs text-gray-600">{inst.wave ? `Волна №${inst.wave.waveNumber}` : '—'}</td>
                                          <td className="px-3 py-2 text-xs text-gray-600 max-w-[220px] truncate" title={inst.notes || ''}>{inst.notes || '—'}</td>
                                          <td className="px-3 py-2">
                                            <div className="flex items-center justify-end gap-1">
                                              <button type="button" onClick={() => openInstanceEdit(m, inst)} className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded" title="Редактировать экземпляр">
                                                <Pencil className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => { if (window.confirm(`Удалить экземпляр «${inst.serial}»?`)) deleteInstance.mutate(inst.id) }}
                                                className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                                                title="Удалить экземпляр"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      )
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}

                        {modelOpen && (
                          <div className="border-t border-gray-100 p-4 space-y-3 bg-gray-50/50">
                            {nodeCount === 0 && (
                              <p className="text-sm text-gray-500">В версии ещё нет узлов.</p>
                            )}
                            {(m.nodes || []).map((n) => {
                              const nodeOpen = !!expandedNodes[n.id]
                              const nodeType = n.itemType ? statusOf(ITEM_TYPES, n.itemType) : null
                              const nodeStatus = n.revisionStatus ? statusOf(ITEM_STATUSES, n.revisionStatus) : null
                              return (
                                <div key={n.id} className="bg-white border border-gray-200 rounded-lg">
                                  <div className="px-4 py-3 flex items-center justify-between gap-2 flex-wrap">
                                    <button type="button" className="flex items-center gap-2 text-left min-w-0 flex-wrap" onClick={() => setExpandedNodes((s) => ({ ...s, [n.id]: !s[n.id] }))}>
                                      {nodeOpen ? <ChevronDown className="w-4 h-4 text-gray-500" /> : <ChevronRight className="w-4 h-4 text-gray-500" />}
                                      {n.code && <span className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">{n.code}</span>}
                                      <span className="font-medium text-gray-900">{n.name}</span>
                                      {n.revision && <span className="text-xs text-gray-400">рев. {n.revision}</span>}
                                      {nodeType && <StatusBadge label={nodeType.label} className={nodeType.className} />}
                                      {nodeStatus && <StatusBadge label={nodeStatus.label} className={nodeStatus.className} />}
                                      <span className="text-xs text-gray-400">ур. {n.level ?? 0}</span>
                                    </button>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => openCreateSubnode(n.id, null, n.level ?? 0)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-xs text-blue-700 hover:bg-blue-50 rounded border border-blue-200"
                                      >
                                        <Plus className="w-3.5 h-3.5" /> Подсборка
                                      </button>
                                      <button type="button" onClick={() => openEditNode(n)} className="p-1.5 text-gray-500 hover:text-blue-600 rounded" title="Редактировать узел"><Pencil className="w-3.5 h-3.5" /></button>
                                      <button
                                        type="button"
                                        onClick={() => confirmDelete('node', n.id, `Удалить узел «${n.name}» со всеми подсборками и элементами?`)}
                                        className="p-1.5 text-gray-500 hover:text-red-600 rounded"
                                        title="Удалить узел"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  {nodeOpen && (
                                    <div className="border-t border-gray-100 p-4 space-y-3">
                                      {(n.subnodes || []).length === 0 && <p className="text-sm text-gray-500">Подсборок нет.</p>}
                                      {(n.subnodes || []).map((sn) => renderSubnode(sn, 0))}
                                    </div>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Modal open={generationModal} title={editingGeneration ? 'Редактировать модель (поколение)' : 'Новая модель (поколение)'} onClose={() => setGenerationModal(false)}>
        <form onSubmit={submitGeneration} className="space-y-4">
          <ErrorBox message={error} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Код модели" required>
              <input
                className={inputCls}
                value={generationForm.code}
                onChange={(e) => setGenerationForm({ ...generationForm, code: e.target.value.replace(/\D/g, '') })}
                placeholder="4"
              />
            </FormField>
            <FormField label="Полное обозначение">
              <div className="h-[38px] flex items-center px-3 rounded-lg border border-gray-200 bg-gray-50 font-mono text-sm text-gray-700">
                {project.code}{generationForm.code || '…'}
              </div>
            </FormField>
          </div>
          <FormField label="Название">
            <input
              className={inputCls}
              value={generationForm.name}
              onChange={(e) => setGenerationForm({ ...generationForm, name: e.target.value })}
              placeholder={`Модель ${project.code}${generationForm.code || ''}`}
            />
          </FormField>
          <FormField label="Описание">
            <textarea className={inputCls} rows={2} value={generationForm.description} onChange={(e) => setGenerationForm({ ...generationForm, description: e.target.value })} />
          </FormField>
          <p className="text-xs text-gray-500">Код проекта буквенный ({project.code}), код модели — цифрами. Внутри модели создаются версии (1, 2, …) со своими спецификациями.</p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setGenerationModal(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveGeneration.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>

      <Modal open={modelModal} title={editingModel ? 'Редактировать версию' : 'Новая версия'} onClose={() => setModelModal(false)}>
        <form onSubmit={submitModel} className="space-y-4">
          <ErrorBox message={error} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Модель (поколение)" required>
              <select className={inputCls} value={modelForm.generationId} onChange={(e) => setModelForm({ ...modelForm, generationId: e.target.value })}>
                <option value="">— выберите модель —</option>
                {(project.modelGenerations || []).map((generation) => (
                  <option key={generation.id} value={generation.id}>
                    {project.code}{generation.code} — {generation.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Код версии" required>
              <input
                className={inputCls}
                value={modelForm.code}
                onChange={(e) => setModelForm({ ...modelForm, code: e.target.value.replace(/\D/g, '') })}
                placeholder="1"
              />
            </FormField>
          </div>
          {(() => {
            const generation = (project.modelGenerations || []).find((g) => g.id === modelForm.generationId)
            return (
              <div className="text-xs text-gray-500">
                Обозначение версии: <span className="font-mono text-gray-800">{project.code}{generation?.code || '…'}.{modelForm.code || '…'}</span>
                {' · '}серийные номера экземпляров: <span className="font-mono text-gray-800">{project.code}{generation?.code || '…'}.{modelForm.code || '…'}-001</span>
              </div>
            )
          })()}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Название" required>
              <input className={inputCls} value={modelForm.name} onChange={(e) => setModelForm({ ...modelForm, name: e.target.value })} />
            </FormField>
            <FormField label="Статус">
              <select className={inputCls} value={modelForm.status} onChange={(e) => setModelForm({ ...modelForm, status: e.target.value })}>
                {toOptions(MODEL_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </FormField>
          </div>
          <FormField label="Описание">
            <textarea className={inputCls} rows={2} value={modelForm.description} onChange={(e) => setModelForm({ ...modelForm, description: e.target.value })} />
          </FormField>
          <p className="text-xs text-gray-500">Каждая версия — это новая спецификация и собственный набор экземпляров.</p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setModelModal(false)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveModel.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!instanceModal}
        title={instanceModal?.instance ? 'Редактировать экземпляр' : 'Новый экземпляр'}
        onClose={() => setInstanceModal(null)}
      >
        <form onSubmit={submitInstance} className="space-y-4">
          <ErrorBox message={error} />
          {instanceModal && (() => {
            const version = instanceModal.version
            const generation = version.generation || (project.modelGenerations || []).find((g) => g.id === version.generationId)
            const sample = defaultSerial(project.code, generation?.code, version.code, instanceForm.code || '001')
            return (
              <>
                <p className="text-sm text-gray-500">
                  Версия: <span className="font-medium text-gray-800">{modelCode(version, project.code)} — {version.name}</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField label="Порядковый номер" required>
                    <input
                      className={`${inputCls} font-mono`}
                      value={instanceForm.code}
                      onChange={(e) => setInstanceForm({ ...instanceForm, code: e.target.value.replace(/\D/g, '') })}
                      placeholder="001"
                    />
                  </FormField>
                  <FormField label="Статус">
                    <select className={inputCls} value={instanceForm.status} onChange={(e) => setInstanceForm({ ...instanceForm, status: e.target.value })}>
                      {toOptions(INSTANCE_STATUSES).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </FormField>
                </div>
                <FormField label="Серийный номер">
                  <input
                    className={`${inputCls} font-mono`}
                    value={instanceForm.serial}
                    onChange={(e) => setInstanceForm({ ...instanceForm, serial: e.target.value })}
                    placeholder={`Авто: ${instanceModal.instance && !instanceModal.instance.serialIsManual ? instanceModal.instance.serial : sample}`}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Оставьте поле пустым — номер сформируется автоматически по формуле «код проекта + код модели + "." + код версии + "-" + номер экземпляра». При ручном вводе номер сохраняется без изменений.
                  </p>
                </FormField>
                <FormField label="Название">
                  <input
                    className={inputCls}
                    value={instanceForm.name}
                    onChange={(e) => setInstanceForm({ ...instanceForm, name: e.target.value })}
                    placeholder="Необязательно, например «Альфа-образец»"
                    maxLength={200}
                  />
                </FormField>
                <FormField label="Примечание">
                  <textarea className={inputCls} rows={2} value={instanceForm.notes} onChange={(e) => setInstanceForm({ ...instanceForm, notes: e.target.value })} />
                </FormField>
              </>
            )
          })()}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setInstanceModal(null)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveInstance.isPending}>Сохранить</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!bulkModal}
        title="Создать несколько экземпляров"
        onClose={() => setBulkModal(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!bulkModal || bulkModal.count < 1 || bulkModal.count > 1000) {
              setError('Укажите количество от 1 до 1000')
              return
            }
            createBulkInstances.mutate()
          }}
          className="space-y-4"
        >
          <ErrorBox message={error} />
          {bulkModal && (
            <>
              <p className="text-sm text-gray-500">
                Версия: <span className="font-medium text-gray-800">{modelCode(bulkModal.version, project.code)} — {bulkModal.version.name}</span>
              </p>
              <FormField label="Количество экземпляров" required>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  className={inputCls}
                  value={bulkModal.count}
                  onChange={(e) => setBulkModal({ ...bulkModal, count: Math.max(1, Number(e.target.value) || 1) })}
                />
              </FormField>
              <p className="text-xs text-gray-500">Порядковые номера и серийные номера будут сформированы автоматически и продолжат нумерацию версии (после 999 — четырёхзначные номера).</p>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => setBulkModal(null)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={createBulkInstances.isPending}>
              {createBulkInstances.isPending ? 'Создание...' : 'Создать'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!specModal} title={modalTitle()} onClose={() => setSpecModal(null)} wide>
        <form onSubmit={submitSpec} className="space-y-4">
          <ErrorBox message={error} />
          <SpecFields
            form={specForm}
            onChange={setSpecForm}
            showDescription={specModal?.kind === 'node'}
            showItemFields={specModal?.kind === 'item'}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button type="button" className={btnSecondary} onClick={() => setSpecModal(null)}>Отмена</button>
            <button type="submit" className={btnPrimary} disabled={saveSpec.isPending}>
              {saveSpec.isPending ? 'Сохранение...' : 'Сохранить'}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  )
}
