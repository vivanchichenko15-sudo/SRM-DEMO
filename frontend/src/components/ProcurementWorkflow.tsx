import type { ReactNode } from 'react'
import { ClipboardList, ListTree } from 'lucide-react'
import { Modal, btnPrimary, btnSecondary } from './ui'
import { PROCUREMENT_METHODS, formatMoney, statusOf } from '../services/labels'

export type WorkflowAction = {
  type: 'tab' | 'decision' | 'create_order'
  label: string
  tab?: 'lines' | 'rfq' | 'quotes' | 'orders' | 'contract'
}

export type WorkflowTone = 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'purple'

export type WorkflowTrack = {
  key: string
  title: string
  statusLabel: string
  statusTone: WorkflowTone
  completed: boolean
  summary?: string | null
}

export type WorkflowStage = {
  key: string
  number: number
  title: string
  description: string
  state: 'completed' | 'current' | 'future'
  statusLabel: string
  statusTone: WorkflowTone
  summary: string | null
  action: WorkflowAction | null
  tracks?: WorkflowTrack[]
}

export interface ProcurementWorkflowData {
  partListId: string
  number: string
  partListStatus: string
  cancelled: boolean
  project: { id: string; code: string; name: string }
  model: { id: string; code: string; name: string }
  modelLabel: string
  wave: { id: string; waveNumber: number; instancesCount: number; status: string } | null
  currentStageNumber: number
  totalStages: number
  currentStageKey: string
  currentStageTitle: string
  currentStage: WorkflowStage
  stages: WorkflowStage[]
  executionTracks?: WorkflowTrack[]
  action: WorkflowAction | null
  decision: {
    hasDecision: boolean
    decisionType: 'collegial' | 'personal' | null
    procurementMethod?: string | null
    requiredDecisionType: 'collegial' | 'personal' | null
    decisionBranch: 'collegial' | 'personal' | null
    collegialThresholdAmount: number
    protocolNumber: string | null
    protocolDate: string | null
    decisionDate: string | null
    approvedAmount: number | string | null
    selectedQuotationNumber: string | null
    selectedSupplierName: string | null
  }
  decisionLabel?: string | null
  contract?: {
    id: string
    number: string | null
    receivedAt: string | null
    status: string
    notes?: string | null
    filesCount: number
    files?: { id: string; fileName: string; originalName: string }[]
    supplierName?: string | null
    quotationNumber?: string | null
    ready: boolean
  } | null
  ordersCount: number
  overdueOrders: number
  summary: {
    linesCount: number
    rfqCount: number
    recipientsCount: number
    recipientsResponded: number
    quotesCount: number
    ordersCount: number
    closedOrders: number
    overdueOrders: number
  }
}

const TONE_CLASSES: Record<WorkflowStage['statusTone'], string> = {
  gray: 'bg-gray-100 text-gray-700',
  blue: 'bg-blue-100 text-blue-700',
  green: 'bg-green-100 text-green-700',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-700',
  purple: 'bg-purple-100 text-purple-700',
}

const CIRCLE_CLASSES: Record<WorkflowStage['state'], string> = {
  completed: 'bg-emerald-600 text-white border-emerald-600',
  current: 'bg-blue-600 text-white border-blue-600',
  future: 'bg-white text-gray-500 border-gray-300',
}

