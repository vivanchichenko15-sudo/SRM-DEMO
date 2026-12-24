ALTER TABLE "items"
  ADD COLUMN "original_subnode_id" TEXT,
  ADD COLUMN "original_path_key" TEXT;

ALTER TABLE "items"
  ADD CONSTRAINT "items_original_subnode_id_fkey"
  FOREIGN KEY ("original_subnode_id") REFERENCES "subnodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
