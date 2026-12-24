# 📚 Вводная инструкция по Swagger API

**Обновлено:** 21.12.2026

## 🤔 Что такое Swagger?

**Swagger** - это инструмент для документации и тестирования API (Application Programming Interface).

**Простыми словами:**
- Это веб-страница, где показано **все, что умеет ваш backend**
- Список всех функций системы (API endpoints)
- Можно **тестировать функции прямо в браузере** без написания кода
- Автоматическая документация

**Зачем нужен Swagger:**
- ✅ Видеть все доступные функции системы
- ✅ Тестировать API без frontend
- ✅ Документация для разработчиков
- ✅ Проверка работы backend
- ✅ Отладка проблем

---

## 🌐 Как открыть Swagger

### Шаг 1: Убедитесь, что backend запущен

В Node.js Command Prompt должно быть сообщение:

```
🚀 Application is running on: http://localhost:4000
📚 Swagger documentation: http://localhost:4000/api/docs
```

### Шаг 2: Откройте браузер

Перейдите по адресу:

```
http://localhost:4000/api/docs
```

### Шаг 3: Вы увидите страницу Swagger UI

Страница содержит:
- Заголовок: **Robotics ERP API**
- Описание: "API для системы управления закупками и производством роботов"
- Версия: 1.0
- Список разделов (контроллеров)

---

## 📋 Структура Swagger UI

> Актуальный список маршрутов всегда доступен в самом Swagger по адресу http://localhost:4000/api/docs.  
> Все маршруты имеют префикс `/api`.

### Разделы API

#### 🔐 **auth** — Аутентификация
- `POST /api/auth/register` — Регистрация (роль `procurement_specialist`, `isApproved = false`)
- `POST /api/auth/login` — Вход, получение JWT
- `POST /api/auth/change-password` — Смена пароля
- `GET /api/auth/me` — Текущий пользователь

#### 👥 **users** — Пользователи
- `GET /api/users`, `GET /api/users/statistics`, `GET /api/users/{id}`
- `POST /api/users`, `PUT /api/users/{id}`, `DELETE /api/users/{id}`
- `PATCH /api/users/{id}/approve`, `reject`, `deactivate`, `activate`
- `POST /api/users/{id}/reset-password`

#### 🎭 **roles** — Роли
- `GET /api/roles`, `GET /api/roles/permissions`, `GET /api/roles/matrix`, `GET /api/roles/{id}`

#### 🏗️ **projects / model-generations / models / nodes / subnodes / items** — Структура продукта
- `GET/POST/PUT/DELETE /api/projects`, `GET /api/projects/{id}` — проект (в карточке возвращаются `modelGenerations` и `models`)
- `GET/POST/PUT/DELETE /api/model-generations` — модели (поколения) проекта: `code` — цифровой код (например, `4`), `projectId` в query/теле
- `GET/POST/PUT/DELETE /api/models` — версии модели (`generationId` + цифровой `code`, например `1`); `GET /api/models` поддерживает фильтры `projectId` и `generationId`, в ответе есть `fullCode` (например, `AR4.1`)
- `GET/POST /api/models/{id}/instances` — экземпляры версии: авто-номер (`001`…`999`, далее `1000`), необязательное название `name` (до 200 символов), авто-серийный номер (`AR4.1-001`), статусы `planned`, `in_production`, `assembled`, `in_operation`, `decommissioned`
- `POST /api/models/{id}/instances/bulk` — массовое создание экземпляров (`{ "count": N }`)
- `PUT/DELETE /api/model-instances/{id}` — редактирование/удаление экземпляра (номер, название, серийный номер вручную, статус, примечание)
- `GET/POST/PUT/DELETE /api/nodes`, `/api/subnodes`, `/api/items` (и `GET /:id`)

#### 🚚 **suppliers / agents** — Справочники
- `GET/POST/PUT/DELETE /api/suppliers`, `/api/agents` (и `GET /:id`)

#### 🌊 **waves** — Волны закупок
- `GET/POST/PUT/DELETE /api/waves` (и `GET /:id`); регулярная волна закупает партию экземпляров версии, `instancesCount` синхронизируется с `model_instances` (недостающие экземпляры создаются автоматически, лишние при уменьшении отвязываются); в ответе есть `instances`

