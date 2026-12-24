CREATE TABLE "agents" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(300) NOT NULL,
    "contact_person" VARCHAR(200),
    "email" VARCHAR(200),
    "phone" VARCHAR(50),
    "address" TEXT,
    "rating" DECIMAL(3,2),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agents_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "purchase_orders"
ADD COLUMN "procurement_id" VARCHAR(100),
ADD COLUMN "procedure_number" VARCHAR(100),
ADD COLUMN "agent_id" TEXT,
ADD COLUMN "delivery_term" VARCHAR(200);

CREATE INDEX "purchase_orders_agent_id_idx" ON "purchase_orders"("agent_id");

ALTER TABLE "purchase_orders"
ADD CONSTRAINT "purchase_orders_agent_id_fkey"
FOREIGN KEY ("agent_id") REFERENCES "agents"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
