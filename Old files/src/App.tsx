import React, { useState } from 'react';
import { 
  Bot, 
  ShoppingCart, 
  FileText, 
  Factory, 
  TrendingUp, 
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
  Package,
  Settings,
  BarChart3,
  List
} from 'lucide-react';
import { 
  robotSpecs, 
  procurementRequests, 
  commercialOffers, 
  productionNodes, 
  productionRobots,
  monthlyData,
  costByRobot
} from './data/mockData';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line,
  AreaChart, Area
} from 'recharts';

type TabType = 'overview' | 'specs' | 'procurement' | 'offers' | 'production';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

function KPICard({ title, value, subtitle, icon: Icon, color, trend }: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ElementType;
  color: string;
  trend?: string;
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500 font-medium">{title}</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
          <p className="text-xs text-gray-400 mt-1">{subtitle}</p>
        </div>
        <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${color}`}>
          <Icon className="w-6 h-6 text-white" />
        </div>
      </div>
      {trend && (
        <div className="mt-3 flex items-center text-xs">
          <TrendingUp className="w-3 h-3 text-green-500 mr-1" />
          <span className="text-green-600 font-medium">{trend}</span>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const config: Record<string, { bg: string; text: string; label: string }> = {
    'in_progress': { bg: 'bg-blue-100', text: 'text-blue-700', label: 'В процессе' },
    'completed': { bg: 'bg-green-100', text: 'text-green-700', label: 'Завершено' },
    'pending': { bg: 'bg-gray-100', text: 'text-gray-700', label: 'Ожидание' },
    'sent': { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Отправлена' },
    'approved': { bg: 'bg-green-100', text: 'text-green-700', label: 'Одобрена' },
    'in_review': { bg: 'bg-blue-100', text: 'text-blue-700', label: 'На проверке' },
    'rejected': { bg: 'bg-red-100', text: 'text-red-700', label: 'Отклонена' },
    'received': { bg: 'bg-purple-100', text: 'text-purple-700', label: 'Получено' },
    'accepted': { bg: 'bg-green-100', text: 'text-green-700', label: 'Принято' },
    'negotiating': { bg: 'bg-orange-100', text: 'text-orange-700', label: 'Переговоры' },
    'not_started': { bg: 'bg-gray-100', text: 'text-gray-700', label: 'Не начато' },
    'delayed': { bg: 'bg-red-100', text: 'text-red-700', label: 'Задержка' },
    'planning': { bg: 'bg-indigo-100', text: 'text-indigo-700', label: 'Планирование' },
    'assembly': { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Сборка' },
    'testing': { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Тестирование' },
    'high': { bg: 'bg-red-100', text: 'text-red-700', label: 'Высокий' },
    'medium': { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Средний' },
    'low': { bg: 'bg-green-100', text: 'text-green-700', label: 'Низкий' },
  };

  const c = config[status] || { bg: 'bg-gray-100', text: 'text-gray-700', label: status };

  return (
    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${c.bg} ${c.text}`}>
      {c.label}
    </span>
  );
}

function ProgressBar({ progress, color = 'bg-blue-500' }: { progress: number; color?: string }) {
  return (
    <div className="w-full bg-gray-200 rounded-full h-2">
      <div 
        className={`h-2 rounded-full transition-all duration-300 ${color}`}
        style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
      />
    </div>
  );
}

