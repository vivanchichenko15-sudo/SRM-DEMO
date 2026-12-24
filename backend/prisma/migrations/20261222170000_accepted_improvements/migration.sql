-- Принятые улучшения: безопасный импорт, workflow изменений, сроки поставки, версионность документов

ALTER TABLE "items"
  ADD COLUMN "link_manual" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "is_manual" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "suppliers"
  ADD COLUMN "lead_time_days" INTEGER;

ALTER TABLE "notifications"
  ADD COLUMN "dedupe_key" VARCHAR(300);

CREATE UNIQUE INDEX "notifications_dedupe_key_key" ON "notifications"("dedupe_key");

ALTER TABLE "model_spec_imports"
  ADD COLUMN "imported_by_id" TEXT,
  ADD COLUMN "snapshot" JSONB;

ALTER TABLE "model_spec_imports"
  ADD CONSTRAINT "model_spec_imports_imported_by_id_fkey"
  FOREIGN KEY ("imported_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "spec_change_reviews" (
  "id" TEXT NOT NULL,
  "model_id" TEXT NOT NULL,
  "change_key" VARCHAR(300) NOT NULL,
  "change_version" VARCHAR(100) NOT NULL,
  "decision" VARCHAR(20) NOT NULL,
  "comment" TEXT,
  "reviewed_by_id" TEXT,
  "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "spec_change_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "spec_change_reviews_model_id_change_key_change_version_key"
  ON "spec_change_reviews"("model_id", "change_key", "change_version");

CREATE INDEX "spec_change_reviews_model_id_idx" ON "spec_change_reviews"("model_id");

ALTER TABLE "spec_change_reviews"
  ADD CONSTRAINT "spec_change_reviews_model_id_fkey"
  FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "spec_change_reviews"
  ADD CONSTRAINT "spec_change_reviews_reviewed_by_id_fkey"
  FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "document_versions" (
  "id" TEXT NOT NULL,
  "entity_type" VARCHAR(30) NOT NULL,
  "entity_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "snapshot" JSONB NOT NULL,
  "reason" VARCHAR(500),
  "created_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "document_versions_entity_type_entity_id_version_key"
  ON "document_versions"("entity_type", "entity_id", "version");

CREATE INDEX "document_versions_entity_type_entity_id_idx"
  ON "document_versions"("entity_type", "entity_id");

ALTER TABLE "document_versions"
  ADD CONSTRAINT "document_versions_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
