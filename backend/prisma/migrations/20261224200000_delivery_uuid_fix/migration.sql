-- Исправление некорректных UUID у поставок, созданных миграцией 20261224190000_deliveries_parent

CREATE TEMP TABLE "delivery_id_map" AS
SELECT "id" AS old_id, gen_random_uuid()::text AS new_id
FROM "deliveries"
WHERE "id" !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

CREATE TEMP TABLE "delivery_batch_id_map" AS
SELECT db."id" AS batch_id, m.new_id
FROM "delivery_batches" db
JOIN "delivery_id_map" m ON db."delivery_id" = m.old_id;

-- Временно снимаем ссылки партий, чтобы обновить идентификаторы поставок
UPDATE "delivery_batches" db
SET "delivery_id" = NULL
FROM "delivery_batch_id_map" bm
WHERE db."id" = bm.batch_id;

-- Меняем некорректные идентификаторы поставок на UUID
UPDATE "deliveries" d
SET "id" = m.new_id
FROM "delivery_id_map" m
WHERE d."id" = m.old_id;

-- Возвращаем партиям ссылки на новые идентификаторы поставок
UPDATE "delivery_batches" db
SET "delivery_id" = bm.new_id
FROM "delivery_batch_id_map" bm
WHERE db."id" = bm.batch_id;

DROP TABLE "delivery_batch_id_map";
DROP TABLE "delivery_id_map";
