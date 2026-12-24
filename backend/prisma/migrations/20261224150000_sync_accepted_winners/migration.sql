-- Синхронизация победителя Part List по согласованному КП (статус accepted)
-- Если в Part List ровно один согласованный КП, он становится победителем и получает договор.

WITH accepted AS (
    SELECT q."part_list_id", MIN(q."id") AS quotation_id
    FROM "quotations" q
    WHERE q."part_list_id" IS NOT NULL
      AND q."status" = 'accepted'
    GROUP BY q."part_list_id"
    HAVING COUNT(*) = 1
)
INSERT INTO "procurement_decisions" ("id", "part_list_id", "selected_quotation_id", "decision_type", "procurement_method", "currency", "decision_date", "basis", "created_at", "updated_at")
SELECT
    gen_random_uuid()::text,
    a."part_list_id",
    a."quotation_id",
    COALESCE(q."decision_type", 'personal'),
    q."procurement_method",
    COALESCE(q."currency", 'RUB'),
    CURRENT_DATE,
    'Согласование КП',
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM accepted a
JOIN "quotations" q ON q."id" = a."quotation_id"
LEFT JOIN "procurement_decisions" d ON d."part_list_id" = a."part_list_id"
WHERE d."id" IS NULL;

WITH accepted AS (
    SELECT q."part_list_id", MIN(q."id") AS quotation_id
    FROM "quotations" q
    WHERE q."part_list_id" IS NOT NULL
      AND q."status" = 'accepted'
    GROUP BY q."part_list_id"
    HAVING COUNT(*) = 1
)
UPDATE "procurement_decisions" d
SET "selected_quotation_id" = a."quotation_id",
    "decision_type" = COALESCE(q."decision_type", d."decision_type"),
    "procurement_method" = COALESCE(q."procurement_method", d."procurement_method"),
    "updated_at" = CURRENT_TIMESTAMP
FROM accepted a
JOIN "quotations" q ON q."id" = a."quotation_id"
WHERE d."part_list_id" = a."part_list_id";

WITH accepted AS (
    SELECT q."part_list_id", MIN(q."id") AS quotation_id
    FROM "quotations" q
    WHERE q."part_list_id" IS NOT NULL
      AND q."status" = 'accepted'
    GROUP BY q."part_list_id"
    HAVING COUNT(*) = 1
)
UPDATE "part_lists" pl
SET "selected_quotation_id" = a."quotation_id"
FROM accepted a
WHERE pl."id" = a."part_list_id";

WITH accepted AS (
    SELECT q."part_list_id", MIN(q."id") AS quotation_id
    FROM "quotations" q
    WHERE q."part_list_id" IS NOT NULL
      AND q."status" = 'accepted'
    GROUP BY q."part_list_id"
    HAVING COUNT(*) = 1
)
UPDATE "contracts" c
SET "quotation_id" = a."quotation_id",
    "supplier_id" = q."supplier_id",
    "updated_at" = CURRENT_TIMESTAMP
FROM accepted a
JOIN "quotations" q ON q."id" = a."quotation_id"
WHERE c."part_list_id" = a."part_list_id";
