# 🛠️ Решение проблем с базой данных Robotics ERP

**Версия:** 2.0  
**Дата:** 21.12.2026  
**Статус:** Актуально

---

## 📋 Когда использовать

Документ помогает, если:
- после запуска скрипта создания администратора пользователь не появляется в БД;
- backend не подключается к PostgreSQL;
- миграции не применяются или Prisma Client не сгенерирован;
- таблиц в базе меньше, чем ожидается.

> Схема и миграции находятся в `backend/prisma/`, все команды Prisma выполняются из папки `backend`.

---

## 1. Проверка подключения к БД

1. Убедитесь, что служба PostgreSQL запущена:
   ```cmd
   sc query postgresql-x64-17
   ```
   Статус должен быть `RUNNING`.

2. Проверьте `backend/.env`:
   ```env
   DATABASE_URL="postgresql://robot_erp:<пароль>@localhost:5432/robot_erp_db"
   ```

3. Проверьте подключение встроенным скриптом:
   ```cmd
   cd <путь к проекту>\backend
   npx ts-node scripts/check-db.ts
   ```
   Либо через `check-database.bat` в корне проекта.

---

## 2. Пользователь не появляется после создания

`create-admin.ts` требует email и пароль (или переменные `ADMIN_EMAIL` / `ADMIN_PASSWORD`). Запуск без аргументов завершится ошибкой.

Правильный запуск:

```cmd
cd <путь к проекту>\backend
npx ts-node scripts/create-admin.ts admin@robotics-erp.com "<пароль>"
```

Проверьте запись в pgAdmin:

```sql
SELECT id, email, role, is_approved, is_active FROM users WHERE email = 'admin@robotics-erp.com';
```

Если пользователь уже существует, `create-admin.ts` не меняет его. Для смены пароля используйте:

```cmd
npx ts-node scripts/reset-password.ts admin@robotics-erp.com "<новый пароль>"
```

Или `npx ts-node scripts/reset-admin.ts` (генерирует новый пароль).

Также можно запустить seed:

```cmd
npm run prisma:seed
```

---

## 3. Миграции не применены

Проверьте статус:

```cmd
cd <путь к проекту>\backend
npx prisma migrate status
```

Примените все миграции:

```cmd
npx prisma migrate deploy
npx prisma generate
```

Ожидаемые таблицы (36 прикладных + `_prisma_migrations`): `projects`, `model_generations`, `models`, `model_instances`, `nodes`, `subnodes`, `items`, `item_revisions`, `model_item_exclusions`, `model_spec_snapshots`, `model_spec_imports`, `spec_change_reviews`, `agents`, `suppliers`, `waves`, `part_lists`, `part_list_lines`, `quote_requests`, `quote_request_recipients`, `quotations`, `quotation_items`, `procurement_decisions`, `purchase_orders`, `purchase_order_items`, `purchase_order_status_history`, `procurement_files`, `delivery_batches`, `batch_items`, `agent_batches`, `agent_batch_orders`, `agent_batch_items`, `users`, `notifications`, `app_settings`, `change_log`, `document_versions`.

> Не используйте `prisma migrate dev --name init` на рабочей базе: миграции уже созданы в `backend/prisma/migrations`. Для чистой тестовой БД при необходимости допустим `npx prisma migrate reset` (удаляет данные).

---

## 4. Ошибка `EPERM` / Prisma Client not generated

Причина: запущенный backend (`node dist/main.js` или `nest start`) удерживает `query_engine-windows.dll.node`.

1. Найдите и остановите процесс на порту 4000:
   ```cmd
   netstat -ano | findstr :4000
   taskkill /PID <PID> /F
   ```
2. Повторите:
   ```cmd
   npx prisma generate
   ```

---

## 5. Ошибка подключения / неверный пароль PostgreSQL

- Проверьте службу `postgresql-x64-17`.
- Проверьте `DATABASE_URL` в `backend/.env` (спецсимволы пароля должны быть URL-кодированы).
- Проверьте, что роль `robot_erp` существует и у неё есть права на базу `robot_erp_db`.
- При смене пароля пользователя PostgreSQL обновите `DATABASE_URL`.

---

## 6. Проверка количества таблиц

```sql
SELECT COUNT(*) FROM information_schema.tables
WHERE table_schema = 'public';
```

Ожидается 37 (36 прикладных + `_prisma_migrations`). Подробное описание — в [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md), порядок миграций — в [DATABASE_MIGRATION.md](./DATABASE_MIGRATION.md).

---

## ✅ Чек-лист диагностики

- [ ] PostgreSQL запущен
- [ ] `backend/.env` содержит корректный `DATABASE_URL`
- [ ] `npx prisma migrate status` → schema up to date
- [ ] `npx prisma generate` выполнен без ошибок
- [ ] `npm run prisma:seed` выполнен или администратор создан скриптом
- [ ] Backend запущен и отвечает на http://localhost:4000/api/docs

---

**Версия документа:** 2.0  
**Дата обновления:** 21.12.2026
