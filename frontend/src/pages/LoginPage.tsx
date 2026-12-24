import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useAuthStore } from '../store/authStore'
import { api } from '../services/api'

// Генератор надежных паролей
const generatePassword = (): string => {
  const words = [
    'Robot', 'Manager', 'Project', 'System', 'Engine', 'Motor', 'Sensor',
    'Control', 'Power', 'Drive', 'Core', 'Tech', 'Smart', 'Logic', 'Data'
  ]
  const separators = ['@', '#', '!', '$', '&', '_']
  const numbers = ['2026', '777', '123', '456', '999', '100']
  
  const word1 = words[Math.floor(Math.random() * words.length)]
  const word2 = words[Math.floor(Math.random() * words.length)]
  const sep1 = separators[Math.floor(Math.random() * separators.length)]
  const sep2 = separators[Math.floor(Math.random() * separators.length)]
  const num = numbers[Math.floor(Math.random() * numbers.length)]
  
  return `${word1}${sep1}${word2}${num}${sep2}`
}

// Проверка требований к паролю
const checkPasswordRequirements = (password: string) => {
  return {
    length: password.length >= 12,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  }
}

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [generatedPasswords, setGeneratedPasswords] = useState<string[]>([
    generatePassword(),
    generatePassword(),
    generatePassword(),
  ])
  
  const navigate = useNavigate()
  const { setAuth } = useAuthStore()

  // Генерация новых паролей
  const refreshPasswords = () => {
    setGeneratedPasswords([
      generatePassword(),
      generatePassword(),
      generatePassword(),
    ])
  }

  // Выбор сгенерированного пароля
  const selectGeneratedPassword = (pwd: string) => {
    setPassword(pwd)
    setConfirmPassword(pwd)
  }

  // Проверка требований к текущему паролю
  const passwordRequirements = checkPasswordRequirements(password)
  const allRequirementsMet = Object.values(passwordRequirements).every(Boolean)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (isLogin) {
        // Вход
        const response = await api.post('/api/auth/login', { email, password })
        const { access_token, user } = response.data
        setAuth(user, access_token)
        navigate('/')
      } else {
        // Регистрация - проверка совпадения паролей
        if (password !== confirmPassword) {
          setError('Пароли не совпадают')
          setLoading(false)
          return
        }

        // Проверка требований к паролю
        if (!allRequirementsMet) {
          setError('Пароль не соответствует требованиям безопасности')
          setLoading(false)
          return
        }
        
        const response = await api.post('/api/auth/register', {
          email,
          password,
          firstName,
          lastName,
        })
        alert(response.data.message)
        setIsLogin(true)
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Произошла ошибка')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-2xl flex items-center justify-center mb-4">
            <Bot className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900">Robotics ERP</h1>
          <p className="text-gray-600 mt-2">Система управления закупками</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Имя
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Фамилия
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              required
            />
          </div>

          {/* Поле пароля с кнопкой показа */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Пароль
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
                placeholder={isLogin ? 'Введите пароль' : 'Минимум 12 символов'}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700"
                title={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            {/* Подсказка о требованиях к паролю (только при регистрации) */}
            {!isLogin && (
              <div className="mt-2">
                <div className="text-xs text-gray-500 mb-2">
                  <strong>Требования к паролю:</strong>
                </div>
                <div className="space-y-1">
                  <div className={`flex items-center gap-2 text-xs ${passwordRequirements.length ? 'text-green-600' : 'text-gray-500'}`}>
                    <span>{passwordRequirements.length ? '✓' : '○'}</span>
                    <span>Минимум 12 символов</span>
                  </div>
                  <div className={`flex items-center gap-2 text-xs ${passwordRequirements.uppercase ? 'text-green-600' : 'text-gray-500'}`}>
                    <span>{passwordRequirements.uppercase ? '✓' : '○'}</span>
                    <span>Заглавная буква (A-Z)</span>
                  </div>
                  <div className={`flex items-center gap-2 text-xs ${passwordRequirements.lowercase ? 'text-green-600' : 'text-gray-500'}`}>
                    <span>{passwordRequirements.lowercase ? '✓' : '○'}</span>
                    <span>Строчная буква (a-z)</span>
                  </div>
                  <div className={`flex items-center gap-2 text-xs ${passwordRequirements.number ? 'text-green-600' : 'text-gray-500'}`}>
                    <span>{passwordRequirements.number ? '✓' : '○'}</span>
                    <span>Цифра (0-9)</span>
                  </div>
                  <div className={`flex items-center gap-2 text-xs ${passwordRequirements.special ? 'text-green-600' : 'text-gray-500'}`}>
                    <span>{passwordRequirements.special ? '✓' : '○'}</span>
                    <span>Спецсимвол (!@#$%^&*)</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Поле подтверждения пароля с кнопкой показа (только при регистрации) */}
          {!isLogin && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Подтвердите пароль
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-2 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                  placeholder="Повторите пароль"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700"
                  title={showConfirmPassword ? 'Скрыть пароль' : 'Показать пароль'}
                >
                  {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              {/* Индикатор совпадения паролей */}
              {confirmPassword && (
                <div className={`mt-1 text-xs ${password === confirmPassword ? 'text-green-600' : 'text-red-600'}`}>
                  {password === confirmPassword ? '✓ Пароли совпадают' : '✗ Пароли не совпадают'}
                </div>
              )}

              {/* Предложение сгенерированных паролей */}
              <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-blue-900">
                    💡 Или используйте надежный пароль:
                  </span>
                  <button
                    type="button"
                    onClick={refreshPasswords}
                    className="text-blue-600 hover:text-blue-800"
                    title="Сгенерировать новые пароли"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-2">
                  {generatedPasswords.map((pwd, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => selectGeneratedPassword(pwd)}
                      className="w-full text-left px-3 py-2 bg-white border border-blue-200 rounded text-xs font-mono text-gray-700 hover:bg-blue-100 hover:border-blue-300 transition-colors"
                    >
                      {pwd}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-blue-700 mt-2">
                  Нажмите на пароль, чтобы использовать его
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (!isLogin && !allRequirementsMet)}
            className="w-full py-3 bg-gradient-to-r from-blue-500 to-indigo-600 text-white rounded-lg font-medium hover:from-blue-600 hover:to-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Загрузка...' : isLogin ? 'Войти' : 'Зарегистрироваться'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={() => {
              setIsLogin(!isLogin)
              setError('')
              setPassword('')
              setConfirmPassword('')
              setGeneratedPasswords([
                generatePassword(),
                generatePassword(),
                generatePassword(),
              ])
            }}
            className="text-sm text-blue-600 hover:text-blue-700"
          >
            {isLogin ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти'}
          </button>
        </div>

        <div className="mt-4 text-center text-xs text-gray-500">
          <p>После регистрации ваш аккаунт должен быть подтвержден администратором</p>
        </div>
      </div>
    </div>
  )
}
