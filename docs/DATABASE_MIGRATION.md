# 🗄️ Миграция базы данных Robotics ERP

**Версия:** 3.2  
**Дата:** 24.12.2026  
**Статус:** Актуально

---

## 📋 Общие сведения

- СУБД: PostgreSQL, база `robot_erp_db`
- ORM: Prisma
- Схема и миграции: `backend/prisma/schema.prisma`, `backend/prisma/migrations/`
- Все команды выполняются из папки `backend` (файл `.env` с `DATABASE_URL` находится там же)

> Если используется старый путь `--schema=../prisma/schema.prisma` — он неактуален: схема находится в `backend/prisma/schema.prisma`.

---

## 🗂️ Список миграций

| № | Миграция | Назначение |
|---|----------|------------|
| 1 | `20261215162545_init_v2` | Базовая схема: продукт, закупки, пользователи, уведомления |
| 2 | `20261218090000_spec_hierarchy_fields` | Иерархия подсборок (`parent_id`), поля спецификации NX (ревизия, материал, покрытие, массы, габариты, уровень и др.) |
| 3 | `20261218130000_item_link_comment_settings` | Ссылка и комментарий элемента, таблица `app_settings` |
| 4 | `20261221071329_procurement_chain` | Part List, строки, рассылки, получатели, файлы закупок, история статусов заказов |
| 5 | `20261221082227_procurement_improvements` | Коэффициент запаса и итоговое количество в строках Part List, версионность файлов рассылки, статус «На паузе» |
| 6 | `20261221090635_quotation_item_revision` | Ревизия в позициях КП |
| 7 | `20261221120000_quotation_currency_rate` | Фиксация курса валюты КП (`currency_rate`) |
| 8 | `20261221130000_agents_and_purchase_order_fields` | Справочник агентов, поля заказа (`part_list_id`, `supplier_id`, `procurement_id`, `procedure_number`, `agent_id`, `delivery_term`) |
| 9 | `20261222070734_procurement_coverage` | Покрытие спецификации: `model_item_exclusions`, `model_spec_snapshots`, `waves.is_supplementary`, `part_list_lines.spec_quantity_per_instance` |
| 10 | `20261222120000_model_versions_instances` | Иерархия «модель (поколение) → версия → экземпляр»: таблицы `model_generations`, `model_instances`; перенос текущих моделей в версии, создание экземпляров по регулярным волнам |
| 11 | `20261222150000_spec_change_tracking` | Отслеживание изменений спецификации: поля `items.uploaded_at`, `change_type`, `previous_revision`, `change_reason`, `change_details`, `changed_at`; таблица `model_spec_imports` |
| 12 | `20261222170000_accepted_improvements` | Снимки выгрузок и автор (`model_spec_imports.imported_by_id`, `snapshot`), ручные поля `items.link_manual`, `is_manual`, `suppliers.lead_time_days`, `notifications.dedupe_key`, таблицы `spec_change_reviews`, `document_versions` |
| 13 | `20261222171000_manual_item_preserve_fields` | Привязка ручных позиций при повторном импорте: `items.original_subnode_id`, `original_path_key` |
| 14 | `20261222172000_change_log_model_scope` | Привязка ручных правок к модели: `change_log.model_id` и индекс `[model_id, created_at]` |
| 15 | `20261223120000_procurement_pipeline` | Логика закупок: типы Part List, выбранное КП и решение КК/УЛ (`procurement_decisions`), треки и SLA-даты заказа, история статусов по трекам, партии агента (`agent_batches`, `agent_batch_orders`, `agent_batch_items`), страна и признак зарубежного производителя |
| 16 | `20261223130000_instance_name` | Необязательное название экземпляра модели (`model_instances.name`) |
| 17 | `20261224120000_spec_items` | Таблица `spec_items` (позиции спецификации по модели, ID элемента и ревизии), связи `items.spec_item_id` и `part_list_lines.spec_item_id` |
| 18 | `20261224130000_contracts` | Таблица `contracts` и поле `procurement_files.contract_id` (договоры и их файлы) |
| 19 | `20261224140000_quotation_decision_params` | Параметры решения в КП: `decision_type`, `procurement_method` |
| 20 | `20261224150000_sync_accepted_winners` | Синхронизация решений КК/УЛ, Part List и договоров по согласованным КП |
| 21 | `20261224160000_sync_lines_winner` | Синхронизация выбранного КП в строках Part List |
| 22 | `20261224170000_link_contract_status_to_orders` | Синхронизация статуса договора с заказами на закупку |
| 23 | `20261224180000_delivery_batch_agent` | Привязка партии поставки к агенту (`delivery_batches.agent_id`) |
| 24 | `20261224190000_deliveries_parent` | Таблица `deliveries` и привязка партий к поставке (`delivery_batches.delivery_id`) |
| 25 | `20261224200000_delivery_uuid_fix` | Исправление UUID поставок после миграции `deliveries` |
| 26 | `20261225090000_weights_and_quotation_suggestion` | Ручной вес партий (`manual_weight` в `delivery_batches` и `agent_batches`), признак отмены предложенной суммы КП (`purchase_orders.quotation_total_dismissed`) |
| 27 | `20261225120000_order_currency_rate_project_fields` | Курс валюты заказа (`purchase_orders.currency_rate`), поля `customer` и `team` в `projects` |
| 28 | `20261225130000_order_customer_team` | Поля `customer` и `team` в `purchase_orders` |

После применения всех миграций в базе должно быть **39 прикладных таблиц** + `_prisma_migrations`.

