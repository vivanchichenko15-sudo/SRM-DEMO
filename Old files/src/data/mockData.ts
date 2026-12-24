export interface RobotSpec {
  id: string;
  name: string;
  model: string;
  totalComponents: number;
  completedComponents: number;
  status: 'in_progress' | 'completed' | 'pending';
  specDate: string;
  priority: 'high' | 'medium' | 'low';
}

export interface ProcurementRequest {
  id: string;
  robotId: string;
  robotName: string;
  component: string;
  quantity: number;
  requestDate: string;
  status: 'sent' | 'approved' | 'in_review' | 'rejected';
  supplier: string;
  estimatedCost: number;
}

export interface CommercialOffer {
  id: string;
  requestId: string;
  robotName: string;
  component: string;
  supplier: string;
  offerDate: string;
  price: number;
  deliveryDays: number;
  status: 'received' | 'accepted' | 'rejected' | 'negotiating';
  validityDays: number;
}

export interface ProductionNode {
  id: string;
  robotId: string;
  robotName: string;
  nodeName: string;
  startDate: string;
  estimatedEnd: string;
  actualEnd?: string;
  progress: number;
  status: 'not_started' | 'in_progress' | 'completed' | 'delayed';
}

export interface ProductionRobot {
  id: string;
  robotName: string;
  model: string;
  totalNodes: number;
  completedNodes: number;
  startDate: string;
  estimatedCompletion: string;
  overallProgress: number;
  status: 'planning' | 'assembly' | 'testing' | 'completed' | 'delayed';
}

export const robotSpecs: RobotSpec[] = [
  { id: 'RS-001', name: 'Atlas-7', model: 'AT-700', totalComponents: 24, completedComponents: 18, status: 'in_progress', specDate: '2026-01-15', priority: 'high' },
  { id: 'RS-002', name: 'Sentinel-X', model: 'SX-500', totalComponents: 32, completedComponents: 32, status: 'completed', specDate: '2026-01-08', priority: 'high' },
  { id: 'RS-003', name: 'NanoBot-3', model: 'NB-300', totalComponents: 16, completedComponents: 5, status: 'in_progress', specDate: '2026-02-01', priority: 'medium' },
  { id: 'RS-004', name: 'Titan-Mk2', model: 'TM-2000', totalComponents: 40, completedComponents: 0, status: 'pending', specDate: '2026-02-20', priority: 'low' },
  { id: 'RS-005', name: 'Scout-R1', model: 'SR-100', totalComponents: 12, completedComponents: 12, status: 'completed', specDate: '2025-12-10', priority: 'medium' },
  { id: 'RS-006', name: 'Guardian-V', model: 'GV-800', totalComponents: 28, completedComponents: 14, status: 'in_progress', specDate: '2026-01-25', priority: 'high' },
];

export const procurementRequests: ProcurementRequest[] = [
  { id: 'PR-001', robotId: 'RS-001', robotName: 'Atlas-7', component: 'Сервопривод SP-200', quantity: 6, requestDate: '2026-01-20', status: 'approved', supplier: 'RoboParts Inc.', estimatedCost: 45000 },
  { id: 'PR-002', robotId: 'RS-001', robotName: 'Atlas-7', component: 'Контроллер движения MK-5', quantity: 2, requestDate: '2026-01-22', status: 'sent', supplier: 'MechDrive Ltd.', estimatedCost: 120000 },
  { id: 'PR-003', robotId: 'RS-003', robotName: 'NanoBot-3', component: 'Микро-актуатор MA-10', quantity: 12, requestDate: '2026-02-05', status: 'in_review', supplier: 'NanoTech Corp.', estimatedCost: 78000 },
  { id: 'PR-004', robotId: 'RS-006', robotName: 'Guardian-V', component: 'Датчик proximity DP-300', quantity: 8, requestDate: '2026-01-28', status: 'approved', supplier: 'SensorTech', estimatedCost: 32000 },
  { id: 'PR-005', robotId: 'RS-006', robotName: 'Guardian-V', component: 'Корпус алюминиевый KA-50', quantity: 4, requestDate: '2026-02-01', status: 'sent', supplier: 'AluFrame Co.', estimatedCost: 96000 },
  { id: 'PR-006', robotId: 'RS-001', robotName: 'Atlas-7', component: 'Блок питания BP-500W', quantity: 3, requestDate: '2026-01-18', status: 'rejected', supplier: 'PowerSys', estimatedCost: 15000 },
  { id: 'PR-007', robotId: 'RS-003', robotName: 'NanoBot-3', component: 'Оптический сенсор OS-2', quantity: 4, requestDate: '2026-02-08', status: 'sent', supplier: 'OptiVision', estimatedCost: 56000 },
  { id: 'PR-008', robotId: 'RS-006', robotName: 'Guardian-V', component: 'Редуктор планетарный RP-100', quantity: 6, requestDate: '2026-02-03', status: 'in_review', supplier: 'GearMaster', estimatedCost: 84000 },
];

