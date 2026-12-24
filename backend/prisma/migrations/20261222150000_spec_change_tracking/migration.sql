-- AlterTable
ALTER TABLE "items" ADD COLUMN "uploaded_at" TIMESTAMP(3);
UPDATE "items" SET "uploaded_at" = "created_at" WHERE "uploaded_at" IS NULL;
ALTER TABLE "items" ALTER COLUMN "uploaded_at" SET NOT NULL;
ALTER TABLE "items" ALTER COLUMN "uploaded_at" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "items" ADD COLUMN "change_type" VARCHAR(50);
ALTER TABLE "items" ADD COLUMN "previous_revision" VARCHAR(50);
ALTER TABLE "items" ADD COLUMN "change_reason" VARCHAR(500);
ALTER TABLE "items" ADD COLUMN "change_details" JSONB;
ALTER TABLE "items" ADD COLUMN "changed_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "model_spec_imports" (
    "id" TEXT NOT NULL,
    "model_id" TEXT NOT NULL,
    "file_name" VARCHAR(500),
    "source_sheet" VARCHAR(200),
    "imported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stats" JSONB,
    "changes" JSONB,

    CONSTRAINT "model_spec_imports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "model_spec_imports_model_id_imported_at_idx" ON "model_spec_imports"("model_id", "imported_at");

-- AddForeignKey
ALTER TABLE "model_spec_imports" ADD CONSTRAINT "model_spec_imports_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE CASCADE ON UPDATE CASCADE;
