import { api } from './api'
import type { ProcurementFile } from '../types'

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export async function downloadProcurementFile(file: ProcurementFile) {
  const res = await api.get(`/api/procurement/files/${file.id}/download`, { responseType: 'blob' })
  saveBlob(new Blob([res.data], { type: file.mimeType || 'application/octet-stream' }), file.originalName || file.fileName)
}

export async function downloadPartListExport(partListId: string, number: string) {
  const res = await api.get(`/api/part-lists/${partListId}/export`, { responseType: 'blob' })
  saveBlob(
    new Blob([res.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `part-list-${number || partListId}.xlsx`,
  )
}