#### 🛒 **procurement** — Part List, рассылки, файлы, курсы
- `GET/POST /api/part-lists`, `GET/PUT/DELETE /api/part-lists/{id}`
- `POST /api/part-lists/{id}/lines`, `PUT/DELETE /api/part-lists/{id}/lines/{lineId}`
- `POST /api/part-lists/{id}/select-quotation`, `POST /api/part-lists/{id}/create-orders`
- `GET /api/part-lists/{id}/export` — экспорт Part List в XLSX
- `POST /api/part-lists/{id}/files` — вложить файл Part List
- `POST /api/part-lists/{id}/quote-requests`, `PUT/DELETE /api/quote-requests/{id}`
- `PATCH /api/quote-requests/recipients/{recipientId}` — статус получателя
- `POST /api/quote-requests/{id}/generate-document` — сформировать документ рассылки
- `GET /api/quote-requests/{id}/document-versions` — версии документа для просмотра/сравнения
- `POST /api/quote-requests/{id}/files` — файл рассылки
- `POST /api/quotations/preview-file` — предпросмотр/сопоставление файла КП
- `POST /api/quotations/{id}/import-items` — импорт позиций КП
- `POST /api/quotations/{id}/files` — файл КП
- `GET /api/procurement/files/{id}/download` — скачать файл
- `DELETE /api/procurement/files/{id}` — удалить файл
- `GET /api/currencies/rates`, `PUT /api/currencies/rates`, `POST /api/currencies/rates/refresh`

#### 🎯 **coverage** — Покрытие спецификации версии
- `GET /api/models/{modelId}/coverage` — покрытие спецификации версии: позиции, требуемое (по фактически заведённым экземплярам) / заказанное количество, статусы, расхождения
- `PUT /api/models/{modelId}/coverage/exclusions` — пометить позицию версии «не закупать» (с причиной; применяется ко всем одинаковым элементам)
- `DELETE /api/models/{modelId}/coverage/exclusions/{id}` — снять исключение

#### 💰 **quotations** — Коммерческие предложения
- `GET/POST /api/quotations`, `GET/PUT/DELETE /api/quotations/{id}`

#### 📦 **purchase-orders** — Заказы на закупку
- `GET/POST /api/purchase-orders`, `GET/PUT/DELETE /api/purchase-orders/{id}`
- `GET/PUT /api/purchase-orders/table-columns` — видимость столбцов для текущего пользователя/роли

#### 🚛 **delivery-batches** — Поставки
- CRUD по `/api/delivery-batches` (поставки и позиции поставок)

#### 🔔 **notifications** — Уведомления
- Маршруты чтения/обновления уведомлений пользователя

#### ⚙️ **settings** — Настройки
- `GET /api/settings/{key}`, `PUT /api/settings/{key}` (`settings.read` / `settings.update`)

#### 📥 **import** — Импорт NX
- `POST /api/import/nx/{projectId}` — импорт `.xlsx`/`.csv` (поддерживается `modelId` для версии модели)

---

## 🎮 Как пользоваться Swagger

### 1. Раскройте раздел

Кликните на раздел (например, **auth**), чтобы увидеть список endpoints.

### 2. Выберите endpoint

Кликните на конкретный endpoint (например, `POST /api/auth/login`).

### 3. Нажмите "Try it out"

Справа появится кнопка **"Try it out"** - нажмите её.

### 4. Заполните параметры

Появится форма для ввода данных.

### 5. Нажмите "Execute"

Нажмите кнопку **"Execute"** внизу.

### 6. Посмотрите результат

Внизу появится:
- **Curl command** - команда для выполнения в терминале
- **Request URL** - полный URL запроса
- **Server response** - ответ от сервера
  - **Code** - HTTP код (200, 400, 401, 500 и т.д.)
  - **Details** - тело ответа (JSON)

---

## 🔬 Примеры использования

### Пример 1: Вход в систему

**Цель:** Получить токен для авторизации

**Шаги:**

1. Раскройте раздел **auth**
2. Кликните на `POST /api/auth/login`
3. Нажмите **Try it out**
4. Заполните поля:

```json
{
  "email": "admin@robotics-erp.com",
  "password": "<пароль администратора>"
}
```

5. Нажмите **Execute**

