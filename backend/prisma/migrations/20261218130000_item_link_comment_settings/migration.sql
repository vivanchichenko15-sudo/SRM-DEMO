ALTER TABLE "items"
  ADD COLUMN "link" TEXT,
  ADD COLUMN "comment" TEXT;

CREATE TABLE "app_settings" (
  "key" VARCHAR(100) NOT NULL,
  "value" JSONB NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key")
);
