# 🔒 Гайд по безопасности PostgreSQL для Robotics ERP

## Установка PostgreSQL (если еще не установлен)

### Linux (Ubuntu/Debian)
```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

### Проверка версии
```bash
psql --version
# Должно показать: psql (PostgreSQL) 18.7
```

---

## 🛡️ Базовая настройка безопасности

### Шаг 1: Установка пароля для пользователя postgres

```bash
# Войти в psql от имени postgres
sudo -u postgres psql

# В psql выполнить:
ALTER USER postgres WITH PASSWORD 'ваш_очень_сложный_пароль_минимум_16_символов';

# Выйти
\q
```

### Шаг 2: Создание пользователя для приложения

```bash
sudo -u postgres psql

# Создать пользователя
CREATE USER robot_erp WITH PASSWORD 'ваш_пароль_для_приложения';

# Создать базу данных
CREATE DATABASE robot_erp_db OWNER robot_erp;

# Дать права
GRANT ALL PRIVILEGES ON DATABASE robot_erp_db TO robot_erp;

# Выйти
\q
```

### Шаг 3: Настройка postgresql.conf

Найдите файл конфигурации:
```bash
sudo nano /etc/postgresql/18/main/postgresql.conf
```

Измените следующие параметры:

```ini
# Слушать только локальные подключения (для начала)
listen_addresses = 'localhost'

# Порт по умолчанию
port = 5432

# Максимум подключений
max_connections = 100

# Логирование (для аудита)
logging_collector = on
log_directory = 'log'
log_filename = 'postgresql-%Y-%m-%d.log'
log_statement = 'all'  # Логировать все запросы (для разработки)
log_line_prefix = '%t [%p]: [%l-1] user=%u,db=%d,app=%a,client=%h '

# Безопасность
password_encryption = scram-sha-256
```

Перезапустите PostgreSQL:
```bash
sudo systemctl restart postgresql
```

### Шаг 4: Настройка pg_hba.conf

```bash
sudo nano /etc/postgresql/18/main/pg_hba.conf
```

Измените содержимое:

```conf
# Тип         БД        ПОЛЬЗОВАТЕЛЬ  АДРЕС           МЕТОД

# Локальные подключения через Unix socket
local         all       all                           peer

# IPv4 локальные подключения
host          all       all         127.0.0.1/32      scram-sha-256

# IPv6 локальные подключения
host          all       all         ::1/128           scram-sha-256

# Репликация (если нужна)
#host         replication all       127.0.0.1/32      scram-sha-256
```

Перезапустите PostgreSQL:
```bash
sudo systemctl restart postgresql
```

---

## 🔐 Продвинутая безопасность

### 1. Ограничение IP-адресов (для production)

Если нужно разрешить подключения с определенных IP:

```conf
# Разрешить только с корпоративной сети
host  all  all  192.168.1.0/24  scram-sha-256
host  all  all  10.0.0.0/8      scram-sha-256

# Запретить все остальное
host  all  all  0.0.0.0/0       reject
```

### 2. SSL/TLS шифрование

Сгенерируйте сертификаты:
```bash
sudo openssl req -new -x509 -days 365 -nodes \
  -out /etc/postgresql/18/main/server.crt \
  -keyout /etc/postgresql/18/main/server.key