**Ожидаемый результат:**

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "uuid-...",
    "email": "admin@robotics-erp.com",
    "firstName": "Администратор",
    "lastName": "Системы",
    "role": "admin",
    "isApproved": true
  }
}
```

**Важно:** Скопируйте значение `access_token` - он понадобится для следующих запросов!

---

### Пример 2: Получение списка пользователей

**Цель:** Посмотреть всех пользователей в системе

**Шаги:**

1. Раскройте раздел **users**
2. Кликните на `GET /api/users`
3. Нажмите **Try it out**
4. Нажмите **Execute** (параметры не нужны)

**Ожидаемый результат:**

```json
[
  {
    "id": "uuid-...",
    "email": "admin@robotics-erp.com",
    "firstName": "Администратор",
    "lastName": "Системы",
    "role": "admin",
    "isApproved": true,
    "isActive": true,
    "lastLogin": "2026-12-14T10:30:00.000Z",
    "createdAt": "2026-12-14T08:00:00.000Z"
  }
]
```

---

### Пример 3: Создание нового пользователя

**Цель:** Создать нового пользователя в системе

**Шаги:**

1. Раскройте раздел **users**
2. Кликните на `POST /api/users`
3. Нажмите **Try it out**
4. Заполните поля:

```json
{
  "email": "newuser@company.com",
  "password": "NewUser@2026!",
  "firstName": "Иван",
  "lastName": "Петров",
  "role": "procurement_specialist"
}
```

5. Нажмите **Execute**

**Ожидаемый результат:**

```json
{
  "id": "new-uuid-...",
  "email": "newuser@company.com",
  "firstName": "Иван",
  "lastName": "Петров",
  "role": "procurement_specialist",
  "isApproved": true,
  "isActive": true,
  "createdAt": "2026-12-14T11:00:00.000Z"
}
```

---

### Пример 4: Использование токена авторизации

**Цель:** Выполнить защищенный запрос (требует авторизации)

**Шаги:**

1. **Получите токен** (см. Пример 1)
2. Скопируйте значение `access_token`
3. Раскройте раздел **users**
4. Кликните на `GET /api/auth/me`
5. Нажмите **Try it out**
6. Нажмите кнопку **Authorize** (справа вверху)
7. Введите токен:

```
Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Важно:** Добавьте `Bearer ` перед токеном!

8. Нажмите **Authorize**
9. Нажмите **Execute**

**Ожидаемый результат:**

```json
{
  "id": "uuid-...",
  "email": "admin@robotics-erp.com",
  "firstName": "Администратор",
  "lastName": "Системы",
  "role": "admin"
}
```

---

### Пример 5: Получение списка ролей

**Цель:** Посмотреть все доступные роли в системе

**Шаги:**

1. Раскройте раздел **roles**
2. Кликните на `GET /api/roles`
3. Нажмите **Try it out**
4. Нажмите **Execute**

**Ожидаемый результат:**

```json
[
  {
    "id": "admin",
    "name": "admin",
    "displayName": "Администратор",
    "description": "Полный доступ ко всем функциям системы",
    "permissions": [
      "users.read",
      "users.create",
      "users.update",
      "users.delete",
      "users.approve",
      "roles.read",
      "roles.create",
      "projects.read",
      "projects.create",
      ...
    ]
  },
  {
    "id": "procurement_manager",
    "name": "procurement_manager",
    "displayName": "Менеджер по закупкам",
    "description": "Управление закупками, производителями и заказами",
    "permissions": [
      "projects.read",
      "suppliers.read",
      "suppliers.create",
      ...
    ]
  }
]
```

---

### Пример 6: Получение матрицы прав доступа

**Цель:** Посмотреть, какие права есть у каждой роли

**Шаги:**

1. Раскройте раздел **roles**
2. Кликните на `GET /api/roles/matrix`
3. Нажмите **Try it out**
4. Нажмите **Execute**

**Ожидаемый результат:**

```json
[
  {
    "roleId": "admin",
    "roleName": "admin",
    "displayName": "Администратор",
    "permissions": [
      { "permission": "users.read", "hasPermission": true },
      { "permission": "users.create", "hasPermission": true },
      { "permission": "users.delete", "hasPermission": true },
      ...
    ]
  },
  {
    "roleId": "procurement_manager",
    "roleName": "procurement_manager",
    "displayName": "Менеджер по закупкам",
    "permissions": [
      { "permission": "users.read", "hasPermission": false },
      { "permission": "users.create", "hasPermission": false },
      { "permission": "suppliers.read", "hasPermission": true },
      ...
    ]
  }
]
```

---

## 🔑 Авторизация в Swagger

### Зачем нужна авторизация?

Некоторые endpoints требуют авторизации (помечены значком 🔒).

**Примеры защищенных endpoints:**
- `GET /api/auth/me` - получить информацию о себе
- `POST /api/users` - создать пользователя (только для админа)
- `DELETE /api/users/{id}` - удалить пользователя (только для админа)

