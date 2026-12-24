import { useState, useEffect, Fragment } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, Shield, Check } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { api } from '../../services/api'

interface Role {
  id: string
  name: string
  displayName: string
  description: string
  permissions: string[]
}

interface PermissionMatrix {
  roleId: string
  roleName: string
  displayName: string
  permissions: {
    permission: string
    hasPermission: boolean
  }[]
}

export default function RolesManagementPage() {
  const navigate = useNavigate()
  const { user: currentUser } = useAuthStore()
  const [roles, setRoles] = useState<Role[]>([])
  const [matrix, setMatrix] = useState<PermissionMatrix[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (currentUser?.role !== 'admin') {
      navigate('/')
      return
    }
    loadData()
  }, [currentUser, navigate])

  const loadData = async () => {
    try {
      const [rolesResponse, matrixResponse] = await Promise.all([
        api.get('/api/roles'),
        api.get('/api/roles/matrix'),
      ])
      setRoles(rolesResponse.data)
      setMatrix(matrixResponse.data)
    } catch (error) {
      console.error('Ошибка загрузки данных:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="flex items-center justify-center h-screen">Загрузка...</div>
  }

  // Группируем разрешения по модулям
  const permissionGroups = {
    'Пользователи': ['users.read', 'users.create', 'users.update', 'users.delete', 'users.approve'],
    'Роли': ['roles.read', 'roles.create', 'roles.update', 'roles.delete'],
    'Проекты': ['projects.read', 'projects.create', 'projects.update', 'projects.delete'],
    'Узлы': ['nodes.read', 'nodes.create', 'nodes.update', 'nodes.delete'],
    'Элементы': ['items.read', 'items.create', 'items.update', 'items.delete'],
    'Производители': ['suppliers.read', 'suppliers.create', 'suppliers.update', 'suppliers.delete'],
    'Заказы': ['purchase_orders.read', 'purchase_orders.create', 'purchase_orders.update', 'purchase_orders.delete'],
    'КП': ['quotations.read', 'quotations.create', 'quotations.update', 'quotations.delete'],
    'Волны': ['waves.read', 'waves.create', 'waves.update', 'waves.delete'],
    'Производство': ['production_plans.read', 'production_plans.create', 'production_plans.update', 'production_plans.delete'],
    'Склад': ['warehouse.read', 'warehouse.create', 'warehouse.update'],
    'Настройки': ['settings.read', 'settings.update'],
    'Импорт/Экспорт': ['import.execute', 'export.execute'],
  }

  const getPermissionLabel = (permission: string) => {
    const labels: Record<string, string> = {
      'read': 'Чтение',
      'create': 'Создание',
      'update': 'Обновление',
      'delete': 'Удаление',
      'approve': 'Подтверждение',
      'execute': 'Выполнение',
    }
    const action = permission.split('.')[1]
    return labels[action] || action
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center">
                <Bot className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Robotics ERP</h1>
                <p className="text-xs text-gray-500">Управление ролями</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/admin/users')}
              className="px-4 py-2 text-sm text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Назад к пользователям
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Роли и права доступа</h2>
          <p className="text-gray-600">Матрица прав доступа для каждой роли в системе</p>
        </div>

        {/* Roles Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {roles.map((role) => (
            <div key={role.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                  <Shield className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900">{role.displayName}</h3>
                  <p className="text-xs text-gray-500">{role.name}</p>
                </div>
              </div>
              <p className="text-sm text-gray-600 mb-3">{role.description}</p>
              <div className="text-sm text-gray-500">
                Прав: <span className="font-semibold text-gray-900">{role.permissions.length}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Permissions Matrix */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="p-6 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">Матрица прав доступа</h3>
            <p className="text-sm text-gray-500 mt-1">Детальная таблица прав для каждой роли</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider sticky left-0 bg-gray-50">
                    Модуль / Право
                  </th>
                  {roles.map((role) => (
                    <th key={role.id} className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      {role.displayName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {Object.entries(permissionGroups).map(([groupName, permissions]) => (
                  <Fragment key={groupName}>
                    <tr className="bg-gray-50">
                      <td colSpan={roles.length + 1} className="px-6 py-2 text-sm font-semibold text-gray-700">
                        {groupName}
                      </td>
                    </tr>
                    {permissions.map((permission) => (
                      <tr key={permission} className="hover:bg-gray-50">
                        <td className="px-6 py-3 text-sm text-gray-700 sticky left-0 bg-white">
                          {getPermissionLabel(permission)}
                        </td>
                        {matrix.map((roleMatrix) => {
                          const hasPermission = roleMatrix.permissions.find(
                            p => p.permission === permission
                          )?.hasPermission || false

                          return (
                            <td key={roleMatrix.roleId} className="px-4 py-3 text-center">
                              {hasPermission ? (
                                <Check className="w-5 h-5 text-green-600 mx-auto" />
                              ) : (
                                <span className="text-gray-300">—</span>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Legend */}
        <div className="mt-6 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Легенда</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <h4 className="font-semibold text-gray-700 mb-2">Типы прав:</h4>
              <ul className="space-y-1 text-gray-600">
                <li><strong>Чтение</strong> - просмотр данных</li>
                <li><strong>Создание</strong> - создание новых записей</li>
                <li><strong>Обновление</strong> - редактирование существующих записей</li>
                <li><strong>Удаление</strong> - удаление записей</li>
                <li><strong>Подтверждение</strong> - подтверждение пользователей</li>
                <li><strong>Выполнение</strong> - выполнение специальных действий</li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-gray-700 mb-2">Обозначения:</h4>
              <ul className="space-y-1 text-gray-600">
                <li className="flex items-center gap-2">
                  <Check className="w-5 h-5 text-green-600" />
                  <span>Право доступно</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="text-gray-300">—</span>
                  <span>Право недоступно</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
