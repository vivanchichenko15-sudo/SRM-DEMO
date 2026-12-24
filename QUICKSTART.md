# 🚀 Быстрый старт — Robotics ERP

**Обновлено:** 21.12.2026

## 📋 Ежедневный запуск системы

### Вариант 1: Автоматически (Windows)

Дважды кликните `start-all.bat` в корне проекта — скрипт проверит службу PostgreSQL `postgresql-x64-17`, запустит backend и frontend и откроет браузер на http://localhost:3000.

### Вариант 2: Вручную

**Backend** (окно Node.js Command Prompt):

```cmd
cd <путь к проекту>\backend
npm run start:dev
```

Дождитесь сообщения:

```
Application is running on: http://localhost:4000
Swagger documentation: http://localhost:4000/api/docs
```

**Frontend** (новое окно):

```cmd
cd <путь к проекту>\frontend
npm run dev
```

Дождитесь сообщения `Local: http://localhost:3000/`.

### 3. Открытие приложения

Браузер: **http://localhost:3000**

Данные для входа создаются при seed (`npm run prisma:seed`) или администратором:

- администратор — `admin@robotics-erp.com`, роль `admin`;
- менеджер по закупкам — `manager@robotics-erp.com`, роль `procurement_manager`.

Пароли задаются переменными `SEED_ADMIN_PASSWORD` / `SEED_MANAGER_PASSWORD`; если они не заданы, пароль генерируется и выводится в консоль один раз. Открытых паролей в репозитории нет.

---

## 🔐 Сброс пароля администратора

```cmd
cd backend
npx ts-node scripts/reset-admin.ts
```

Без аргументов скрипт сгенерирует пароль и выведет его в консоль. Можно передать пароль аргументом или через `ADMIN_PASSWORD`.

Сменить пароль любому пользователю: `npx ts-node scripts/reset-password.ts <email> <новый пароль>`.

---

## 📚 Полезные ссылки

| Ресурс | URL |
|--------|-----|
| Приложение | http://localhost:3000 |
| Swagger API | http://localhost:4000/api/docs |
| Backend | http://localhost:4000 |

---

## 🛠️ Частые команды

### Backend

```cmd
# Запуск
npm run start:dev

# Сборка
npm run build

# Применить миграции и сгенерировать Prisma Client
npx prisma migrate deploy
npx prisma generate

# Наполнить БД (seed)
npm run prisma:seed

# Сброс пароля администратора
npx ts-node scripts/reset-admin.ts

# Проверка БД
npx ts-node scripts/check-db.ts
```

### Frontend

```cmd
npm run dev
npm run build
```

---

## 🔧 Решение проблем

### Порт 4000 занят

```cmd
netstat -ano | findstr :4000
taskkill /PID <PID> /F
```

### Ошибка EPERM при `prisma generate` / миграции

Остановите запущенный backend (процесс `node`), затем повторите команду.

### Ошибки компиляции

```cmd
npm install
```

### Backend не запускается

1. Проверьте, что служба PostgreSQL запущена.
2. Проверьте `backend/.env` (`DATABASE_URL`, `JWT_SECRET`).
3. Проверьте `npx prisma migrate status`.

---

## 📖 Документация

| Документ | Описание |
|----------|----------|
| [STARTUP_GUIDE.md](docs/STARTUP_GUIDE.md) | Запуск и остановка системы, ярлыки, автозапуск |
| [WINDOWS_SETUP_GUIDE.md](docs/WINDOWS_SETUP_GUIDE.md) | Полное развёртывание на Windows |
| [ADMIN_PANEL_GUIDE.md](docs/ADMIN_PANEL_GUIDE.md) | Администрирование, роли, настройки блока |
| [PROJECT_REFACTORING.md](docs/PROJECT_REFACTORING.md) | Архитектура, модули, изменения |
| [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Актуальная схема БД |
| [DATABASE_MIGRATION.md](docs/DATABASE_MIGRATION.md) | Миграции и инициализация БД |
| [SWAGGER_GUIDE.md](docs/SWAGGER_GUIDE.md) | Работа со Swagger |
| [PASSWORD_CHANGE_GUIDE.md](docs/PASSWORD_CHANGE_GUIDE.md) | Смена пароля |

---

## ✅ Чек-лист запуска

- [ ] PostgreSQL запущен
- [ ] Backend запущен (порт 4000)
- [ ] Frontend запущен (порт 3000)
- [ ] Swagger открывается: http://localhost:4000/api/docs
- [ ] Приложение открывается: http://localhost:3000
- [ ] БД актуальна: `npx prisma migrate status` → `Database schema is up to date!`