### Как авторизоваться?

**Шаг 1: Получите токен**

Выполните `POST /api/auth/login` (см. Пример 1)

**Шаг 2: Скопируйте токен**

Скопируйте значение `access_token` из ответа

**Шаг 3: Авторизуйтесь в Swagger**

1. Нажмите кнопку **Authorize** (справа вверху)
2. Введите токен в формате:

```
Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

**Важно:** Обязательно добавьте `Bearer ` перед токеном!

3. Нажмите **Authorize**
4. Нажмите **Close**

**Шаг 4: Выполните защищенный запрос**

Теперь можете выполнять защищенные endpoints - токен будет добавляться автоматически.

---

## 📊 Понимание ответов

### HTTP коды ответов

| Код | Значение | Описание |
|-----|----------|----------|
| **200** | OK | Запрос выполнен успешно |
| **201** | Created | Ресурс создан успешно |
| **400** | Bad Request | Неверные данные в запросе |
| **401** | Unauthorized | Требуется авторизация |
| **403** | Forbidden | Недостаточно прав |
| **404** | Not Found | Ресурс не найден |
| **409** | Conflict | Конфликт данных (например, email уже существует) |
| **429** | Too Many Requests | Слишком много запросов (rate limit) |
| **500** | Internal Server Error | Ошибка на сервере |

### Примеры ответов

**Успешный ответ (200):**

```json
{
  "id": "uuid-...",
  "email": "admin@robotics-erp.com",
  "firstName": "Администратор"
}
```

**Ошибка авторизации (401):**

```json
{
  "statusCode": 401,
  "message": "Неверный email или пароль"
}
```

**Ошибка валидации (400):**

```json
{
  "statusCode": 400,
  "message": [
    "email должен быть email адресом",
    "password должен содержать минимум 12 символов"
  ],
  "error": "Bad Request"
}
```

**Конфликт (409):**

```json
{
  "statusCode": 409,
  "message": "Пользователь с таким email уже существует"
}
```

---

## 🎯 Практические сценарии

### Сценарий 1: Создание нового менеджера по закупкам

**Задача:** Создать нового пользователя с ролью менеджера по закупкам

**Шаги:**

1. Авторизуйтесь в Swagger (получите токен)
2. Выполните `POST /api/users`:

```json
{
  "email": "procurement@company.com",
  "password": "Procurement@2026!",
  "firstName": "Мария",
  "lastName": "Сидорова",
  "role": "procurement_manager"
}
```

3. Проверьте ответ - должен вернуться созданный пользователь
4. Выполните `GET /api/users` - убедитесь, что пользователь появился в списке

---

### Сценарий 2: Подтверждение нового пользователя

**Задача:** Подтвердить пользователя, который зарегистрировался через frontend

**Шаги:**

1. Авторизуйтесь в Swagger
2. Выполните `GET /api/users` - найдите пользователя с `isApproved: false`
3. Скопируйте его `id`
4. Выполните `PATCH /api/users/{id}/approve`:

```
id: скопированный-id-пользователя
```

5. Проверьте ответ - `isApproved` должен стать `true`

---

### Сценарий 3: Создание нового проекта

**Задача:** Создать новый проект робота

**Шаги:**

1. Авторизуйтесь в Swagger
2. Выполните `POST /api/projects`:

```json
{
  "name": "Антропоморфный робот AR5.0",
  "code": "AR5.0",
  "description": "Новое поколение антропоморфных роботов"
}
```

3. Проверьте ответ - должен вернуться созданный проект
4. Выполните `GET /api/projects` - убедитесь, что проект появился в списке

---

### Сценарий 4: Проверка прав доступа

**Задача:** Проверить, какие права есть у роли "Менеджер по закупкам"

**Шаги:**

1. Выполните `GET /api/roles/matrix`
2. Найдите объект с `roleName: "procurement_manager"`
3. Посмотрите массив `permissions`
4. Права с `hasPermission: true` - доступны
5. Права с `hasPermission: false` - недоступны

---

## 🛠️ Полезные функции Swagger

### 1. Копирование Curl команды

После выполнения запроса Swagger показывает **Curl command** - это команда для выполнения в терминале.

**Пример:**

```bash
curl -X POST "http://localhost:4000/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@robotics-erp.com","password":"<пароль администратора>"}'
```

Можете скопировать эту команду и выполнить в терминале.

### 2. Скачивание OpenAPI спецификации

Swagger позволяет скачать полную спецификацию API в формате JSON или YAML.

**Как скачать:**

1. Прокрутите страницу вниз
2. Найдите ссылку **Download** (справа)
3. Выберите формат: **JSON** или **YAML**
4. Скачайте файл

Этот файл можно использовать для:
- Генерации клиентского кода
- Импорта в другие инструменты (Postman, Insomnia)
- Документации

### 3. Поиск по API

Используйте поиск браузера (**Ctrl+F**) для быстрого поиска endpoints.

---

## 📝 Чек-лист использования Swagger

### Первый запуск:
- [ ] Backend запущен
- [ ] Swagger открыт: http://localhost:4000/api/docs
- [ ] Вижу список разделов (auth, users, roles, projects)

### Тестирование API:
- [ ] Выполнил `POST /api/auth/login`
- [ ] Получил `access_token`
- [ ] Авторизовался в Swagger (кнопка Authorize)
- [ ] Выполнил защищенный endpoint
- [ ] Получил успешный ответ (код 200)

### Создание данных:
- [ ] Создал нового пользователя через `POST /api/users`
- [ ] Проверил, что пользователь появился в `GET /api/users`
- [ ] Создал новый проект через `POST /api/projects`
- [ ] Проверил, что проект появился в `GET /api/projects`

---

## 🆘 Решение проблем

### Проблема: "Unauthorized" (401)

**Причина:** Не выполнена авторизация

**Решение:**
1. Выполните `POST /api/auth/login`
2. Скопируйте `access_token`
3. Нажмите **Authorize** в Swagger
4. Введите токен: `Bearer ваш_токен`
5. Нажмите **Authorize**

### Проблема: "Bad Request" (400)

**Причина:** Неверные данные в запросе

**Решение:**
1. Проверьте формат JSON
2. Проверьте обязательные поля
3. Проверьте валидность данных (email, пароль и т.д.)
4. Посмотрите детали ошибки в ответе

### Проблема: "Not Found" (404)

**Причина:** Ресурс не найден

**Решение:**
1. Проверьте правильность ID
2. Убедитесь, что ресурс существует
3. Выполните `GET /api/...` для проверки

### Проблема: "Internal Server Error" (500)

**Причина:** Ошибка на сервере

**Решение:**
1. Проверьте логи backend в консоли
2. Проверьте подключение к базе данных
3. Проверьте файл `backend/.env`
4. Перезапустите backend

### Проблема: Swagger не открывается

**Причина:** Backend не запущен или неправильный URL

**Решение:**
1. Убедитесь, что backend запущен
2. Проверьте URL: `http://localhost:4000/api/docs`
3. Проверьте, что порт 4000 не занят
4. Перезапустите backend

