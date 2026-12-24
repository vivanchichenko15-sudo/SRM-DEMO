-- DropIndex
DROP INDEX "purchase_orders_agent_id_idx";

-- AlterTable
ALTER TABLE "part_list_lines" ADD COLUMN     "spec_quantity_per_instance" DECIMAL(15,4);

-- AlterTable
ALTER TABLE "waves" ADD COLUMN     "is_supplementary" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "model_item_exclusions" (
    "id" TEXT NOT NULL,
    "model_id" TEXT NOT NULL,
    "decimal_number" VARCHAR(200) NOT NULL,
    "revision" VARCHAR(50) NOT NULL DEFAULT '00',
    "reason" TEXT NOT NULL,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "model_item_exclusions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "model_spec_snapshots" (
    "id" TEXT NOT NULL,
    "model_id" TEXT NOT NULL,
    "source" VARCHAR(50) NOT NULL,
    "source_ref" TEXT,
    "items" JSONB NOT NULL,
    "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "model_spec_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "model_item_exclusions_model_id_decimal_number_revision_key" ON "model_item_exclusions"("model_id", "decimal_number", "revision");

-- CreateIndex
CREATE INDEX "model_spec_snapshots_model_id_captured_at_idx" ON "model_spec_snapshots"("model_id", "captured_at");

-- AddForeignKey
ALTER TABLE "model_item_exclusions" ADD CONSTRAINT "model_item_exclusions_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "model_spec_snapshots" ADD CONSTRAINT "model_spec_snapshots_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE CASCADE ON UPDATE CASCADE;