export function ProcurementWorkflowBar({
  data,
  onOpen,
  onAction,
  actionDisabled,
}: {
  data: ProcurementWorkflowData
  onOpen: () => void
  onAction: (action: WorkflowAction) => void
  actionDisabled?: boolean
}) {
  const stage = data.currentStage
  return (
    <div className="bg-white rounded-xl shadow-sm border border-blue-200 p-4 mb-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
          <ListTree className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap text-xs text-gray-500">
            <span className="font-semibold uppercase tracking-wide text-blue-700">Workflow закупки</span>
            <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 font-medium">
              Этап {data.currentStageNumber} из {data.totalStages}
            </span>
            {data.wave && <span>Волна №{data.wave.waveNumber}</span>}
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-1">
            <h3 className="text-base font-semibold text-gray-900">{data.currentStageTitle}</h3>
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${TONE_CLASSES[stage.statusTone]}`}>
              {stage.statusLabel}
            </span>
          </div>
          {stage.summary && <p className="text-xs text-gray-600 mt-1">{stage.summary}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        <button type="button" className={btnSecondary} onClick={onOpen}>
          <ClipboardList className="w-4 h-4" /> Workflow
        </button>
        {data.action && (
          <button type="button" className={btnPrimary} onClick={() => onAction(data.action!)} disabled={actionDisabled}>
            {data.action.label}
          </button>
        )}
      </div>
    </div>
  )
}

function DiagramArrow({ done }: { done?: boolean }) {
  return (
    <svg
      width="36"
      height="116"
      viewBox="0 0 36 116"
      className={`shrink-0 ${done ? 'text-emerald-400' : 'text-gray-400'}`}
      aria-hidden="true"
    >
      <line x1="0" y1="58" x2="26" y2="58" stroke="currentColor" strokeWidth="2" />
      <polygon points="36,58 26,52 26,64" fill="currentColor" />
    </svg>
  )
}

function DiagramForkIn({ done }: { done?: boolean }) {
  return (
    <svg
      width="42"
      height="116"
      viewBox="0 0 42 116"
      className={`shrink-0 ${done ? 'text-emerald-400' : 'text-gray-400'}`}
      aria-hidden="true"
    >
      <line x1="0" y1="58" x2="12" y2="58" stroke="currentColor" strokeWidth="2" />
      <path d="M12 25 V91" fill="none" stroke="currentColor" strokeWidth="2" />
      <line x1="12" y1="25" x2="32" y2="25" stroke="currentColor" strokeWidth="2" />
      <polygon points="42,25 32,19 32,31" fill="currentColor" />
      <line x1="12" y1="91" x2="32" y2="91" stroke="currentColor" strokeWidth="2" />
      <polygon points="42,91 32,85 32,97" fill="currentColor" />
    </svg>
  )
}

function DiagramForkOut({ done }: { done?: boolean }) {
  return (
    <svg
      width="42"
      height="116"
      viewBox="0 0 42 116"
      className={`shrink-0 ${done ? 'text-emerald-400' : 'text-gray-400'}`}
      aria-hidden="true"
    >
      <line x1="0" y1="25" x2="12" y2="25" stroke="currentColor" strokeWidth="2" />
      <line x1="0" y1="91" x2="12" y2="91" stroke="currentColor" strokeWidth="2" />
      <path d="M12 25 V91" fill="none" stroke="currentColor" strokeWidth="2" />
      <line x1="12" y1="58" x2="32" y2="58" stroke="currentColor" strokeWidth="2" />
      <polygon points="42,58 32,52 32,64" fill="currentColor" />
    </svg>
  )
}

function DiagramStageNode({ stage }: { stage: WorkflowStage }) {
  const isCurrent = stage.state === 'current'
  const isCompleted = stage.state === 'completed'
  const boxClasses = isCurrent
    ? 'border-blue-500 bg-blue-50 shadow-sm ring-2 ring-blue-100'
    : isCompleted
      ? 'border-emerald-300 bg-emerald-50/70'
      : 'border-gray-200 bg-white'
  const circleClasses = isCurrent
    ? 'bg-blue-600 text-white'
    : isCompleted
      ? 'bg-emerald-600 text-white'
      : 'bg-gray-100 text-gray-500'
  const titleClasses = isCurrent ? 'text-gray-900' : isCompleted ? 'text-gray-800' : 'text-gray-600'
  return (
    <div
      title={`${stage.title} — ${stage.statusLabel}${stage.summary ? `\n${stage.summary}` : ''}`}
      className={`w-[156px] h-[92px] rounded-xl border-2 p-2.5 flex flex-col justify-between shrink-0 ${boxClasses}`}
    >
      <div className="flex items-start gap-2 min-w-0">
        <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 ${circleClasses}`}>
          {isCompleted ? '✓' : stage.number}
        </span>
        <span className={`text-[11px] font-semibold leading-tight ${titleClasses}`}>{stage.title}</span>
      </div>
      <span
        className={`self-start max-w-full truncate inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${TONE_CLASSES[stage.statusTone]}`}
      >
        {stage.statusLabel}
      </span>
    </div>
  )
}

