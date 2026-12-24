-- Агент поставки на уровне поставки (DeliveryBatch)

ALTER TABLE "delivery_batches" ADD COLUMN "agent_id" TEXT;

ALTER TABLE "delivery_batches"
  ADD CONSTRAINT "delivery_batches_agent_id_fkey"
  FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "delivery_batches_agent_id_idx" ON "delivery_batches"("agent_id");

-- Начальное заполнение агентом заказа
UPDATE "delivery_batches" db
SET "agent_id" = po."agent_id"
FROM "purchase_orders" po
WHERE db."purchase_order_id" = po."id"
  AND db."agent_id" IS NULL;
