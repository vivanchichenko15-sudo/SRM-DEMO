-- Логика закупок: типы Part List, решение КК/УЛ, треки и сроки заказа, партии агента

ALTER TABLE "suppliers"
  ADD COLUMN "country" VARCHAR(100),
  ADD COLUMN "is_foreign" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "part_lists"
  ADD COLUMN "type_hint" VARCHAR(30),
  ADD COLUMN "selected_quotation_id" TEXT,
  ADD COLUMN "approved_at" TIMESTAMP(3),
  ADD COLUMN "approved_by_id" TEXT,
  ADD COLUMN "approval_comment" TEXT;

ALTER TABLE "part_lists"
  ADD CONSTRAINT "part_lists_selected_quotation_id_fkey"
  FOREIGN KEY ("selected_quotation_id") REFERENCES "quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "part_lists"
  ADD CONSTRAINT "part_lists_approved_by_id_fkey"
  FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "procurement_decisions" (
  "id" TEXT NOT NULL,
  "part_list_id" TEXT NOT NULL,
  "selected_quotation_id" TEXT NOT NULL,
  "decision_type" VARCHAR(20) NOT NULL,
  "procurement_method" VARCHAR(50),
  "basis" TEXT,
  "nmcd_amount" DECIMAL(15,2),
  "currency" VARCHAR(10) NOT NULL DEFAULT 'RUB',
  "protocol_number" VARCHAR(100),
  "protocol_date" DATE,
  "decision_date" DATE,
  "approved_amount" DECIMAL(15,2),
  "comment" TEXT,
  "document_id" TEXT,
  "created_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "procurement_decisions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "procurement_decisions_part_list_id_key" ON "procurement_decisions"("part_list_id");

ALTER TABLE "procurement_decisions"
  ADD CONSTRAINT "procurement_decisions_part_list_id_fkey"
  FOREIGN KEY ("part_list_id") REFERENCES "part_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "procurement_decisions"
  ADD CONSTRAINT "procurement_decisions_selected_quotation_id_fkey"
  FOREIGN KEY ("selected_quotation_id") REFERENCES "quotations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "procurement_decisions"
  ADD CONSTRAINT "procurement_decisions_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "purchase_orders"
  ADD COLUMN "decision_id" TEXT,
  ADD COLUMN "external_cs_status" VARCHAR(50) NOT NULL DEFAULT 'not_started',
  ADD COLUMN "contract_status" VARCHAR(50) NOT NULL DEFAULT 'not_started',
  ADD COLUMN "production_status" VARCHAR(50) NOT NULL DEFAULT 'not_started',
  ADD COLUMN "logistics_status" VARCHAR(50) NOT NULL DEFAULT 'awaiting_shipment',
  ADD COLUMN "acceptance_status" VARCHAR(50) NOT NULL DEFAULT 'not_arrived',
  ADD COLUMN "is_closed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "closed_at" TIMESTAMP(3),
  ADD COLUMN "pause_reason" TEXT,
  ADD COLUMN "initiation_date" DATE,
  ADD COLUMN "planned_contract_date" DATE,
  ADD COLUMN "results_date" DATE,
  ADD COLUMN "protocol_date" DATE,
  ADD COLUMN "eis_protocol_date" DATE,
  ADD COLUMN "eis_contract_date" DATE,
  ADD COLUMN "contract_date" DATE,
  ADD COLUMN "production_start_date" DATE,
  ADD COLUMN "production_end_date" DATE,
  ADD COLUMN "payment_due_date" DATE,
  ADD COLUMN "payment_date" DATE,
  ADD COLUMN "acceptance_date" DATE;

ALTER TABLE "purchase_orders"
  ADD CONSTRAINT "purchase_orders_decision_id_fkey"
  FOREIGN KEY ("decision_id") REFERENCES "procurement_decisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "purchase_order_status_history"
  ADD COLUMN "track" VARCHAR(30) NOT NULL DEFAULT 'main',
  ADD COLUMN "stage_code" VARCHAR(50),
  ADD COLUMN "event_date" DATE,
  ADD COLUMN "planned_date" DATE,
  ADD COLUMN "source" VARCHAR(20) NOT NULL DEFAULT 'system',
  ADD COLUMN "document_id" TEXT;

CREATE TABLE "agent_batches" (
  "id" TEXT NOT NULL,
  "agent_id" TEXT NOT NULL,
  "number" VARCHAR(100) NOT NULL,
  "status" VARCHAR(50) NOT NULL DEFAULT 'forming',
  "ship_date" DATE,
  "eta_date" DATE,
  "arrival_date" DATE,
  "tracking_number" VARCHAR(200),
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "agent_batches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "agent_batches_agent_id_number_key" ON "agent_batches"("agent_id", "number");

ALTER TABLE "agent_batches"
  ADD CONSTRAINT "agent_batches_agent_id_fkey"
  FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "agent_batch_orders" (
  "id" TEXT NOT NULL,
  "agent_batch_id" TEXT NOT NULL,
  "purchase_order_id" TEXT NOT NULL,
  "notes" TEXT,
  "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_batch_orders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "agent_batch_orders_agent_batch_id_purchase_order_id_key"
  ON "agent_batch_orders"("agent_batch_id", "purchase_order_id");

CREATE INDEX "agent_batch_orders_purchase_order_id_idx" ON "agent_batch_orders"("purchase_order_id");

ALTER TABLE "agent_batch_orders"
  ADD CONSTRAINT "agent_batch_orders_agent_batch_id_fkey"
  FOREIGN KEY ("agent_batch_id") REFERENCES "agent_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "agent_batch_orders"
  ADD CONSTRAINT "agent_batch_orders_purchase_order_id_fkey"
  FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "agent_batch_items" (
  "id" TEXT NOT NULL,
  "agent_batch_id" TEXT NOT NULL,
  "purchase_order_item_id" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  CONSTRAINT "agent_batch_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "agent_batch_items_agent_batch_id_purchase_order_item_id_key"
  ON "agent_batch_items"("agent_batch_id", "purchase_order_item_id");

ALTER TABLE "agent_batch_items"
  ADD CONSTRAINT "agent_batch_items_agent_batch_id_fkey"
  FOREIGN KEY ("agent_batch_id") REFERENCES "agent_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "agent_batch_items"
  ADD CONSTRAINT "agent_batch_items_purchase_order_item_id_fkey"
  FOREIGN KEY ("purchase_order_item_id") REFERENCES "purchase_order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_batches"
  ADD COLUMN "agent_batch_id" TEXT;

ALTER TABLE "delivery_batches"
  ADD CONSTRAINT "delivery_batches_agent_batch_id_fkey"
  FOREIGN KEY ("agent_batch_id") REFERENCES "agent_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