function OverviewTab() {
  const specStatusData = [
    { name: 'В процессе', value: robotSpecs.filter(s => s.status === 'in_progress').length },
    { name: 'Завершено', value: robotSpecs.filter(s => s.status === 'completed').length },
    { name: 'Ожидание', value: robotSpecs.filter(s => s.status === 'pending').length },
  ];

  const procurementStatusData = [
    { name: 'Отправлены', value: procurementRequests.filter(r => r.status === 'sent').length },
    { name: 'Одобрены', value: procurementRequests.filter(r => r.status === 'approved').length },
    { name: 'На проверке', value: procurementRequests.filter(r => r.status === 'in_review').length },
    { name: 'Отклонены', value: procurementRequests.filter(r => r.status === 'rejected').length },
  ];

  const productionStatusData = [
    { name: 'Завершено', value: productionRobots.filter(r => r.status === 'completed').length },
    { name: 'Сборка', value: productionRobots.filter(r => r.status === 'assembly').length },
    { name: 'Планирование', value: productionRobots.filter(r => r.status === 'planning').length },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard 
          title="Спецификации роботов" 
          value={robotSpecs.length}
          subtitle={`${robotSpecs.filter(s => s.status === 'completed').length} завершено`}
          icon={Bot}
          color="bg-blue-500"
          trend="+2 за месяц"
        />
        <KPICard 
          title="Закупочные заявки" 
          value={procurementRequests.length}
          subtitle={`${procurementRequests.filter(r => r.status === 'approved').length} одобрено`}
          icon={ShoppingCart}
          color="bg-emerald-500"
          trend="+5 за месяц"
        />
        <KPICard 
          title="Коммерческие предложения" 
          value={commercialOffers.length}
          subtitle={`${commercialOffers.filter(o => o.status === 'accepted').length} принято`}
          icon={FileText}
          color="bg-purple-500"
          trend="+4 за месяц"
        />
        <KPICard 
          title="Производство" 
          value={productionRobots.length}
          subtitle={`${productionRobots.filter(r => r.status === 'completed').length} завершено`}
          icon={Factory}
          color="bg-orange-500"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Trends */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Динамика за период</h3>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="specs" stackId="1" stroke="#3b82f6" fill="#3b82f680" name="Спецификации" />
              <Area type="monotone" dataKey="requests" stackId="2" stroke="#10b981" fill="#10b98180" name="Заявки" />
              <Area type="monotone" dataKey="offers" stackId="3" stroke="#8b5cf6" fill="#8b5cf680" name="КП" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Cost by Robot */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">Бюджет по роботам (₽)</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={costByRobot}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${(v/1000).toFixed(0)}K`} />
              <Tooltip formatter={(value: number) => `${value.toLocaleString()} ₽`} />
              <Legend />
              <Bar dataKey="planned" fill="#3b82f6" name="Планируемый" radius={[4, 4, 0, 0]} />
              <Bar dataKey="actual" fill="#10b981" name="Фактический" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Status Charts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3 text-center">Статус спецификаций</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={specStatusData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                {specStatusData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3 text-center">Статус заявок</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={procurementStatusData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                {procurementStatusData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3 text-center">Статус производства</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={productionStatusData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} dataKey="value" label={({ name, value }) => `${name}: ${value}`}>
                {productionStatusData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Alerts Section */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          Уведомления и алерты
        </h3>
        <div className="space-y-3">
          {productionNodes.filter(n => n.status === 'delayed').map(node => (
            <div key={node.id} className="flex items-center gap-3 p-3 bg-red-50 rounded-lg border border-red-100">
              <XCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-red-800">Задержка: {node.nodeName} ({node.robotName})</p>
                <p className="text-xs text-red-600">Плановая дата: {node.estimatedEnd}</p>
              </div>
            </div>
          ))}
          {commercialOffers.filter(o => o.validityDays <= 20 && o.status === 'received').map(offer => (
            <div key={offer.id} className="flex items-center gap-3 p-3 bg-amber-50 rounded-lg border border-amber-100">
              <Clock className="w-5 h-5 text-amber-500 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-amber-800">КП истекает: {offer.component} от {offer.supplier}</p>
                <p className="text-xs text-amber-600">Действительно ещё {offer.validityDays} дн.</p>
              </div>
            </div>
          ))}
          {procurementRequests.filter(r => r.status === 'sent').map(req => (
            <div key={req.id} className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <Clock className="w-5 h-5 text-blue-500 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-blue-800">Ожидает ответа: {req.component} ({req.robotName})</p>
                <p className="text-xs text-blue-600">Отправлена: {req.requestDate}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SpecsTab() {
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-5 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
            <Bot className="w-5 h-5 text-blue-500" />
            Спецификации роботов
          </h3>
          <p className="text-sm text-gray-500 mt-1">Отслеживание комплектации и готовности спецификаций</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Робот</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Модель</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Комплектация</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Прогресс</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Приоритет</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Статус</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Дата</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {robotSpecs.map(spec => (
                <tr key={spec.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-sm font-mono text-gray-600">{spec.id}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
                        <Bot className="w-4 h-4 text-blue-600" />
                      </div>
                      <span className="text-sm font-medium text-gray-900">{spec.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{spec.model}</td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-gray-700">{spec.completedComponents}/{spec.totalComponents}</span>
                  </td>
                  <td className="px-4 py-3 w-40">
                    <div className="flex items-center gap-2">
                      <ProgressBar 
                        progress={(spec.completedComponents / spec.totalComponents) * 100}
                        color={spec.status === 'completed' ? 'bg-green-500' : 'bg-blue-500'}
                      />
                      <span className="text-xs text-gray-500 whitespace-nowrap">
                        {Math.round((spec.completedComponents / spec.totalComponents) * 100)}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={spec.priority} /></td>
                  <td className="px-4 py-3"><StatusBadge status={spec.status} /></td>
                  <td className="px-4 py-3 text-sm text-gray-500">{spec.specDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Component Breakdown */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">Готовность компонентов по роботам</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={robotSpecs.map(s => ({
            name: s.name,
            готово: s.completedComponents,
            осталось: s.totalComponents - s.completedComponents
          }))} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis type="number" tick={{ fontSize: 12 }} />
            <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={100} />
            <Tooltip />
            <Legend />
            <Bar dataKey="готово" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
            <Bar dataKey="осталось" stackId="a" fill="#e5e7eb" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function ProcurementTab() {
  const totalCost = procurementRequests.reduce((sum, r) => sum + r.estimatedCost, 0);
  
  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-yellow-100 flex items-center justify-center">
              <Clock className="w-5 h-5 text-yellow-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Отправлено</p>
              <p className="text-xl font-bold text-gray-900">{procurementRequests.filter(r => r.status === 'sent').length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Одобрено</p>
              <p className="text-xl font-bold text-gray-900">{procurementRequests.filter(r => r.status === 'approved').length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center">
              <Package className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">На проверке</p>
              <p className="text-xl font-bold text-gray-900">{procurementRequests.filter(r => r.status === 'in_review').length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Общая стоимость</p>
              <p className="text-lg font-bold text-gray-900">{(totalCost / 1000).toFixed(0)}K ₽</p>
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-5 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-emerald-500" />
            Закупочные заявки
          </h3>
          <p className="text-sm text-gray-500 mt-1">Управление заявками на закупку комплектующих</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Робот</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Компонент</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Кол-во</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Производитель</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Стоимость</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Статус</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Дата</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {procurementRequests.map(req => (
                <tr key={req.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-sm font-mono text-gray-600">{req.id}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{req.robotName}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{req.component}</td>
                  <td className="px-4 py-3 text-sm text-gray-700 text-center">{req.quantity}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{req.supplier}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{req.estimatedCost.toLocaleString()} ₽</td>
                  <td className="px-4 py-3"><StatusBadge status={req.status} /></td>
                  <td className="px-4 py-3 text-sm text-gray-500">{req.requestDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function OffersTab() {
  const avgDelivery = Math.round(commercialOffers.reduce((sum, o) => sum + o.deliveryDays, 0) / commercialOffers.length);
  const totalPrice = commercialOffers.reduce((sum, o) => sum + o.price, 0);

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center">
              <FileText className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Всего КП</p>
              <p className="text-xl font-bold text-gray-900">{commercialOffers.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Принято</p>
              <p className="text-xl font-bold text-gray-900">{commercialOffers.filter(o => o.status === 'accepted').length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
              <Clock className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Ср. срок поставки</p>
              <p className="text-xl font-bold text-gray-900">{avgDelivery} дн.</p>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Общая сумма</p>
              <p className="text-lg font-bold text-gray-900">{(totalPrice / 1000).toFixed(0)}K ₽</p>
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-5 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
            <FileText className="w-5 h-5 text-purple-500" />
            Коммерческие предложения
          </h3>
          <p className="text-sm text-gray-500 mt-1">Полученные КП от производителей по закупочным заявкам</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Робот</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Компонент</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Производитель</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Цена</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Срок</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Действ. до</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Статус</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {commercialOffers.map(offer => (
                <tr key={offer.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-sm font-mono text-gray-600">{offer.id}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{offer.robotName}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{offer.component}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{offer.supplier}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{offer.price.toLocaleString()} ₽</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{offer.deliveryDays} дн.</td>
                  <td className="px-4 py-3">
                    <span className={`text-sm ${offer.validityDays <= 20 ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                      {offer.validityDays} дн.
                    </span>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={offer.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Price Comparison Chart */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">Стоимость КП по производителям</h3>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={commercialOffers.map(o => ({ name: o.supplier, price: o.price, component: o.component }))}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${(v/1000).toFixed(0)}K`} />
            <Tooltip formatter={(value: number) => `${value.toLocaleString()} ₽`} />
            <Bar dataKey="price" fill="#8b5cf6" radius={[4, 4, 0, 0]} name="Стоимость" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function ProductionTab() {
  return (
    <div className="space-y-6">
      {/* Robot Production Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {productionRobots.map(robot => (
          <div key={robot.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                  robot.status === 'completed' ? 'bg-green-100' : 
                  robot.status === 'assembly' ? 'bg-blue-100' : 
                  robot.status === 'delayed' ? 'bg-red-100' : 'bg-indigo-100'
                }`}>
                  <Factory className={`w-5 h-5 ${
                    robot.status === 'completed' ? 'text-green-600' : 
                    robot.status === 'assembly' ? 'text-blue-600' : 
                    robot.status === 'delayed' ? 'text-red-600' : 'text-indigo-600'
                  }`} />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-gray-900">{robot.robotName}</h4>
                  <p className="text-xs text-gray-500">{robot.model}</p>
                </div>
              </div>
              <StatusBadge status={robot.status} />
            </div>
            
            <div className="space-y-2 mb-3">
              <div className="flex justify-between text-xs text-gray-500">
                <span>Прогресс сборки</span>
                <span className="font-medium text-gray-700">{robot.overallProgress}%</span>
              </div>
              <ProgressBar 
                progress={robot.overallProgress}
                color={robot.status === 'completed' ? 'bg-green-500' : robot.status === 'delayed' ? 'bg-red-500' : 'bg-blue-500'}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-gray-50 rounded-lg p-2">
                <p className="text-gray-500">Узлы</p>
                <p className="font-medium text-gray-900">{robot.completedNodes}/{robot.totalNodes}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-2">
                <p className="text-gray-500">План. завершение</p>
                <p className="font-medium text-gray-900">{robot.estimatedCompletion}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Production Nodes Timeline */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-5 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
            <Settings className="w-5 h-5 text-orange-500" />
            Производство узлов
          </h3>
          <p className="text-sm text-gray-500 mt-1">Детализация по каждому узлу робота</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Робот</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Узел</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Начало</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">План. окончание</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Прогресс</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Статус</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {productionNodes.map(node => (
                <tr key={node.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-sm font-mono text-gray-600">{node.id}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{node.robotName}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{node.nodeName}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{node.startDate}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">{node.estimatedEnd}</td>
                  <td className="px-4 py-3 w-40">
                    <div className="flex items-center gap-2">
                      <ProgressBar 
                        progress={node.progress}
                        color={node.status === 'completed' ? 'bg-green-500' : node.status === 'delayed' ? 'bg-red-500' : 'bg-blue-500'}
                      />
                      <span className="text-xs text-gray-500 whitespace-nowrap">{node.progress}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={node.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Production Progress Chart */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">Прогресс производства роботов</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={productionRobots.map(r => ({
            name: r.robotName,
            завершено: r.completedNodes,
            осталось: r.totalNodes - r.completedNodes
          }))}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="завершено" stackId="a" fill="#10b981" name="Завершённые узлы" />
            <Bar dataKey="осталось" stackId="a" fill="#e5e7eb" name="Оставшиеся узлы" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('overview');

  const tabs: { id: TabType; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Обзор', icon: BarChart3 },
    { id: 'specs', label: 'Спецификации', icon: Bot },
    { id: 'procurement', label: 'Закупки', icon: ShoppingCart },
    { id: 'offers', label: 'КП', icon: FileText },
    { id: 'production', label: 'Производство', icon: Factory },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
                <Bot className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-gray-900">RoboTrack</h1>
                <p className="text-xs text-gray-500 -mt-0.5">Аналитика производства</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500 hidden sm:block">Обновлено: {new Date().toLocaleDateString('ru-RU')}</span>
              <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                <span className="text-xs font-medium text-blue-700">АИ</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex gap-1 overflow-x-auto py-2">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-blue-50 text-blue-700 shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'overview' && <OverviewTab />}
        {activeTab === 'specs' && <SpecsTab />}
        {activeTab === 'procurement' && <ProcurementTab />}
        {activeTab === 'offers' && <OffersTab />}
        {activeTab === 'production' && <ProductionTab />}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500">© 2026 RoboTrack — Система аналитики производства роботов</p>
            <div className="flex items-center gap-4">
              <span className="text-xs text-gray-400">v1.0.0</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
