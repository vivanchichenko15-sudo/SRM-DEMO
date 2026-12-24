export interface UserRef {
  id: string
  firstName?: string | null
  lastName?: string | null
  email?: string
}

export interface SpecMetadata {
  revision?: string | null
  itemType?: string | null
  material?: string | null
  finish?: string | null
  revisionStatus?: string | null
  revisionApplicability?: string | null
  quantity?: number | null
  unitMass?: string | number | null
  assemblyMass?: string | number | null
  isComposite?: boolean | null
  overallLength?: string | number | null
  overallWidth?: string | number | null
  overallHeight?: string | number | null
  lastModifiedAt?: string | null
  level?: number | null
  sortOrder?: number | null
}

export interface Item extends SpecMetadata {
  id: string
  subnodeId: string
  decimalNumber: string
  name: string
  revision: string
  material?: string | null
  finish?: string | null
  quantityPerInstance: number
  quantityPerNode?: number | null
  itemType: string
  status: string
  link?: string | null
  comment?: string | null
  uploadedAt?: string
  changeType?: string | null
  previousRevision?: string | null
  changeReason?: string | null
  changeDetails?: {
    fields?: string[]
    fieldLabels?: string[]
    fileName?: string | null
    fieldChanges?: Record<string, { label?: string; oldValue?: string | number | boolean | null; newValue?: string | number | boolean | null }>
  } | null
  changedAt?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface Subnode extends SpecMetadata {
  id: string
  nodeId: string
  parentId?: string | null
  plmCode: string
  plmName: string
  items: Item[]
  children?: Subnode[]
}

export interface Node extends SpecMetadata {
  id: string
  modelId: string
  name: string
  description?: string | null
  code?: string | null
  subnodes: Subnode[]
}

export interface ModelGenerationRef {
  id?: string
  code: string
  name?: string
}

export interface ModelInstance {
  id: string
  versionId: string
  waveId?: string | null
  code: string
  name?: string | null
  serial: string
  serialIsManual: boolean
  status: string
  notes?: string | null
  wave?: { id: string; waveNumber: number; status?: string } | null
  createdAt?: string
  updatedAt?: string
}

export interface ModelGeneration {
  id: string
  projectId: string
  code: string
  name: string
  description?: string | null
  project?: { id: string; name: string; code: string }
  versions?: Model[]
  _count?: { versions?: number }
}

export interface Model {
  id: string
  projectId: string
  generationId?: string
  name: string
  code: string
  fullCode?: string
  description?: string | null
  status: string
  deadlineDate?: string | null
  nodes?: Node[]
  waves?: Wave[]
  instances?: ModelInstance[]
  generation?: ModelGenerationRef | null
  project?: { id: string; name: string; code: string }
  _count?: { nodes?: number; waves?: number; instances?: number }
}

export interface Project {
  id: string
  name: string
  code: string
  description?: string | null
  customer?: string | null
  team?: string | null
  status: string
  startDate?: string | null
  deadlineDate?: string | null
  responsibleUser?: UserRef | null
  models: { id: string; name: string; code: string; status: string; generation?: ModelGenerationRef | null }[]
  modelGenerations?: ModelGeneration[]
  createdAt: string
}

export interface ProjectDetail extends Omit<Project, 'models'> {
  models: Model[]
  modelGenerations: ModelGeneration[]
}

export interface Supplier {
  id: string
  name: string
  contactPerson?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  rating?: number | string | null
  notes?: string | null
}

export interface Agent {
  id: string
  name: string
  contactPerson?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  rating?: number | string | null
  notes?: string | null
}

export interface Wave {
  id: string
  modelId: string
  waveNumber: number
  instancesCount: number
  status: string
  isSupplementary?: boolean
  instances?: ModelInstance[]
  model?: {
    id: string
    name: string
    code: string
    fullCode?: string
    generation?: ModelGenerationRef | null
    project?: { id: string; name: string; code: string }
  }
  quotations?: {
    id: string
    quotationNumber: string
    status: string
    quotationDate?: string
    totalAmount?: number | string | null
    currency?: string
    currencyRate?: number | string | null
    supplier?: { id: string; name: string } | null
  }[]
  purchaseOrders?: {
    id: string
    orderNumber: string
    procurementStatus: string
    orderDate?: string
    totalAmount?: number | string | null
    currency?: string
    supplier?: { id: string; name: string } | null
    quotation?: { currencyRate?: number | string | null } | null
    batches?: {
      id: string
      batchNumber: number
      batchDate?: string | null
      status: string
      trackingNumber?: string | null
      totalItems?: number
      receivedItems?: number
      agent?: { id: string; name: string } | null
      items?: {
        id: string
        decimalNumber?: string | null
        name?: string | null
        quantityExpected: number
        quantityReceived: number
        status: string
      }[]
    }[]
  }[]
  createdAt?: string
}

export interface ProcurementFile {
  id: string
  partListId?: string | null
  quoteRequestId?: string | null
  quotationId?: string | null
  purchaseOrderId?: string | null
  kind: string
  isActive?: boolean
  version?: number
  fileName: string
  originalName: string
  mimeType: string
  size: number
  createdAt: string
}

export interface CurrencyRates {
  base: string
  rates: Record<string, number>
  updatedAt?: string | null
  source?: 'cbr' | 'mixed' | 'manual' | 'default' | string
  cbrDate?: string | null
  fetchedAt?: string | null
  manualOverrides?: string[]
  cbrRates?: Record<string, number> | null
  cbrError?: string | null
}

export interface QuotationItem {
  id: string
  quotationId?: string
  itemId?: string | null
  partListLineId?: string | null
  decimalNumber?: string | null
  revision?: string | null
  name: string
  process?: string | null
  material?: string | null
  finish?: string | null
  unitCost?: number | string | null
  quantity?: number | null
  extendedTotal?: number | string | null
  remarks?: string | null
  partListLine?: { id: string; decimalNumber: string; name: string } | null
}

export interface Quotation {
  id: string
  supplierId: string
  waveId?: string | null
  partListId?: string | null
  quoteRequestId?: string | null
  quotationNumber: string
  quotationDate: string
  validUntil?: string | null
  totalAmount?: number | string | null
  currency: string
  currencyRate?: number | string | null
  deliveryDays?: number | null
  status: string
  decisionType?: string | null
  procurementMethod?: string | null
  filePath?: string | null
  notes?: string | null
  supplier?: Supplier
  wave?: {
    id: string
    waveNumber: number
    model?: {
      id: string
      name: string
      code: string
      fullCode?: string
      generation?: ModelGenerationRef | null
      project?: { id: string; name: string; code: string }
    }
  } | null
  partList?: {
    id: string
    number: string
    status?: string
    project?: { id: string; name: string; code: string }
    model?: { id: string; name: string; code: string; fullCode?: string; generation?: ModelGenerationRef | null }
    decision?: {
      decisionType?: string | null
      procurementMethod?: string | null
      selectedQuotationId?: string | null
    } | null
  } | null
  quoteRequest?: { id: string; number: string } | null
  purchaseOrders?: { id: string; orderNumber: string; procurementStatus: string }[]
  files?: ProcurementFile[]
  items?: QuotationItem[]
}

export interface OrderStatusHistory {
  id: string
  purchaseOrderId: string
  track?: string | null
  stageCode?: string | null
  status: string
  eventDate?: string | null
  plannedDate?: string | null
  source?: string | null
  documentId?: string | null
  comment?: string | null
  changedById?: string | null
  createdAt: string
}

export interface OrderSlaRow {
  code: string
  label: string
  plannedDate?: string | null
  actualDate?: string | null
  status: 'ok' | 'approaching' | 'overdue' | 'pending' | 'not_applicable'
  deviationDays?: number | null
  note?: string
}

export interface PurchaseOrderItem {
  id: string
  purchaseOrderId?: string
  itemId?: string | null
  partListLineId?: string | null
  decimalNumber?: string | null
  name?: string | null
  revision?: string | null
  unitPrice?: number | string | null
  quantityOrdered: number
  quantityReceived: number
  status: string
  item?: { id: string; decimalNumber: string; name: string } | null
  partListLine?: { id: string; decimalNumber: string; name: string; quantity?: number } | null
  batchItems?: { id: string; batchId: string; quantityExpected: number }[]
}

export interface PurchaseOrder {
  id: string
  waveId?: string | null
  quotationId?: string | null
  supplierId?: string | null
  partListId?: string | null
  orderNumber: string
  orderDate: string
  totalAmount?: number | string | null
  currency?: string
  currencyRate?: number | string | null
  totalItems: number
  receivedItems: number
  procurementStatus: string
  paymentStatus: string
  planDeliveryDate?: string | null
  factDeliveryDate?: string | null
  trackingNumber?: string | null
  procurementId?: string | null
  procedureNumber?: string | null
  agentId?: string | null
  decisionId?: string | null
  deliveryTerm?: string | null
  customer?: string | null
  team?: string | null
  notes?: string | null
  externalCsStatus?: string | null
  contractStatus?: string | null
  contract?: { id: string; number?: string | null; receivedAt?: string | null; status: string } | null
  productionStatus?: string | null
  logisticsStatus?: string | null
  acceptanceStatus?: string | null
  isClosed?: boolean | null
  quotationTotalDismissed?: boolean
  closedAt?: string | null
  pauseReason?: string | null
  initiationDate?: string | null
  plannedContractDate?: string | null
  resultsDate?: string | null
  protocolDate?: string | null
  eisProtocolDate?: string | null
  eisContractDate?: string | null
  contractDate?: string | null
  productionStartDate?: string | null
  productionEndDate?: string | null
  paymentDueDate?: string | null
  paymentDate?: string | null
  acceptanceDate?: string | null
  expectedDeliveryDate?: string | null
  isOverdue?: boolean
  locked?: boolean
  hasOverdueSla?: boolean
  sla?: OrderSlaRow[]
  decision?: any
  agentBatchOrders?: { agentBatch?: { id: string; number: string; status: string; trackingNumber?: string | null; arrivalDate?: string | null; agent?: { id: string; name: string } | null } | null }[]
  agent?: { id: string; name: string; contactPerson?: string | null; email?: string | null; phone?: string | null } | null
  wave?: {
    id: string
    waveNumber: number
    model?: {
      id: string
      name: string
      code: string
      fullCode?: string
      generation?: ModelGenerationRef | null
      project?: { id: string; name: string; code: string; customer?: string | null; team?: string | null }
    }
  } | null
  quotation?: {
    id: string
    quotationNumber: string
    totalAmount?: number | string | null
    currency?: string | null
    currencyRate?: number | string | null
    supplier?: { id: string; name: string }
  } | null
  supplier?: { id: string; name: string } | null
  partList?: {
    id: string
    number: string
    status?: string
    project?: { id: string; name: string; code: string; customer?: string | null; team?: string | null }
    model?: {
      id: string
      name: string
      code: string
      fullCode?: string
      generation?: ModelGenerationRef | null
      project?: { id: string; name: string; code: string; customer?: string | null; team?: string | null }
    } | null
  } | null
  items?: PurchaseOrderItem[]
  batches?: DeliveryBatch[]
  statusHistory?: OrderStatusHistory[]
}

export interface BatchItem {
  id: string
  batchId: string
  itemId?: string | null
  purchaseOrderItemId?: string | null
  decimalNumber?: string | null
  name?: string | null
  quantityExpected: number
  quantityReceived: number
  status: string
  receivedDate?: string | null
  notes?: string | null
  item?: { id: string; decimalNumber: string; name: string } | null
  purchaseOrderItem?: { id: string; decimalNumber?: string | null; name?: string | null; quantityOrdered?: number } | null
}

export interface Delivery {
  id: string
  purchaseOrderId: string
  deliveryNumber: number
  agentId?: string | null
  agent?: { id: string; name: string } | null
  notes?: string | null
  createdAt?: string
  updatedAt?: string
  purchaseOrder?: PurchaseOrder
  batches?: DeliveryBatch[]
}

export interface DeliveryBatch {
  id: string
  purchaseOrderId: string
  deliveryId?: string | null
  delivery?: { id: string; deliveryNumber: number; agent?: { id: string; name: string } | null } | null
  agentBatchId?: string | null
  agentBatch?: { id: string; number: string; status: string } | null
  agentId?: string | null
  agent?: { id: string; name: string } | null
  batchNumber: number
  batchDate?: string | null
  status: string
  trackingNumber?: string | null
  totalItems: number
  receivedItems: number
  manualWeight?: number | string | null
  calculatedWeight?: number | string | null
  weight?: number | string | null
  weightOverridden?: boolean
  weightComplete?: boolean
  itemsWithoutWeight?: number
  notes?: string | null
  purchaseOrder?: {
    id: string
    orderNumber: string
    supplier?: { id: string; name: string } | null
    partList?: { id: string; number: string; project?: { id: string; name: string; code: string } } | null
  wave?: {
    id: string
    waveNumber: number
    model?: {
      id: string
      name: string
      code: string
      fullCode?: string
      generation?: ModelGenerationRef | null
      project?: { id: string; name: string; code: string }
    }
  } | null
      items?: PurchaseOrderItem[]
  }
  items?: BatchItem[]
}

export interface QuoteRequestRecipient {
  id: string
  requestId: string
  supplierId: string
  quotationId?: string | null
  status: string
  sentAt?: string | null
  respondedAt?: string | null
  comment?: string | null
  supplier?: Supplier
  quotation?: {
    id: string
    quotationNumber: string
    status: string
    totalAmount?: number | string | null
    currency?: string
    _count?: { files?: number }
  } | null
}

export interface QuoteRequest {
  id: string
  partListId: string
  number: string
  deadline?: string | null
  status: string
  notes?: string | null
  sentAt?: string | null
  createdAt: string
  recipients?: QuoteRequestRecipient[]
  files?: ProcurementFile[]
}

export interface PartListLine {
  id: string
  partListId: string
  sourceType: string
  sourceId?: string | null
  sourcePath?: string | null
  decimalNumber: string
  name: string
  revision?: string | null
  itemType?: string | null
  material?: string | null
  finish?: string | null
  quantity: number
  safetyFactor?: number | string | null
  totalQuantity?: number | null
  unitMass?: number | string | null
  weight?: number | string | null
  comment?: string | null
  sortOrder?: number | null
  selectedQuotationId?: string | null
  selectedQuotation?: {
    id: string
    quotationNumber: string
    status: string
    supplier?: { id: string; name: string } | null
  } | null
}

export interface PartListSummary {
  id: string
  projectId: string
  modelId: string
  waveId?: string | null
  number: string
  batchSize: number
  status: string
  totalWeight?: number | string | null
  weightComplete?: boolean
  linesWithoutWeight?: number
  typeHint?: string | null
  typeLabel?: string | null
  selectedQuotationId?: string | null
  selectedQuotation?: any
  approvedAt?: string | null
  approvalComment?: string | null
  decision?: any
  locked?: boolean
  deadline?: string | null
  notes?: string | null
  createdAt: string
  project?: { id: string; name: string; code: string }
  model?: { id: string; name: string; code: string; fullCode?: string; generation?: ModelGenerationRef | null }
  wave?: { id: string; waveNumber: number; instancesCount: number; status: string } | null
  createdBy?: UserRef | null
  _count?: { lines: number }
  quoteRequests?: QuoteRequest[]
  quotations?: Quotation[]
  purchaseOrders?: {
    id: string
    orderNumber: string
    procurementStatus: string
    supplier?: { id: string; name: string } | null
    _count?: { batches: number; items: number }
  }[]
}

export interface Contract {
  id: string
  partListId?: string | null
  quotationId?: string | null
  supplierId?: string | null
  number?: string | null
  receivedAt?: string | null
  status: string
  notes?: string | null
  files?: ProcurementFile[]
  partList?: {
    id: string
    number: string
    project?: { id: string; name: string; code: string } | null
    model?: {
      id: string
      name: string
      code: string
      generation?: ModelGenerationRef | null
    } | null
  } | null
  quotation?: {
    id: string
    quotationNumber: string
    totalAmount?: number | string | null
    currency?: string | null
    supplier?: { id: string; name: string } | null
  } | null
  supplier?: { id: string; name: string } | null
  createdAt?: string
  updatedAt?: string
}

export interface PartListDetail extends Omit<PartListSummary, 'quoteRequests' | 'quotations' | 'purchaseOrders' | '_count' | 'project' | 'model'> {
  project: { id: string; name: string; code: string }
    model: {
      id: string
      name: string
      code: string
      fullCode?: string
      generation?: ModelGenerationRef | null
      waves?: { id: string; waveNumber: number; instancesCount: number; status: string }[]
    }
  lines: PartListLine[]
  quoteRequests: QuoteRequest[]
  quotations: Quotation[]
  purchaseOrders: PurchaseOrder[]
  files: ProcurementFile[]
  contract?: Contract | null
}

export interface Notification {
  id: string
  type: string
  priority: string
  title: string
  message: string
  isRead: boolean
  createdAt: string
}