export const commercialOffers: CommercialOffer[] = [
  { id: 'CO-001', requestId: 'PR-001', robotName: 'Atlas-7', component: 'Сервопривод SP-200', supplier: 'RoboParts Inc.', offerDate: '2026-01-25', price: 42000, deliveryDays: 14, status: 'accepted', validityDays: 30 },
  { id: 'CO-002', requestId: 'PR-002', robotName: 'Atlas-7', component: 'Контроллер движения MK-5', supplier: 'MechDrive Ltd.', offerDate: '2026-01-28', price: 115000, deliveryDays: 21, status: 'received', validityDays: 20 },
  { id: 'CO-003', requestId: 'PR-004', robotName: 'Guardian-V', component: 'Датчик proximity DP-300', supplier: 'SensorTech', offerDate: '2026-02-02', price: 29500, deliveryDays: 10, status: 'accepted', validityDays: 45 },
  { id: 'CO-004', requestId: 'PR-005', robotName: 'Guardian-V', component: 'Корпус алюминиевый KA-50', supplier: 'AluFrame Co.', offerDate: '2026-02-06', price: 102000, deliveryDays: 30, status: 'negotiating', validityDays: 15 },
  { id: 'CO-005', requestId: 'PR-003', robotName: 'NanoBot-3', component: 'Микро-актуатор MA-10', supplier: 'NanoTech Corp.', offerDate: '2026-02-10', price: 82000, deliveryDays: 18, status: 'received', validityDays: 25 },
  { id: 'CO-006', requestId: 'PR-007', robotName: 'NanoBot-3', component: 'Оптический сенсор OS-2', supplier: 'OptiVision', offerDate: '2026-02-12', price: 58000, deliveryDays: 12, status: 'received', validityDays: 30 },
  { id: 'CO-007', requestId: 'PR-008', robotName: 'Guardian-V', component: 'Редуктор планетарный RP-100', supplier: 'GearMaster', offerDate: '2026-02-08', price: 79000, deliveryDays: 25, status: 'negotiating', validityDays: 20 },
];

