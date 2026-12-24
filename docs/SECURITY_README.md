# 📚 Документация по безопасности Robotics ERP

**Обновлено:** 21.12.2026

В каталоге собраны документы по безопасности системы.

---

## 📋 Список документов

### 1. [SECURITY_POLICY.md](./SECURITY_POLICY.md) — Политика безопасности
Аутентификация и авторизация (JWT, RBAC, 8 ролей), валидация данных, защита от основных атак, хранение токенов, рекомендации для production.

### 2. [PASSWORD_MANAGEMENT.md](./PASSWORD_MANAGEMENT.md) — Управление паролями и пользователями
Создание администратора, сброс пароля, требования к паролям, управление пользователями через админ-панель.

### 3. [PASSWORD_CHANGE_GUIDE.md](./PASSWORD_CHANGE_GUIDE.md) — Инструкция по смене пароля
Пошаговая смена пароля администратора и пользователей.

### 4. [POSTGRESQL_SECURITY_GUIDE.md](./POSTGRESQL_SECURITY_GUIDE.md) — Безопасность PostgreSQL
Установка, пользователи и права, `pg_hba.conf`, резервное копирование, аудит.

---

## 🔐 Краткая сводка

- **Аутентификация:** JWT (`Authorization: Bearer`), срок действия по `JWT_EXPIRES_IN` (по умолчанию 7 дней)
- **Пароли:** bcrypt, 12 раундов; минимум 12 символов, заглавные/строчные буквы, цифра, спецсимвол
- **Роли:** 8 ролей, проверка прав через `@RequirePermissions` и `PermissionsGuard`
- **Валидация:** `ValidationPipe` с `whitelist` и `forbidNonWhitelisted`
- **Защита:** Helmet, CORS только для `FRONTEND_URL`, Prisma ORM (параметризованные запросы)
- **Rate limiting:** `ThrottlerModule` (100 запросов/мин) и `@Throttle` на auth-маршрутах
- **Токен на клиенте:** `localStorage` (`auth-storage`) — для production рекомендуется httpOnly cookies
- **Аудит:** таблица `change_log` предусмотрена схемой; история статусов заказов — в `purchase_order_status_history`

---

## 📌 См. также

- [ADMIN_PANEL_GUIDE.md](./ADMIN_PANEL_GUIDE.md) — администрирование, роли и настройки
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — структура БД, включая `users`, `change_log`, `purchase_order_status_history`
