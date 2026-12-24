import { ReactNode, useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Bot,
  LayoutDashboard,
  FolderKanban,
  ClipboardList,
  Truck,
  Briefcase,
  Waves,
  FileText,
  ShoppingCart,
  PackageCheck,
  Upload,
  Bell,
  Users,
  Settings,
  LogOut,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import { useAuthStore } from '../store/authStore'

const NAV_ITEMS = [
  { to: '/', label: 'Дашборд', icon: LayoutDashboard, end: true },
  { to: '/projects', label: 'Проекты', icon: FolderKanban },
  { to: '/procurement', label: 'Формирование запроса', icon: ClipboardList },
  { to: '/suppliers', label: 'Производители', icon: Truck },
  { to: '/agents', label: 'Агенты', icon: Briefcase },
  { to: '/waves', label: 'Волны закупок', icon: Waves },
  { to: '/quotations', label: 'Коммерческие предложения', icon: FileText },
  { to: '/contracts', label: 'Договоры', icon: FileText },
  { to: '/purchase-orders', label: 'Заказы на закупку', icon: ShoppingCart },
  { to: '/deliveries', label: 'Поставки', icon: PackageCheck },
  { to: '/import', label: 'Импорт NX', icon: Upload },
  { to: '/notifications', label: 'Уведомления', icon: Bell },
]

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const isSettingsSection = location.pathname === '/admin/roles' || location.pathname === '/settings/projects'
  const [settingsOpen, setSettingsOpen] = useState(isSettingsSection)

  useEffect(() => {
    if (isSettingsSection) setSettingsOpen(true)
  }, [isSettingsSection])

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <aside className="hidden md:flex md:flex-col w-64 bg-white border-r border-gray-200 fixed inset-y-0 left-0 z-30">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-gray-200">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 leading-tight">Robotics ERP</h1>
            <p className="text-xs text-gray-500">Закупки и производство</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`
              }
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}

          {user?.role === 'admin' && (
            <div className="pt-4 mt-4 border-t border-gray-200 space-y-1">
              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">Администрирование</p>
              <NavLink
                to="/admin/users"
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`
                }
              >
                <Users className="w-4 h-4" />
                Пользователи
              </NavLink>
              <div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen((v) => !v)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isSettingsSection ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`}
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span className="truncate flex-1 text-left">Настройки</span>
                  {settingsOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                </button>
                {settingsOpen && (
                  <div className="mt-1 ml-6 pl-3 border-l border-gray-200 space-y-1">
                    <NavLink
                      to="/admin/roles"
                      className={({ isActive }) =>
                        `block px-3 py-2 rounded-lg text-sm transition-colors ${
                          isActive ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                        }`
                      }
                    >
                      Роли и права
                    </NavLink>
                    <NavLink
                      to="/settings/projects"
                      className={({ isActive }) =>
                        `block px-3 py-2 rounded-lg text-sm transition-colors ${
                          isActive ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                        }`
                      }
                    >
                      Настройки блока «Закупки и производство»
                    </NavLink>
                  </div>
                )}
              </div>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-gray-200">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 bg-blue-100 rounded-full flex items-center justify-center text-blue-700 font-semibold text-sm">
              {user?.firstName?.charAt(0) || 'П'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-xs text-gray-500 truncate">{user?.role}</p>
            </div>
          </div>
          <button
            onClick={() => { logout(); navigate('/login') }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
            Выйти
          </button>
        </div>
      </aside>

      <div className="flex-1 md:ml-64 min-w-0">
        <header className="md:hidden bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-6 h-6 text-blue-600" />
            <span className="font-bold text-gray-900">Robotics ERP</span>
          </div>
          <button onClick={() => { logout(); navigate('/login') }} className="text-sm text-gray-600">
            Выйти
          </button>
        </header>
        <div className="md:hidden bg-white border-b border-gray-200 px-2 py-2 flex gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  isActive ? 'bg-blue-50 text-blue-700' : 'text-gray-600'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">{children}</main>
      </div>
    </div>
  )
}