sudo chmod 600 /etc/postgresql/18/main/server.key
sudo chown postgres:postgres /etc/postgresql/18/main/server.*
```

В `postgresql.conf`:
```ini
ssl = on
ssl_cert_file = '/etc/postgresql/18/main/server.crt'
ssl_key_file = '/etc/postgresql/18/main/server.key'
```

### 3. Fail2ban для защиты от brute-force

Установите Fail2ban:
```bash
sudo apt install fail2ban
```

Создайте фильтр:
```bash
sudo nano /etc/fail2ban/filter.d/postgresql.conf
```

```ini
[Definition]
failregex = ^.*password authentication failed for user.*<HOST>.*$
ignoreregex =
```

Создайте jail:
```bash
sudo nano /etc/fail2ban/jail.d/postgresql.conf
```

```ini
[postgresql]
enabled  = true
port     = 5432
filter   = postgresql
logpath  = /var/log/postgresql/postgresql-*.log
maxretry = 5
bantime  = 3600
findtime = 600
```

Перезапустите Fail2ban:
```bash
sudo systemctl restart fail2ban
```

### 4. Мониторинг подозрительной активности

Установите расширение pg_stat_statements:
```bash
sudo apt install postgresql-18-pg-stat-statements
```

В `postgresql.conf`:
```ini
shared_preload_libraries = 'pg_stat_statements'
pg_stat_statements.max = 10000
pg_stat_statements.track = all
```

Перезапустите PostgreSQL и создайте расширение:
```bash
sudo systemctl restart postgresql
sudo -u postgres psql -d robot_erp_db -c "CREATE EXTENSION pg_stat_statements;"
```

Проверка подозрительных запросов:
```sql
-- Топ-10 самых частых запросов
SELECT query, calls, total_time, rows
FROM pg_stat_statements
ORDER BY calls DESC
LIMIT 10;

-- Запросы с ошибками
SELECT query, calls, rows
FROM pg_stat_statements
WHERE rows < 0
ORDER BY calls DESC;
```

---

## 💾 Резервное копирование

### Автоматический бэкап через cron

Создайте скрипт бэкапа:
```bash
sudo nano /usr/local/bin/backup_robot_erp.sh
```

```bash
#!/bin/bash

# Настройки
BACKUP_DIR="/var/backups/postgresql"
DB_NAME="robot_erp_db"
DB_USER="robot_erp"
DATE=$(date +%Y%m%d_%H%M%S)
RETENTION_DAYS=30

# Создать директорию если не существует
mkdir -p $BACKUP_DIR

# Сделать бэкап
pg_dump -U $DB_USER -d $DB_NAME -F c -Z 9 \
  $BACKUP_DIR/${DB_NAME}_${DATE}.dump

# Удалить старые бэкапы
find $BACKUP_DIR -name "*.dump" -type f -mtime +$RETENTION_DAYS -delete

# Логирование
echo "Backup completed: ${DB_NAME}_${DATE}.dump" >> /var/log/postgresql_backup.log
```

Сделайте скрипт исполняемым:
```bash
sudo chmod +x /usr/local/bin/backup_robot_erp.sh
```

Добавьте в cron (ежедневно в 2:00):
```bash
sudo crontab -e
```

```cron
0 2 * * * /usr/local/bin/backup_robot_erp.sh
```

### Восстановление из бэкапа

```bash
# Восстановить бэкап
pg_restore -U robot_erp -d robot_erp_db /var/backups/postgresql/robot_erp_db_20261204_020000.dump

# Или через psql (для plain text бэкапа)
psql -U robot_erp -d robot_erp_db < backup.sql
```

---

## 🔍 Аудит и мониторинг

### 1. Проверка текущих подключений

```sql
-- Все активные подключения
SELECT pid, usename, application_name, client_addr, state, query_start
FROM pg_stat_activity
WHERE datname = 'robot_erp_db';

-- Длительные запросы (больше 5 минут)
SELECT pid, now() - pg_stat_activity.query_start AS duration, query, state
FROM pg_stat_activity
WHERE (now() - pg_stat_activity.query_start) > interval '5 minutes'
  AND datname = 'robot_erp_db';
```

### 2. Проверка размера базы данных

```sql
-- Размер базы данных
SELECT pg_size_pretty(pg_database_size('robot_erp_db'));

-- Размер таблиц
SELECT 
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
```

### 3. Проверка индексов

```sql
-- Неиспользуемые индексы
SELECT 
    schemaname,
    tablename,
    indexname,
    idx_scan,
    pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes
