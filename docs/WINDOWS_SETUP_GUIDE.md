# 🚀 Инструкция по развертыванию Robotics ERP на Windows

**Версия документа:** 2.1  
**Обновлено:** 21.12.2026 — актуализированы миграции Prisma, состав таблиц БД, seed и запуск проекта  
**Аутентификация:** email/password (JWT)  
**Системные требования:** Windows 10/11

---

## 📋 Необходимое программное обеспечение

| Программное обеспечение | Версия | Назначение |
|------------------------|--------|-----------|
| Node.js | 22.x LTS или 26.x | Среда выполнения JavaScript |
| PostgreSQL | 17.x | Система управления базами данных |
| Git | Любая актуальная | Система контроля версий |
| GitHub Desktop | Любая актуальная | Графический интерфейс для Git |
| VS Code | Любая актуальная | Редактор кода |

---

## ✅ ШАГ 1: Установка и проверка Node.js

### 1.1 Установка Node.js

1. Откройте браузер
2. Перейдите на сайт: https://nodejs.org/
3. Скачайте версию **LTS** (рекомендуется 22.x) или 26.x
4. Запустите установщик
5. Следуйте инструкциям установщика (оставьте настройки по умолчанию)
6. Перезагрузите компьютер после установки

### 1.2 Проверка установки Node.js

1. Нажмите **Пуск**
2. Найдите **Node.js command prompt**
3. Запустите приложение
4. Введите команду:

```cmd
node --version
```

**Ожидаемый результат:** `v22.x.x` или `v26.x.x`

5. Введите команду:

```cmd
npm --version
```

**Ожидаемый результат:** `10.x.x` или `11.x.x`

---

## 🗄️ ШАГ 2: Установка и настройка PostgreSQL

### 2.1 Скачивание установщика PostgreSQL

1. Откройте браузер
2. Перейдите по ссылке: https://get.enterprisedb.com/postgresql/postgresql-17.12-1-windows-x64.exe
3. Дождитесь завершения скачивания файла `postgresql-17.x-windows-x64.exe`

### 2.2 Установка PostgreSQL

1. Найдите скачанный файл в папке **Загрузки**
2. Дважды кликните по файлу для запуска установщика
3. Если появится окно "Контроль учетных записей", нажмите **Да**

**Экран 1: Welcome**
- Нажмите кнопку **Next**

**Экран 2: Installation Directory**
- Оставьте путь по умолчанию: `C:\Program Files\PostgreSQL\17`
- Нажмите кнопку **Next**

**Экран 3: Select Components**

Убедитесь, что отмечены следующие компоненты:
- ✅ PostgreSQL Server
- ✅ pgAdmin 4
- ✅ Command Line Tools
- ❌ Stack Builder (снимите галочку)

- Нажмите кнопку **Next**

**Экран 4: Data Directory**
- Оставьте путь по умолчанию
- Нажмите кнопку **Next**

**Экран 5: Password**

Введите пароль для суперпользователя `postgres`:
- **Password:** введите пароль (запомните его!)
- **Retype password:** повторите пароль