function DiagramExecutionNode({ stage }: { stage: WorkflowStage }) {
  const tracks = stage.tracks || []
  const allDone = tracks.length > 0 && tracks.every((track) => track.completed)
  const isGreen = allDone || stage.statusTone === 'green' || stage.state === 'completed'
  const isCurrent = stage.state === 'current' && !isGreen
  const boxClasses = isGreen
    ? 'border-emerald-300 bg-emerald-50/70'
    : isCurrent
      ? 'border-blue-500 bg-blue-50 shadow-sm ring-2 ring-blue-100'
      : 'border-gray-200 bg-white'
  const circleClasses = isGreen
    ? 'bg-emerald-600 text-white'
    : isCurrent
      ? 'bg-blue-600 text-white'
      : 'bg-gray-100 text-gray-500'
  return (
    <div
      title={`${stage.title} — ${stage.statusLabel}${stage.summary ? `\n${stage.summary}` : ''}`}
      className={`w-[620px] rounded-xl border-2 p-2.5 flex flex-col gap-2 shrink-0 ${boxClasses}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 ${circleClasses}`}>
          {isGreen ? '✓' : stage.number}
        </span>
        <span className={`text-[12px] font-semibold leading-tight flex-1 truncate ${isCurrent || isGreen ? 'text-gray-900' : 'text-gray-600'}`}>
          {stage.title}
        </span>
        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${TONE_CLASSES[stage.statusTone]}`}>
          {stage.statusLabel}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {tracks.map((track) => (
          <div
            key={track.key}
            title={`${track.title} — ${track.statusLabel}${track.summary ? `\n${track.summary}` : ''}`}
            className={`rounded-lg border-2 px-2 py-1.5 flex flex-col items-start gap-1 min-h-[58px] ${
              track.completed ? 'border-emerald-400 bg-emerald-100/70' : 'border-gray-200 bg-white'
            }`}
          >
            <span className={`text-[10px] font-semibold leading-tight ${track.completed ? 'text-emerald-900' : 'text-gray-700'}`}>
              {track.title}
            </span>
            <span
              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium leading-tight ${TONE_CLASSES[track.statusTone]}`}
            >
              {track.statusLabel}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function DiagramBranchNode({
  label,
  title,
  active,
  tone,
  note,
  hint,
}: {
  label: string
  title: string
  active: boolean
  tone: 'collegial' | 'personal'
  note: string
  hint: string
}) {
  const activeClasses = tone === 'collegial' ? 'border-purple-500 bg-purple-50' : 'border-blue-500 bg-blue-50'
  const badgeClasses = tone === 'collegial' ? 'bg-purple-600 text-white' : 'bg-blue-600 text-white'
  return (
    <div
      title={hint}
      className={`w-[156px] h-[50px] rounded-lg border-2 px-2.5 flex items-center gap-2 shrink-0 ${
        active ? activeClasses : 'border-gray-200 bg-gray-50'
      }`}
    >
      <span
        className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
          active ? badgeClasses : 'bg-gray-200 text-gray-500'
        }`}
      >
        {label}
      </span>
      <div className="min-w-0">
        <p className={`text-[11px] font-semibold leading-tight truncate ${active ? 'text-gray-900' : 'text-gray-500'}`}>
          {title}
        </p>
        {active && <p className="text-[9px] uppercase tracking-wide text-gray-500 leading-tight">{note}</p>}
      </div>
    </div>
  )
}

export function ProcurementWorkflowModal({
  open,
  data,
  onClose,
  onAction,
  actionDisabled,
}: {
  open: boolean
  data: ProcurementWorkflowData | null
  onClose: () => void
  onAction: (action: WorkflowAction) => void
  actionDisabled?: boolean
}) {
  if (!data) return null
  const threshold = formatMoney(data.decision.collegialThresholdAmount, 'RUB')
  const decisionLabel = data.decision.hasDecision
    ? data.decision.decisionType === 'collegial'
      ? 'Решение КК'
      : 'Решение УЛ'
    : null
  const decisionTone =
    data.decision.decisionType === 'collegial' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
  const decisionMethodLabel = data.decision.procurementMethod
    ? statusOf(PROCUREMENT_METHODS, data.decision.procurementMethod).label
    : ''

  const diagramItems: ReactNode[] = []
  data.stages.forEach((stage, index) => {
    if (index > 0) {
      diagramItems.push(<DiagramArrow key={`arrow-${stage.key}`} done={data.stages[index - 1].state === 'completed'} />)
    }
    diagramItems.push(
      stage.key === 'execution' ? (
        <DiagramExecutionNode key={`stage-${stage.key}`} stage={stage} />
      ) : (
        <DiagramStageNode key={`stage-${stage.key}`} stage={stage} />
      ),
    )
  })

  const stage = data.currentStage

  return (
    <Modal open={open} title={`Workflow закупки · ${data.number}`} onClose={onClose} xwide>
      <div className="space-y-4">
        <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Текущий этап: {data.currentStageNumber} из {data.totalStages}
              </p>
              <h4 className="text-lg font-semibold text-gray-900 mt-0.5">{data.currentStageTitle}</h4>
            </div>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${TONE_CLASSES[stage.statusTone]}`}>
              {stage.statusLabel}
            </span>
          </div>
          <p className="text-xs text-gray-600 mt-2">
            {data.project.code} — {data.project.name} · {data.modelLabel}
            {data.wave ? ` · Волна №${data.wave.waveNumber}` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
              Схема процесса · все этапы
            </p>
            <div className="flex items-center gap-3 text-[11px] text-gray-500 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm border-2 border-emerald-400 bg-emerald-50" /> Пройдено
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm border-2 border-blue-500 bg-blue-50" /> Текущий этап
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm border border-gray-300 bg-white" /> Ожидает
              </span>
            </div>
          </div>
          <div className="overflow-x-auto pb-1">
            <div className="flex items-center justify-center min-w-max px-1 py-1">{diagramItems}</div>
          </div>
        </div>

        <div className="rounded-xl border border-blue-300 bg-blue-50/40 p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div
              className={`w-8 h-8 rounded-full border flex items-center justify-center text-sm font-semibold shrink-0 ${CIRCLE_CLASSES[stage.state]}`}
            >
              {stage.number}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-semibold text-gray-900">{stage.title}</h4>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${TONE_CLASSES[stage.statusTone]}`}>
                  {stage.statusLabel}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                  Текущий этап
                </span>
              </div>
              <p className="text-sm mt-1 text-gray-600">{stage.description}</p>
              {stage.summary && (
                <div className="mt-2 text-sm text-gray-700 bg-white border border-blue-100 rounded-lg px-3 py-2">
                  {stage.summary}
                </div>
              )}
              {stage.tracks && stage.tracks.length > 0 && (
                <div className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-2">
                  {stage.tracks.map((track) => (
                    <div
                      key={track.key}
                      className={`rounded-lg border-2 p-2.5 ${
                        track.completed ? 'border-emerald-400 bg-emerald-50' : 'border-blue-100 bg-white'
                      }`}
                    >
                      <p className={`text-xs font-semibold ${track.completed ? 'text-emerald-900' : 'text-gray-800'}`}>
                        {track.title}
                      </p>
                      <span
                        className={`mt-1 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${TONE_CLASSES[track.statusTone]}`}
                      >
                        {track.statusLabel}
                      </span>
                      {track.summary && <p className="text-[11px] text-gray-500 mt-1">{track.summary}</p>}
                    </div>
                  ))}
                </div>
              )}
              {stage.key === 'decision' && (
                <p className="text-xs text-gray-500 mt-2">
                  {decisionLabel && (
                    <>
                      Принятое решение:{' '}
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${decisionTone}`}>
                        {decisionLabel}
                        {decisionMethodLabel ? ` · ${decisionMethodLabel}` : ''}
                      </span>
                      {' · '}
                    </>
                  )}
                  Лимит персонального решения: {threshold}
                </p>
              )}
              {stage.key === 'decision' && data.decision.hasDecision && data.decision.selectedSupplierName && (
                <p className="text-xs text-gray-600 mt-1">
                  Выбрано КП: {data.decision.selectedSupplierName}
                  {data.decision.selectedQuotationNumber ? ` · ${data.decision.selectedQuotationNumber}` : ''}
                  {data.decision.protocolNumber ? ` · протокол ${data.decision.protocolNumber}` : ''}
                </p>
              )}
              {stage.action && (
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    className={btnPrimary}
                    onClick={() => onAction(stage.action!)}
                    disabled={actionDisabled}
                  >
                    {stage.action.label}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </Modal>
  )
}
