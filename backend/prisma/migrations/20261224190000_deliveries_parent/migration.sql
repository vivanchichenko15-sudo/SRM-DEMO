-- Родительская сущность «Поставка» над партиями поставки

CREATE TABLE "deliveries" (
  "id" TEXT NOT NULL,
  "purchase_order_id" TEXT NOT NULL,
  "delivery_number" INTEGER NOT NULL DEFAULT 1,
  "agent_id" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "deliveries_purchase_order_id_delivery_number_key" ON "deliveries"("purchase_order_id", "delivery_number");
CREATE INDEX "deliveries_agent_id_idx" ON "deliveries"("agent_id");

ALTER TABLE "deliveries"
  ADD CONSTRAINT "deliveries_purchase_order_id_fkey"
  FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "deliveries"
  ADD CONSTRAINT "deliveries_agent_id_fkey"
  FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_batches" ADD COLUMN "delivery_id" TEXT;

ALTER TABLE "delivery_batches"
  ADD CONSTRAINT "delivery_batches_delivery_id_fkey"
  FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "delivery_batches_delivery_id_idx" ON "delivery_batches"("delivery_id");

-- Создаём поставку №1 для каждого существующего заказа и привязываем к ней его партии
INSERT INTO "deliveries" ("id", "purchase_order_id", "delivery_number", "agent_id", "created_at", "updated_at")
SELECT md5(random()::text || clock_timestamp()::text) || '-' || md5(random()::text) || '-' || md5(random()::text),
       po."id",
       1,
       po."agent_id",
       CURRENT_TIMESTAMP,
       CURRENT_TIMESTAMP
FROM "purchase_orders" po;

UPDATE "delivery_batches" db
SET "delivery_id" = d."id"
FROM "deliveries" d
WHERE d."purchase_order_id" = db."purchase_order_id"
  AND d."delivery_number" = 1
  AND db."delivery_id" IS NULL;