export const productionNodes: ProductionNode[] = [
  { id: 'PN-001', robotId: 'RS-002', robotName: 'Sentinel-X', nodeName: 'Шасси основное', startDate: '2026-01-10', estimatedEnd: '2026-01-20', actualEnd: '2026-01-19', progress: 100, status: 'completed' },
  { id: 'PN-002', robotId: 'RS-002', robotName: 'Sentinel-X', nodeName: 'Манипулятор правый', startDate: '2026-01-15', estimatedEnd: '2026-01-28', actualEnd: '2026-01-27', progress: 100, status: 'completed' },
  { id: 'PN-003', robotId: 'RS-002', robotName: 'Sentinel-X', nodeName: 'Система зрения', startDate: '2026-01-20', estimatedEnd: '2026-02-01', actualEnd: '2026-02-02', progress: 100, status: 'completed' },
  { id: 'PN-004', robotId: 'RS-001', robotName: 'Atlas-7', nodeName: 'Базовая платформа', startDate: '2026-02-01', estimatedEnd: '2026-02-15', progress: 75, status: 'in_progress' },
  { id: 'PN-005', robotId: 'RS-001', robotName: 'Atlas-7', nodeName: 'Рука-манипулятор', startDate: '2026-02-05', estimatedEnd: '2026-02-20', progress: 45, status: 'in_progress' },
  { id: 'PN-006', robotId: 'RS-001', robotName: 'Atlas-7', nodeName: 'Блок управления', startDate: '2026-02-10', estimatedEnd: '2026-02-25', progress: 20, status: 'in_progress' },
  { id: 'PN-007', robotId: 'RS-006', robotName: 'Guardian-V', nodeName: 'Защитный корпус', startDate: '2026-02-05', estimatedEnd: '2026-02-18', progress: 60, status: 'in_progress' },
  { id: 'PN-008', robotId: 'RS-006', robotName: 'Guardian-V', nodeName: 'Система навигации', startDate: '2026-02-08', estimatedEnd: '2026-02-22', progress: 30, status: 'delayed' },
  { id: 'PN-009', robotId: 'RS-003', robotName: 'NanoBot-3', nodeName: 'Микро-платформа', startDate: '2026-02-15', estimatedEnd: '2026-03-01', progress: 10, status: 'in_progress' },
  { id: 'PN-010', robotId: 'RS-005', robotName: 'Scout-R1', nodeName: 'Ходовая часть', startDate: '2025-12-15', estimatedEnd: '2025-12-28', actualEnd: '2025-12-26', progress: 100, status: 'completed' },
  { id: 'PN-011', robotId: 'RS-005', robotName: 'Scout-R1', nodeName: 'Блок связи', startDate: '2025-12-20', estimatedEnd: '2026-01-05', actualEnd: '2026-01-04', progress: 100, status: 'completed' },
];

export const productionRobots: ProductionRobot[] = [
  { id: 'PROD-001', robotName: 'Sentinel-X', model: 'SX-500', totalNodes: 8, completedNodes: 8, startDate: '2026-01-10', estimatedCompletion: '2026-02-15', overallProgress: 100, status: 'completed' },
  { id: 'PROD-002', robotName: 'Atlas-7', model: 'AT-700', totalNodes: 10, completedNodes: 3, startDate: '2026-02-01', estimatedCompletion: '2026-03-20', overallProgress: 47, status: 'assembly' },
  { id: 'PROD-003', robotName: 'Guardian-V', model: 'GV-800', totalNodes: 12, completedNodes: 4, startDate: '2026-02-05', estimatedCompletion: '2026-03-25', overallProgress: 45, status: 'assembly' },
  { id: 'PROD-004', robotName: 'Scout-R1', model: 'SR-100', totalNodes: 5, completedNodes: 5, startDate: '2025-12-15', estimatedCompletion: '2026-01-20', overallProgress: 100, status: 'completed' },
  { id: 'PROD-005', robotName: 'NanoBot-3', model: 'NB-300', totalNodes: 6, completedNodes: 1, startDate: '2026-02-15', estimatedCompletion: '2026-04-01', overallProgress: 22, status: 'assembly' },
  { id: 'PROD-006', robotName: 'Titan-Mk2', model: 'TM-2000', totalNodes: 15, completedNodes: 0, startDate: '2026-03-01', estimatedCompletion: '2026-05-15', overallProgress: 0, status: 'planning' },
];

export const monthlyData = [
  { month: 'Окт', specs: 2, requests: 5, offers: 3, productions: 1 },
  { month: 'Ноя', specs: 3, requests: 8, offers: 6, productions: 2 },
  { month: 'Дек', specs: 1, requests: 6, offers: 5, productions: 2 },
  { month: 'Янв', specs: 4, requests: 12, offers: 9, productions: 3 },
  { month: 'Фев', specs: 3, requests: 10, offers: 7, productions: 4 },
];

export const costByRobot = [
  { name: 'Atlas-7', planned: 850000, actual: 620000 },
  { name: 'Sentinel-X', planned: 1200000, actual: 1150000 },
  { name: 'NanoBot-3', planned: 450000, actual: 180000 },
  { name: 'Guardian-V', planned: 980000, actual: 540000 },
  { name: 'Scout-R1', planned: 320000, actual: 310000 },
  { name: 'Titan-Mk2', planned: 2100000, actual: 0 },
];