---

## 🚀 Применение миграций (штатное обновление)

### Шаг 1: Остановите backend

Если backend запущен (в том числе как `node dist/main.js`), остановите его. На Windows запущенный процесс может блокировать DLL Prisma и вызывать ошибку `EPERM`.

```cmd
# Найти процесс на порту 4000
netstat -ano | findstr :4000

# Завершить процесс
taskkill /PID <PID> /F
```

### Шаг 2: Сделайте резервную копию БД

Через pgAdmin: правой кнопкой по `robot_erp_db` → **Backup** → формат **Custom**.

Или через командную строку:

```cmd
pg_dump -U robot_erp -d robot_erp_db -F c -f backup_robot_erp_db.dump
```

### Шаг 3: Примените миграции

```cmd
cd <путь к проекту>\backend
npx prisma migrate deploy
npx prisma generate
```

`migrate deploy` применяет только новые миграции из `backend/prisma/migrations` и не удаляет данные.

### Шаг 4: Проверьте статус миграций

```cmd
npx prisma migrate status
```

Должно быть: `Database schema is up to date!`

### Шаг 5: Запустите backend и проверьте приложение

```cmd
npm run start:dev
```

Проверьте:
- Swagger: http://localhost:4000/api/docs
- Приложение: http://localhost:3000
- Разделы «Формирование запроса» (Part List), «Заказы на закупку», «Администрирование → Настройки»

---

## 🆕 Первичная инициализация базы (с нуля)

Используется, если база ещё не создана.

### 1. Создайте базу и пользователя PostgreSQL

```sql
CREATE USER robot_erp WITH PASSWORD '<пароль>';
CREATE DATABASE robot_erp_db OWNER robot_erp;
```

### 2. Настройте `backend/.env`

```env
DATABASE_URL="postgresql://robot_erp:<пароль>@localhost:5432/robot_erp_db"
JWT_SECRET="<секрет не короче 32 символов>"
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:3000
PORT=4000
```

### 3. Примените миграции и сгенерируйте клиент

```cmd
cd <путь к проекту>\backend
npm install
npx prisma migrate deploy
npx prisma generate
```

### 4. Заполните БД (seed)

```cmd
npm run prisma:seed
```

Seed создаёт:
- администратора `admin@robotics-erp.com` (роль `admin`);
- менеджера по закупкам `manager@robotics-erp.com` (роль `procurement_manager`);
- демо-проект `AR` с моделью (поколением) `4` и версией `1` (полное обозначение `AR4.1`).

Пароли берутся из переменных `SEED_ADMIN_PASSWORD` / `SEED_MANAGER_PASSWORD` (и `SEED_ADMIN_EMAIL` / `SEED_MANAGER_EMAIL`). Если переменные не заданы, пароль генерируется и один раз выводится в консоль. Готовые пароли не хранятся в документации и репозитории.

### 5. Запустите приложение

```cmd
npm run start:dev
```

---

## 🔍 Проверка таблиц

```sql
-- Количество таблиц в public (39 прикладных + _prisma_migrations = 40)
SELECT COUNT(*) FROM information_schema.tables
WHERE table_schema = 'public';
```

Ожидаемые прикладные таблицы:

**Продукт:** `projects`, `model_generations`, `models`, `model_instances`, `nodes`, `subnodes`, `items`, `spec_items`, `item_revisions`  
**Закупки:** `part_lists`, `part_list_lines`, `quote_requests`, `quote_request_recipients`, `quotations`, `quotation_items`, `purchase_orders`, `purchase_order_items`, `deliveries`, `delivery_batches`, `batch_items`, `purchase_order_status_history`, `procurement_files`, `procurement_decisions` (решение КК/УЛ), `contracts`, `agent_batches`, `agent_batch_orders`, `agent_batch_items` (партии агента)  
**Покрытие и изменения спецификации:** `model_item_exclusions`, `model_spec_snapshots`, `model_spec_imports` (журнал выгрузок, снимки и изменения), `spec_change_reviews` (решения по изменениям)  
**Справочники:** `waves`, `suppliers` (включая срок поставки, страну и признак зарубежного производителя), `agents`  
**Служебные:** `users`, `notifications`, `app_settings`, `change_log`, `document_versions` (версии Part List, КП и заказов)

---

## 🆘 Решение проблем

### Ошибка `EPERM: operation not permitted ... query_engine-windows.dll.node`

Причина: запущенный backend или Prisma Studio удерживают DLL. Остановите процессы `node`, затем повторите `npx prisma generate`.

### «Migration failed» / база в промежуточном состоянии

1. Сделайте резервную копию.
2. Посмотрите статус: `npx prisma migrate status`.
3. Для чистой тестовой БД допускается сброс: `npx prisma migrate reset` (удаляет данные!).
4. Для рабочей БД не используйте `migrate reset` — восстановите резервную копию и устраните причину ошибки.

### «Prisma Client not generated»

```cmd
npx prisma generate
```

### «Cannot connect to database»

1. Проверьте, что служба `postgresql-x64-17` запущена.
2. Проверьте `DATABASE_URL` в `backend/.env`.
3. Проверьте, что пользователь `robot_erp` существует и имеет права на базу.

---

## 📊 Восстановление из резервной копии

```cmd
pg_restore -U robot_erp -d robot_erp_db_restored --no-owner backup_robot_erp_db.dump
```

Перед восстановлением в существующую базу остановите backend и убедитесь, что резервная копия актуальна.

---

**Версия документа:** 3.2  
**Дата обновления:** 24.12.2026