---

## 💡 Советы по использованию

### 1. Используйте Swagger для отладки

Если frontend не работает, проверьте API через Swagger:
- Работает ли backend?
- Правильные ли данные отправляются?
- Какой ответ возвращается?

### 2. Тестируйте перед интеграцией

Перед использованием API в frontend:
- Протестируйте все endpoints в Swagger
- Убедитесь, что понимаете формат данных
- Проверьте обработку ошибок

### 3. Сохраняйте токены

Токен действует 7 дней. Сохраните его в надежном месте:
- Менеджер паролей
- Зашифрованный файл
- Переменная окружения

### 4. Используйте примеры

Swagger показывает примеры запросов и ответов. Используйте их как шаблон.

### 5. Читайте описания

Каждый endpoint имеет описание. Читайте его для понимания назначения.

---

## 📚 Дополнительные ресурсы

### Официальная документация:
- [Swagger UI](https://swagger.io/tools/swagger-ui/)
- [OpenAPI Specification](https://swagger.io/specification/)

### Инструменты для работы с API:
- **Postman** - продвинутый клиент для API
- **Insomnia** - альтернатива Postman
- **Thunder Client** - расширение для VS Code

### Генерация клиентского кода:
- [OpenAPI Generator](https://openapi-generator.tech/)
- [Swagger Codegen](https://swagger.io/tools/swagger-codegen/)

---

## 🎓 Заключение

Swagger - мощный инструмент для:
- ✅ Документирования API
- ✅ Тестирования endpoints
- ✅ Отладки проблем
- ✅ Изучения системы

Используйте Swagger для:
- Проверки работы backend
- Тестирования новых функций
- Отладки интеграции с frontend
- Обучения работе с API

---

**Версия документа:** 1.0  
**Дата:** Декабрь 2026  
**Статус:** Актуально
