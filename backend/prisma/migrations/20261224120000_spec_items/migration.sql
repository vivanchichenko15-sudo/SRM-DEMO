-- Стабильная связь позиций спецификации и строк Part List через spec_items

CREATE TABLE "spec_items" (
    "id" TEXT NOT NULL,
    "model_id" TEXT NOT NULL,
    "decimal_number" VARCHAR(100) NOT NULL,
    "revision" VARCHAR(50) NOT NULL DEFAULT '00',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "spec_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "spec_items_model_id_decimal_number_revision_key"
    ON "spec_items"("model_id", "decimal_number", "revision");
CREATE INDEX "spec_items_model_id_idx" ON "spec_items"("model_id");

ALTER TABLE "spec_items"
    ADD CONSTRAINT "spec_items_model_id_fkey"
    FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "items" ADD COLUMN "spec_item_id" TEXT;
ALTER TABLE "part_list_lines" ADD COLUMN "spec_item_id" TEXT;

CREATE INDEX "items_spec_item_id_idx" ON "items"("spec_item_id");
CREATE INDEX "part_list_lines_spec_item_id_idx" ON "part_list_lines"("spec_item_id");

ALTER TABLE "items"
    ADD CONSTRAINT "items_spec_item_id_fkey"
    FOREIGN KEY ("spec_item_id") REFERENCES "spec_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "part_list_lines"
    ADD CONSTRAINT "part_list_lines_spec_item_id_fkey"
    FOREIGN KEY ("spec_item_id") REFERENCES "spec_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Заполнение spec_items по существующим позициям спецификации
-- (decimal_number и revision нормализуются так же, как в приложении: trim + lower, ревизия по умолчанию 00)
INSERT INTO "spec_items" ("id", "model_id", "decimal_number", "revision", "created_at", "updated_at")
SELECT
    gen_random_uuid()::text,
    n."model_id",
    lower(btrim(i."decimal_number")),
    lower(COALESCE(NULLIF(btrim(i."revision"), ''), '00')),
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "items" i
JOIN "subnodes" s ON s."id" = i."subnode_id"
JOIN "nodes" n ON n."id" = s."node_id"
WHERE btrim(i."decimal_number") <> ''
GROUP BY
    n."model_id",
    lower(btrim(i."decimal_number")),
    lower(COALESCE(NULLIF(btrim(i."revision"), ''), '00'))
ON CONFLICT ("model_id", "decimal_number", "revision") DO NOTHING;

-- Привязка существующих позиций спецификации
UPDATE "items" i
SET "spec_item_id" = si."id"
FROM "spec_items" si, "subnodes" s, "nodes" n
WHERE s."id" = i."subnode_id"
  AND n."id" = s."node_id"
  AND si."model_id" = n."model_id"
  AND si."decimal_number" = lower(btrim(i."decimal_number"))
  AND si."revision" = lower(COALESCE(NULLIF(btrim(i."revision"), ''), '00'))
  AND btrim(i."decimal_number") <> '';

-- Привязка существующих строк Part List к позициям спецификации своей модели
UPDATE "part_list_lines" l
SET "spec_item_id" = si."id"
FROM "part_lists" pl, "spec_items" si
WHERE pl."id" = l."part_list_id"
  AND si."model_id" = pl."model_id"
  AND si."decimal_number" = lower(btrim(l."decimal_number"))
  AND si."revision" = lower(COALESCE(NULLIF(btrim(l."revision"), ''), '00'))
  AND btrim(l."decimal_number") <> '';