**ВАЖНО:** Запишите пароль в надежное место. Пароль не должен содержать спецсимволов (@, #, !, ?) или используйте простые буквы и цифры.

- Нажмите кнопку **Next**

**Экран 6: Port**
- Оставьте порт по умолчанию: `5432`
- Нажмите кнопку **Next**

**Экран 7: Advanced Options**
- **Locale:** оставьте `[Default locale]`
- Нажмите кнопку **Next**

**Экран 8: Pre-Installation Summary**
- Проверьте настройки
- Нажмите кнопку **Next**

**Экран 9: Installation**
- Дождитесь завершения установки (5-10 минут)
- Снимите галочку "Launch Stack Builder at exit?"
- Нажмите кнопку **Finish**

### 2.3 Подключение к серверу PostgreSQL через pgAdmin

1. Нажмите **Пуск**
2. Найдите приложение **pgAdmin 4**
3. Запустите приложение
4. При первом запуске установите мастер-пароль для pgAdmin (любой пароль, запомните его)
5. Дождитесь открытия pgAdmin в браузере

**Подключение к серверу:**

1. В дереве слева найдите **Servers**
2. Кликните на **Servers**
3. В появившемся окне "Connect to server" введите пароль суперпользователя `postgres` (из шага 2.2, экран 5)
4. Установите флажок **Save password**
5. Нажмите кнопку **OK**

**Ожидаемый результат:** Сервер PostgreSQL 17 развернется в дереве слева.

### 2.4 Создание пользователя `robot_erp`

1. В дереве слева раскройте: **Servers** → **PostgreSQL 17**
2. Найдите узел **Login/Group Roles**
3. Кликните правой кнопкой мыши на **Login/Group Roles**
4. Выберите **Create** → **Login/Group Role**

**Вкладка General:**
- **Name:** введите `robot_erp`

**Вкладка Definition:**
- **Password:** введите пароль для пользователя robot_erp (запомните его!)
- **Account expires:** оставьте `No expiry`
- **Connection limit:** оставьте `-1`

**Вкладка Privileges:**
- Установите флажок **Can login?**
- Установите флажок **Superuser?**

- Нажмите кнопку **Save**

### 2.5 Создание базы данных `robot_erp_db`

1. В дереве слева найдите узел **Databases**
2. Кликните правой кнопкой мыши на **Databases**
3. Выберите **Create** → **Database**

**Вкладка General:**
- **Database:** введите `robot_erp_db`
- **Owner:** выберите `robot_erp` из выпадающего списка

- Нажмите кнопку **Save**

### 2.6 Проверка создания базы данных

1. В дереве слева раскройте: **Databases**
2. Убедитесь, что база данных **robot_erp_db** отображается в списке

---

## 📥 ШАГ 3: Клонирование проекта из GitHub

### 3.1 Установка GitHub Desktop

1. Откройте браузер
2. Перейдите на сайт: https://desktop.github.com/
3. Нажмите кнопку **Download for Windows**
4. Запустите скачанный установщик
5. Следуйте инструкциям установщика
6. После установки запустите GitHub Desktop
7. Войдите в свой GitHub аккаунт
8. Разрешите доступ к вашим репозиториям

### 3.2 Клонирование репозитория

1. В GitHub Desktop нажмите меню **File**
2. Выберите **Clone repository**
3. Перейдите на вкладку **GitHub.com**
4. В списке репозиториев найдите: `vivanchichenko15-sudo/ERP-CRM-SRC-Demo`
5. В поле **Local path** укажите путь для сохранения проекта:
   - Например: `C:\Users\ВашеИмя\Documents\GitHub`
   - GitHub Desktop создаст папку `ERP-CRM-SRC-Demo` автоматически
6. Нажмите кнопку **Clone**
7. Дождитесь завершения клонирования (1-2 минуты)

### 3.3 Проверка клонирования

1. Откройте Проводник Windows
2. Перейдите по пути, указанному в шаге 3.2
3. Убедитесь, что папка `ERP-CRM-SRC-Demo` создана
4. Внутри папки должны быть следующие файлы и папки:
   - `backend/`
   - `frontend/`
   - `prisma/`
   - `docs/`
   - `README.md`

---

## 💻 ШАГ 4: Открытие проекта в VS Code

### 4.1 Установка VS Code

1. Откройте браузер
2. Перейдите на сайт: https://code.visualstudio.com/
3. Нажмите кнопку **Download for Windows**
4. Запустите скачанный установщик
5. Следуйте инструкциям установщика (рекомендуется установить все дополнительные опции)

### 4.2 Открытие проекта

1. Запустите VS Code
2. В меню выберите **File** → **Open Folder**
3. Перейдите по пути: `C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo`
4. Выберите папку `ERP-CRM-SRC-Demo`
5. Нажмите кнопку **Выбор папки**
6. Если появится вопрос "Do you trust the authors of the files in this folder?", нажмите **Yes, I trust the authors**

---

## 🔧 ШАГ 5: Настройка файлов конфигурации .env

### 5.1 Создание файла .env для backend

1. В VS Code в дереве файлов слева найдите папку **backend**
2. Найдите файл `.env.example`
3. Кликните правой кнопкой мыши на `.env.example`
4. Выберите **Copy**
5. Кликните правой кнопкой мыши на папку **backend**
6. Выберите **Paste**
7. Переименуйте скопированный файл из `.env.example copy` в `.env`

### 5.2 Редактирование файла backend/.env

1. Откройте файл `backend/.env` в VS Code
2. Найдите строку `DATABASE_URL`
3. Замените `robot_erp_password` на пароль пользователя `robot_erp` (из шага 2.4)

**Пример корректной строки:**

```env
DATABASE_URL="postgresql://robot_erp:ваш_пароль@localhost:5432/robot_erp_db"
```

**Полный пример файла backend/.env:**

```env
# Database
DATABASE_URL="postgresql://robot_erp:robot123@localhost:5432/robot_erp_db"

# JWT Secret (можно оставить без изменений)
JWT_SECRET="my-super-secret-jwt-key-for-robotics-erp-2026-abcdef123456"

# Frontend URL
FRONTEND_URL=http://localhost:3000
```

4. Сохраните файл (Ctrl+S)

**ВАЖНО:** Если пароль содержит спецсимволы (@, #, !, ?), замените их:
- `@` → `%40`
- `#` → `%23`
- `!` → `%21`
- `?` → `%3F`

### 5.3 Создание файла .env для frontend

1. В VS Code в дереве файлов найдите папку **frontend**
2. Кликните правой кнопкой мыши на папку **frontend**
3. Выберите **New File**
4. Введите имя файла: `.env` (с точкой в начале)
5. Нажмите **Enter**
6. Откройте файл `.env` и добавьте содержимое:

```env
VITE_API_URL=http://localhost:4000
```

7. Сохраните файл (Ctrl+S)

---

## 📦 ШАГ 6: Установка зависимостей проекта

### 6.1 Открытие терминала в VS Code

1. В VS Code нажмите меню **Terminal**
2. Выберите **New Terminal** (или нажмите Ctrl+`)
3. Убедитесь, что в терминале отображается путь к папке проекта

### 6.2 Установка зависимостей backend

1. В терминале введите команду:

```cmd
cd backend
```

2. Нажмите **Enter**
3. Введите команду:

```cmd
npm install
```

4. Нажмите **Enter**
5. Дождитесь завершения установки (5-10 минут)
6. Убедитесь, что в конце появилось сообщение: `added XXX packages`

### 6.3 Установка зависимостей frontend

1. Откройте **новый терминал**: меню **Terminal** → **New Terminal**
2. В новом терминале введите команду:

```cmd
cd frontend
```

3. Нажмите **Enter**
4. Введите команду:

```cmd
npm install
```

5. Нажмите **Enter**
6. Дождитесь завершения установки (3-5 минут)
7. Убедитесь, что в конце появилось сообщение: `added XXX packages`

---

## 🗃️ ШАГ 7: Инициализация базы данных

### 7.1 Генерация Prisma Client

**ВАЖНО:** Файл `schema.prisma` и каталог `migrations` находятся в `backend/prisma/`. Команды `prisma` выполняются из папки `backend`.

1. В терминале VS Code убедитесь, что вы находитесь в папке `backend`
2. Введите команду:

```cmd
npx prisma generate
```

3. Нажмите **Enter**
4. Дождитесь сообщения: `✔ Generated Prisma Client`

### 7.2 Создание таблиц в базе данных

Применяются все готовые миграции из `backend/prisma/migrations`:

```cmd
npx prisma migrate deploy
```

Дождитесь сообщения об успешном применении миграций. Проверить состояние можно командой `npx prisma migrate status` — должно быть `Database schema is up to date!`.

### 7.3 Проверка создания таблиц в pgAdmin

1. Откройте **pgAdmin 4**
2. В дереве слева раскройте: **Servers** → **PostgreSQL 17** → **Databases** → **robot_erp_db** → **Schemas** → **public** → **Tables**
3. Убедитесь, что созданы следующие таблицы (36 прикладных + `_prisma_migrations`):
   - projects, model_generations, models, model_instances, nodes, subnodes, items, item_revisions
   - agents, suppliers, waves, model_item_exclusions, model_spec_snapshots, model_spec_imports, spec_change_reviews
   - part_lists, part_list_lines, quote_requests, quote_request_recipients, quotations, quotation_items, procurement_decisions
   - purchase_orders, purchase_order_items, purchase_order_status_history, procurement_files
   - delivery_batches, batch_items, agent_batches, agent_batch_orders, agent_batch_items
   - users, notifications, app_settings, change_log, document_versions
   - _prisma_migrations

> Состав таблиц и полей описан в `docs/DATABASE_SCHEMA.md`.

---

## 🏃 ШАГ 8: Запуск приложения

### 8.1 Запуск backend

1. Откройте **Node.js command prompt** (через меню Пуск)
2. Перейдите в папку backend:

```cmd
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\backend
```

3. Нажмите **Enter**
4. Введите команду запуска:

```cmd
npm run start:dev
```

5. Нажмите **Enter**
6. Дождитесь появления сообщений:

```
🚀 Application is running on: http://localhost:4000
📚 Swagger documentation: http://localhost:4000/api/docs
```

**ВАЖНО:** Не закрывайте это окно. Backend должен работать постоянно.

### 8.2 Запуск frontend

1. Откройте **НОВОЕ окно Node.js command prompt** (через меню Пуск)
2. Перейдите в папку frontend:

```cmd
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\frontend
```

3. Нажмите **Enter**
4. Введите команду запуска:

```cmd
npm run dev
```

5. Нажмите **Enter**
6. Дождитесь появления сообщений:

```
VITE v5.x.x  ready in xxx ms

➜  Local:   http://localhost:3000/
```

**ВАЖНО:** Не закрывайте это окно. Frontend должен работать постоянно.

### 8.3 Проверка работы приложения

1. Откройте браузер (Chrome, Edge или Firefox)
2. В адресной строке введите: `http://localhost:3000`
3. Нажмите **Enter**
4. Убедитесь, что отображается страница входа с формой

---

## 🔐 ШАГ 9: Регистрация и первый вход

### 9.1 Создание тестовых пользователей (рекомендуется)

Для быстрого начала работы выполните seed-скрипт, который создаст тестовых пользователей:

1. Откройте **Node.js command prompt**
2. Перейдите в папку backend:

```cmd
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\backend
```

3. Выполните команду:

```cmd
npm run prisma:seed
```

4. Дождитесь сообщения об успешном создании пользователей

**Созданные пользователи:**

**Администратор:**
- Email: `admin@robotics-erp.com` (или значение `SEED_ADMIN_EMAIL`)
- Пароль: из `SEED_ADMIN_PASSWORD` либо сгенерированный и показанный в консоли один раз
- Роль: администратор системы

**Менеджер по закупкам:**
- Email: `manager@robotics-erp.com` (или значение `SEED_MANAGER_EMAIL`)
- Пароль: из `SEED_MANAGER_PASSWORD` либо сгенерированный и показанный в консоли один раз
- Роль: менеджер по закупкам

**Демо-проект:** `AR4.1` с моделью `AR4.1-M1`.

**⚠️ ВАЖНО:** После первого входа рекомендуется сменить пароль! См. документ `docs/PASSWORD_CHANGE_GUIDE.md`

### 9.2 Вход в систему

1. Откройте браузер
2. Перейдите: **http://localhost:3000**
3. Введите email одного из созданных пользователей:
   - `admin@robotics-erp.com` (администратор)
   - или `manager@robotics-erp.com` (менеджер)
4. Введите соответствующий пароль:
   - `<пароль администратора>` или `<пароль менеджера>`
5. Нажмите кнопку **"Войти"**
6. Убедитесь, что вы вошли в систему и видите главную страницу

**⚠️ Безопасность:** Пароли передаются по сети в зашифрованном виде. Для production обязательно используйте HTTPS!

### 9.3 Регистрация нового пользователя (альтернатива)

Если вы хотите создать своего пользователя:

1. В браузере перейдите: **http://localhost:3000**
2. Нажмите ссылку **"Нет аккаунта? Зарегистрироваться"**
3. Заполните форму регистрации:
   - **Имя:** введите ваше имя
   - **Фамилия:** введите вашу фамилию
   - **Email:** введите ваш email (например: test@example.com)
   - **Пароль:** введите пароль (минимум 12 символов, заглавные и строчные буквы, цифра, спецсимвол)
4. Нажмите кнопку **"Зарегистрироваться"**
5. Убедитесь, что появилось сообщение: "Пользователь зарегистрирован. Ожидайте подтверждения администратором."

### 9.4 Подтверждение пользователя через pgAdmin

**ВНИМАНИЕ:** Этот шаг нужен только если вы зарегистрировали нового пользователя (пункт 9.3). Если вы использовали seed-скрипт (пункт 9.1), пользователи уже подтверждены.

1. Откройте **pgAdmin 4**
2. В дереве слева раскройте: **Servers** → **PostgreSQL 17** → **Databases** → **robot_erp_db** → **Schemas** → **public** → **Tables**
3. Кликните правой кнопкой мыши на таблицу **users**
4. Выберите **View/Edit Data** → **All Rows**
5. В открывшейся таблице найдите вашего пользователя (по email)
6. Найдите колонку **is_approved**
7. Измените значение с `false` на `true`
8. **ВАЖНО:** Нажмите кнопку **"Save Data Changes"** (иконка дискеты 💾) в верхней панели или **Ctrl+S**

⚠️ **Без сохранения изменений пользователь не будет подтвержден!**

**Альтернативный способ через SQL:**

1. В pgAdmin кликните правой кнопкой мыши на **robot_erp_db**
2. Выберите **Query Tool**
3. Введите SQL запрос:

```sql
UPDATE users SET is_approved = true WHERE email = 'ваш-email@example.com';
```

4. Нажмите кнопку **Execute** (или F5)

---

## 📊 ШАГ 10: Проверка работы системы

### 10.1 Проверка Swagger API

1. Откройте браузер
2. В адресной строке введите: `http://localhost:4000/api/docs`
3. Нажмите **Enter**
4. Убедитесь, что отображается документация API
5. Для проверки выполните тестовый запрос:
   - Нажмите на **POST /api/auth/login**
   - Нажмите кнопку **Try it out**
   - Введите email и пароль
   - Нажмите кнопку **Execute**
   - Убедитесь, что возвращается токен

### 10.2 Проверка Prisma Studio

1. Откройте **Node.js command prompt**
2. Перейдите в папку backend:

```cmd
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\backend
```

3. Введите команду:

```cmd
npx prisma studio
```

4. Нажмите **Enter**
5. Дождитесь открытия веб-интерфейса: `http://localhost:5555`
6. Убедитесь, что отображаются таблицы базы данных

---

## 🔄 ШАГ 11: Синхронизация с GitHub

### 11.1 Получение обновлений кода

Когда разработчик обновляет код в среде разработки:

1. Разработчик нажимает кнопку **Опубликовать на GitHub**
2. Откройте **GitHub Desktop**
3. Выберите репозиторий **ERP-CRM-SRC-Demo**
4. Нажмите кнопку **Pull origin** (синяя кнопка в верхней панели)
5. Дождитесь завершения синхронизации

### 11.2 Установка новых зависимостей

Если после синхронизации появились новые зависимости:

1. Откройте **Node.js command prompt**
2. Перейдите в папку backend:

```cmd
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\backend
```

3. Введите команду:

```cmd
npm install
```

4. Перейдите в папку frontend:

```cmd
cd ..\frontend
```

5. Введите команду:

```cmd
npm install
```

6. Перезапустите backend и frontend (см. ШАГ 8)

---

## 🛠️ Решение типичных проблем

### Проблема 1: Команда "npm" не распознается

**Симптом:** При вводе `npm --version` появляется ошибка "не является внутренней или внешней командой"

**Решение:**
1. Используйте **Node.js command prompt** вместо PowerShell
2. Перезагрузите компьютер после установки Node.js
3. Проверьте установку: `node --version`

### Проблема 2: Ошибка подключения к базе данных (P1000)

**Симптом:** При запуске backend появляется ошибка "Authentication failed"

**Решение:**
1. Откройте файл `backend/.env`
2. Проверьте строку `DATABASE_URL`
3. Убедитесь, что пароль совпадает с паролем пользователя `robot_erp` из шага 2.4
4. Убедитесь, что PostgreSQL запущен:
   - Нажмите **Win + R**
   - Введите: `services.msc`
   - Найдите службу: **postgresql-x64-17**
   - Статус должен быть: **Выполняется**

### Проблема 3: Порт 4000 уже используется

**Симптом:** При запуске backend появляется ошибка "Port 4000 already in use"

**Решение:**
1. Откройте файл `backend/.env`
2. Измените порт:

```env
PORT=4001
```

3. Сохраните файл
4. Перезапустите backend

### Проблема 4: Не удается войти в систему

**Симптом:** После ввода email и пароля появляется ошибка "Неверный email или пароль" или "Ваш аккаунт не подтвержден"

**Решение:**
1. Убедитесь, что пользователь подтвержден:
   - Откройте pgAdmin
   - Раскройте таблицу **users**
   - Проверьте колонку `is_approved` (должно быть `true`)
2. Проверьте правильность email и пароля (учитывайте регистр)
3. Убедитесь, что используете тот же email, что и при регистрации

### Проблема 5: Долгая установка зависимостей

**Симптом:** Команда `npm install` выполняется более 10 минут

**Решение:**
1. Первая установка может занять 5-10 минут (это нормально)
2. Если установка зависла:
   - Нажмите **Ctrl+C** для прерывания
   - Повторите команду `npm install`
3. Проверьте интернет-соединение

---

## 📝 Ежедневная работа с системой

### Запуск приложения

**Выполняйте эти действия каждый раз при начале работы:**

1. Откройте **Node.js command prompt**
2. Запустите backend:

```cmd
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\backend
npm run start:dev
```

3. Откройте **НОВОЕ окно Node.js command prompt**
4. Запустите frontend:

```cmd
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\frontend
npm run dev
```

5. Откройте браузер: `http://localhost:3000`

### Остановка приложения

1. В окне Node.js command prompt нажмите **Ctrl+C**
2. Повторите для второго окна

### Обновление кода из GitHub

**Когда разработчик обновляет код:**

1. Откройте **GitHub Desktop**
2. Нажмите кнопку **Pull origin**
3. Если появились новые зависимости, выполните:

```cmd
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\backend
npm install

cd ..\frontend
npm install
```

4. Перезапустите backend и frontend

---

## 🎯 Быстрый старт (шпаргалка)

### Первый запуск (полная последовательность команд):

```cmd
# 1. Клонировать репозиторий через GitHub Desktop (см. ШАГ 3)

# 2. Установить зависимости backend
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\backend
npm install

# 3. Установить зависимости frontend (в новом окне)
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\frontend
npm install

# 4. Настроить файлы .env (см. ШАГ 5)

# 5. Инициализировать базу данных
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\backend
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed

# 6. Запустить backend
npm run start:dev

# 7. Запустить frontend (в НОВОМ окне Node.js command prompt)
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\frontend
npm run dev
```

### Ежедневный запуск:

```cmd
# Окно 1: Backend
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\backend
npm run start:dev

# Окно 2: Frontend (откройте НОВОЕ окно Node.js command prompt)
cd C:\Users\ВашеИмя\Documents\GitHub\ERP-CRM-SRC-Demo\frontend
npm run dev
```

---

## 🔐 Безопасность системы

### Реализованные меры безопасности

**Аутентификация:**
- ✅ JWT токены с сроком действия 7 дней
- ✅ Хэширование паролей bcrypt (12 раундов)
- ✅ Валидация сложности паролей (минимум 12 символов)
- ✅ Rate limiting на endpoints аутентификации

**Защита от атак:**
- ✅ Helmet.js для безопасных HTTP заголовков
- ✅ CORS настройка (только разрешенные домены)
- ✅ Rate limiting (100 запросов в минуту)
- ✅ Защита от XSS, CSRF, SQL Injection
- ✅ Логирование всех попыток входа

**Безопасность данных:**
- ✅ Пароли никогда не хранятся в открытом виде
- ✅ JWT секреты хранятся в `.env` файле
- ✅ Персональные данные защищены ролями

### Смена пароля

**После первого входа рекомендуется сменить пароль!**

**Способ 1: Через API**
```bash
curl -X POST http://localhost:4000/api/auth/change-password \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "currentPassword": "<пароль администратора>",
    "newPassword": "YourNewPassword@2026!"
  }'
```

**Способ 2: Через скрипт**
```bash
cd backend
# Отредактируйте backend/prisma/change-password.ts
npx ts-node prisma/change-password.ts
```

**Подробная инструкция:** см. `docs/PASSWORD_CHANGE_GUIDE.md`

### Требования к паролям

- ✅ Минимум 12 символов
- ✅ Хотя бы одна заглавная буква (A-Z)
- ✅ Хотя бы одна строчная буква (a-z)
- ✅ Хотя бы одна цифра (0-9)
- ✅ Хотя бы один спецсимвол (!@#$%^&*()_+-=)
- ❌ Не должен быть распространенным паролем

**Примеры надежных паролей:**
- `R0b0t!cs_Erp_2026_Secure`
- `MyStr0ng!Password#99`
- `Admin@Secure#Pass2026!`

**Политика безопасности:** см. `docs/SECURITY_POLICY.md`

---

## 📚 Полезные ссылки

### Официальные сайты:
- **Node.js:** https://nodejs.org/
- **PostgreSQL:** https://www.postgresql.org/download/windows/
- **Git:** https://git-scm.com/download/win
- **GitHub Desktop:** https://desktop.github.com/
- **VS Code:** https://code.visualstudio.com/

### Документация технологий:
- **Prisma:** https://www.prisma.io/docs
- **NestJS:** https://docs.nestjs.com
- **React:** https://react.dev
- **Tailwind CSS:** https://tailwindcss.com

### Внутренняя документация проекта:
- **Схема базы данных:** docs/DATABASE_SCHEMA.md
- **Безопасность PostgreSQL:** docs/POSTGRESQL_SECURITY_GUIDE.md
- **План разработки MVP:** docs/MVP_PLAN.md
- **Политика безопасности:** docs/SECURITY_POLICY.md
- **Смена пароля:** docs/PASSWORD_CHANGE_GUIDE.md

---

## ✅ Чек-лист успешной установки

Перед началом работы убедитесь, что выполнены все шаги:

- [ ] Node.js установлен (проверка: `node --version`)
- [ ] PostgreSQL 17 установлен и запущен
- [ ] pgAdmin 4 работает
- [ ] Создан пользователь `robot_erp` в PostgreSQL
- [ ] Создана база данных `robot_erp_db`
- [ ] GitHub Desktop установлен
- [ ] Проект клонирован из GitHub
- [ ] VS Code установлен
- [ ] Проект открыт в VS Code
- [ ] Файл `backend/.env` создан и настроен
- [ ] Файл `frontend/.env` создан
- [ ] Зависимости backend установлены (`npm install` в папке backend)
- [ ] Зависимости frontend установлены (`npm install` в папке frontend)
- [ ] Prisma Client сгенерирован (`npx prisma generate`)
- [ ] Таблицы созданы в базе данных (`npx prisma migrate deploy`)
- [ ] Backend запущен на http://localhost:4000
- [ ] Frontend запущен на http://localhost:3000
- [ ] Пользователь зарегистрирован
- [ ] Пользователь подтвержден (is_approved = true)
- [ ] Вход в систему выполнен успешно

---

## 🆘 Получение помощи

Если возникли проблемы:

1. Проверьте раздел "Решение типичных проблем" выше
2. Перезагрузите компьютер
3. Проверьте логи в консоли Node.js command prompt
4. Сделайте скриншот ошибки
5. Обратитесь к разработчику с описанием проблемы

---

**Версия документа:** 2.0  
**Дата обновления:** Декабрь 2026  
**Статус:** Актуально для MVP
- **VS Code:** https://code.visualstudio.com/
- **Prisma Docs:** https://www.prisma.io/docs
- **NestJS Docs:** https://docs.nestjs.com
- **React Docs:** https://react.dev

---

## 🆘 Нужна помощь?

Если что-то не работает:

1. Проверьте, что все шаги выполнены по порядку
2. Перезагрузите компьютер
3. Проверьте логи в консоли Node.js Command Prompt
4. Напишите мне в чат с описанием проблемы и скриншотом ошибки

---

**Удачи в разработке! 🚀**
