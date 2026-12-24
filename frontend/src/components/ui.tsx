import { ReactNode } from 'react'
import { X, Loader2 } from 'lucide-react'

export const inputCls =
  'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white'

export const btnPrimary =
  'inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed'

export const btnSecondary =
  'inline-flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm font-medium text-gray-700 disabled:opacity-50'

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">{title}</h2>
        {subtitle && <p className="text-gray-500 text-sm mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export function StatusBadge({ label, className }: { label: string; className: string }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${className}`}>
      {label}
    </span>
  )
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
  xwide,
  fullscreen,
  headerActions,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  xwide?: boolean
  fullscreen?: boolean
  headerActions?: ReactNode
}) {
  if (!open) return null
  return (
    <div
      className={`fixed inset-0 z-50 flex bg-black/40 ${
        fullscreen ? 'items-stretch p-2 sm:p-4' : 'items-start justify-center p-4 overflow-y-auto'
      }`}
      onClick={onClose}
    >
      <div
        className={`bg-white rounded-xl shadow-xl w-full ${
          fullscreen
            ? 'max-w-none h-full flex flex-col'
            : `${xwide ? 'max-w-6xl' : wide ? 'max-w-3xl' : 'max-w-lg'} my-8`
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-6 py-4 border-b border-gray-200 shrink-0">
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          <div className="flex items-center gap-1">
            {headerActions}
            <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600 rounded" type="button">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className={fullscreen ? 'p-4 sm:p-6 flex-1 min-h-0 flex flex-col overflow-hidden' : 'p-6'}>{children}</div>
      </div>
    </div>
  )
}

export function FormField({
  label,
  children,
  required,
}: {
  label: string
  children: ReactNode
  required?: boolean
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-gray-700 mb-1">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </span>
      {children}
    </label>
  )
}

export function ErrorBox({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
      {message}
    </div>
  )
}

export function LoadingBlock({ text = 'Загрузка...' }: { text?: string }) {
  return (
    <div className="flex items-center justify-center py-12 text-gray-500 gap-2">
      <Loader2 className="w-5 h-5 animate-spin" />
      <span>{text}</span>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="text-center py-12 px-4">
      <p className="text-lg font-medium text-gray-700 mb-1">{title}</p>
      {description && <p className="text-sm text-gray-500 mb-4">{description}</p>}
      {action}
    </div>
  )
}