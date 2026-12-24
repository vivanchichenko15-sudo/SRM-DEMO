ALTER TABLE "delivery_batches" ADD COLUMN "manual_weight" DECIMAL(20, 6);

ALTER TABLE "agent_batches" ADD COLUMN "manual_weight" DECIMAL(20, 6);

ALTER TABLE "purchase_orders" ADD COLUMN "quotation_total_dismissed" BOOLEAN NOT NULL DEFAULT false;
