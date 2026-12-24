# 🚀 Инструкция по запуску Robotics ERP после перезагрузки ПК

**Версия:** 2.0  
**Дата:** 21.12.2026

---

## 📋 Быстрый старт (2 минуты)

Дважды кликните на файл `start-all.bat` в корне папки проекта.

Скрипт автоматически:
- проверит и при необходимости запустит службу PostgreSQL `postgresql-x64-17`;
- запустит Backend (окно `Robotics ERP - Backend`);
- запустит Frontend (окно `Robotics ERP - Frontend`);
- откроет браузер на http://localhost:3000.

> После обновления кода backend собирается автоматически (`npm run start:dev`). Если используется запуск собранного `node dist/main.js`, предварительно выполните `npm run build` в папке `backend`.

---

## 🎯 Подробная инструкция

### Шаг 1: Проверка PostgreSQL

PostgreSQL должен быть запущен как служба Windows `postgresql-x64-17`.

**Ручная проверка:** Win + R → `services.msc` → служба **postgresql-x64-17** → статус **Выполняется**.

Если служба остановлена: правой кнопкой → **Запустить**.

### Шаг 2: Запуск Backend

**Через скрипт:** дважды кликните `start-backend.bat`, дождитесь:

```
Application is running on: http://localhost:4000
Swagger documentation: http://localhost:4000/api/docs
```

**Вручную:**

```cmd
cd <путь к проекту>\backend
npm run start:dev
```

### Шаг 3: Запуск Frontend

**Через скрипт:** дважды кликните `start-frontend.bat`, дождитесь:

```
Local:   http://localhost:3000/
```

**Вручную (новое окно):**

```cmd
cd <путь к проекту>\frontend
npm run dev
```

### Шаг 4: Открытие приложения

1. Откройте браузер (Chrome, Edge, Firefox).
2. Перейдите: **http://localhost:3000**.
3. Войдите:
   - администратор: `admin@robotics-erp.com`;
   - менеджер по закупкам: `manager@robotics-erp.com`.
4. Пароли задаются при seed (`SEED_ADMIN_PASSWORD`, `SEED_MANAGER_PASSWORD`, `SEED_ADMIN_EMAIL`, `SEED_MANAGER_EMAIL`) или сбрасываются скриптом `reset-admin-password.bat` / `npx ts-node scripts/reset-admin.ts`.

---

## 🛑 Остановка системы

**Через скрипт:** дважды кликните `stop-all.bat` — окна Backend и Frontend будут закрыты.

**Вручную:** в окне Backend нажмите **Ctrl + C**, в окне Frontend нажмите **Ctrl + C**, закройте окна.

> `stop-all.bat` закрывает окна с заголовками `Robotics ERP - Backend` и `Robotics ERP - Frontend`. Если backend был запущен вручную в другом окне, остановите его там же или через `taskkill`.

---

## 📁 Скрипты в корне проекта

```
ERP-CRM-SRC-Demo/
├── start-all.bat            ← PostgreSQL + Backend + Frontend + браузер
├── start-backend.bat        ← только Backend
├── start-frontend.bat       ← только Frontend
├── stop-all.bat             ← остановка Backend и Frontend
├── create-admin.bat         ← создание администратора (scripts/create-admin.ts)
├── reset-admin-password.bat ← сброс пароля (scripts/reset-password.ts)
├── check-database.bat       ← проверка БД (scripts/check-db.ts)
├── backend/
├── frontend/
└── docs/
    └── STARTUP_GUIDE.md     ← эта инструкция
```

---

## 🔧 Создание ярлыков на рабочем столе

1. Правой кнопкой на рабочем столе → **Создать** → **Ярлык**.
2. В поле «Расположение» укажите полный путь к `start-all.bat` в текущей папке проекта, например:
   ```
   <путь к проекту>\start-all.bat
   ```
3. Нажмите **Далее**, введите имя **Запустить Robotics ERP**, нажмите **Готово**.
4. Аналогично создайте ярлык на `stop-all.bat` — **Остановить Robotics ERP**.

Путь к проекту можно узнать, открыв `start-all.bat` в Проводнике (адресная строка) или выполнив в PowerShell `pwd` из папки проекта.

### Изменение иконки ярлыка

Правой кнопкой на ярлыке → **Свойства** → **Сменить значок** → выберите иконку → **OK**.

---

## ⚙️ Автозапуск при загрузке Windows (опционально)

1. Создайте ярлык для `start-all.bat` (см. выше).
2. Нажмите **Win + R**, введите `shell:startup`, нажмите **Enter**.
3. Скопируйте ярлык в открывшуюся папку.

**Отключение:** Win + R → `shell:startup` → удалите ярлык.

---

## 🆘 Решение проблем

### PostgreSQL не запускается

services.msc → **postgresql-x64-17** → правой кнопкой → **Свойства** → тип запуска **Автоматически** → **Запустить**.

### Порт 4000 или 3000 уже используется

```cmd
netstat -ano | findstr :4000
taskkill /PID <PID> /F
```

### `npm` не найден

Используйте **Node.js command prompt** или перезагрузите компьютер после установки Node.js.

### После обновления кода backend не принимает новые запросы

Остановите старый процесс на порту 4000 и запустите backend заново (`npm run start:dev`). Для запуска `node dist/main.js` сначала выполните `npm run build`.

### Браузер не открылся автоматически

Откройте вручную: **http://localhost:3000**.

---

## 📊 Проверка работы системы

| Компонент | Проверка |
|-----------|----------|
| Backend | http://localhost:4000/api/docs — должна открыться документация Swagger |
| Frontend | http://localhost:3000 — страница входа, вход выполнен |
| PostgreSQL | pgAdmin 4 → база `robot_erp_db` |
| Миграции | в `backend`: `npx prisma migrate status` → `Database schema is up to date!` |

---

## 🎯 Ежедневный рабочий процесс

**Утро:** включите ПК → `start-all.bat` (или ярлык) → войдите в систему.  
**Вечер:** `stop-all.bat` (или ярлык) либо закройте окна Backend/Frontend.

---

**Версия документа:** 2.0  
**Дата обновления:** 21.12.2026
