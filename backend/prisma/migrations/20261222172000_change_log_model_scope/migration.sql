ALTER TABLE "change_log"
  ADD COLUMN "model_id" TEXT;

CREATE INDEX "change_log_model_id_created_at_idx" ON "change_log"("model_id", "created_at");