WHERE idx_scan = 0
ORDER BY pg_relation_size(indexrelid) DESC;
```

---

## 🚨 Чек-лист безопасности

Перед запуском в production убедитесь:

- [ ] Установлен сложный пароль для postgres (≥16 символов)
- [ ] Создан отдельный пользователь для приложения с минимальными правами
- [ ] `listen_addresses = 'localhost'` (или только корпоративная сеть)
- [ ] `password_encryption = scram-sha-256`
- [ ] В `pg_hba.conf` используется `scram-sha-256` (не `md5` или `trust`)
- [ ] Настроено логирование всех запросов
- [ ] Установлен Fail2ban
- [ ] Настроены автоматические бэкапы
- [ ] Бэкапы хранятся в отдельном месте (не на том же сервере)
- [ ] Протестировано восстановление из бэкапа
- [ ] SSL/TLS включен (если подключения по сети)
- [ ] Установлены обновления безопасности PostgreSQL
- [ ] Настроен мониторинг подозрительной активности
- [ ] Ограничены права пользователя приложения (только необходимые таблицы)
- [ ] Настроены алерты при ошибках аутентификации

---

## 📝 Подключение из приложения

### Переменные окружения (.env)

```env
DATABASE_URL="postgresql://robot_erp:ваш_пароль@localhost:5432/robot_erp_db"
DATABASE_URL_DIRECT="postgresql://robot_erp:ваш_пароль@localhost:5432/robot_erp_db?connection_limit=5"
```

### Проверка подключения

```bash
# Через psql
psql "postgresql://robot_erp:ваш_пароль@localhost:5432/robot_erp_db"

# Или через Prisma
npx prisma db push
npx prisma studio
```

---

## 🔄 Миграции

### Миграции

Команды выполняются из папки `backend` (схема и миграции — в `backend/prisma/`).

```bash
# Применить все готовые миграции из backend/prisma/migrations
npx prisma migrate deploy

# Проверить статус миграций
npx prisma migrate status

# Создать новую миграцию при изменении schema.prisma (только для разработки)
npx prisma migrate dev --name <название>

# Сброс базы и пересоздание по миграциям (УДАЛЯЕТ ДАННЫЕ, только для тестовой БД)
npx prisma migrate reset
```

### Production миграции

```bash
# Только применить миграции (без создания)
npx prisma migrate deploy

# Проверить статус миграций
npx prisma migrate status
```

---

## 📊 Полезные команды

```bash
# Войти в psql
psql -U robot_erp -d robot_erp_db

# Показать все базы данных
\l

# Показать все таблицы
\dt

# Показать структуру таблицы
\d table_name

# Выйти из psql
\q

# Экспорт в CSV
\copy (SELECT * FROM purchase_orders) TO '/tmp/orders.csv' WITH CSV HEADER

# Импорт из CSV
\copy purchase_orders FROM '/tmp/orders.csv' WITH CSV HEADER
```

---

## 🆘 Решение проблем

### Ошибка: "FATAL: password authentication failed"

```bash
# Сбросить пароль
sudo -u postgres psql
ALTER USER robot_erp WITH PASSWORD 'новый_пароль';
\q
```

### Ошибка: "FATAL: database does not exist"

```bash
# Создать базу данных
sudo -u postgres psql
CREATE DATABASE robot_erp_db OWNER robot_erp;
\q
```

### Ошибка: "FATAL: role does not exist"

```bash
# Создать пользователя
sudo -u postgres psql
CREATE USER robot_erp WITH PASSWORD 'ваш_пароль';
GRANT ALL PRIVILEGES ON DATABASE robot_erp_db TO robot_erp;
\q
```

---

## 📚 Дополнительные ресурсы

- [PostgreSQL Documentation](https://www.postgresql.org/docs/18/)
- [PostgreSQL Security Best Practices](https://www.postgresql.org/docs/18/auth.html)
- [Prisma Documentation](https://www.prisma.io/docs)
- [PostgreSQL Backup and Restore](https://www.postgresql.org/docs/18/backup.html)
