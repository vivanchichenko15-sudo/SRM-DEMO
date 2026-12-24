ALTER TABLE "projects" ADD COLUMN "start_date" DATE;

ALTER TABLE "nodes"
  ADD COLUMN "code" VARCHAR(200),
  ADD COLUMN "revision" VARCHAR(50),
  ADD COLUMN "item_type" VARCHAR(100),
  ADD COLUMN "material" VARCHAR(300),
  ADD COLUMN "finish" VARCHAR(300),
  ADD COLUMN "revision_status" VARCHAR(100),
  ADD COLUMN "revision_applicability" VARCHAR(100),
  ADD COLUMN "quantity" INTEGER,
  ADD COLUMN "unit_mass" DECIMAL(30, 15),
  ADD COLUMN "assembly_mass" DECIMAL(30, 15),
  ADD COLUMN "is_composite" BOOLEAN,
  ADD COLUMN "overall_length" DECIMAL(30, 15),
  ADD COLUMN "overall_width" DECIMAL(30, 15),
  ADD COLUMN "overall_height" DECIMAL(30, 15),
  ADD COLUMN "last_modified_at" TIMESTAMP(3),
  ADD COLUMN "level" INTEGER,
  ADD COLUMN "sort_order" INTEGER;

ALTER TABLE "subnodes"
  ADD COLUMN "parent_id" TEXT,
  ADD COLUMN "revision" VARCHAR(50),
  ADD COLUMN "item_type" VARCHAR(100),
  ADD COLUMN "material" VARCHAR(300),
  ADD COLUMN "finish" VARCHAR(300),
  ADD COLUMN "revision_status" VARCHAR(100),
  ADD COLUMN "revision_applicability" VARCHAR(100),
  ADD COLUMN "quantity" INTEGER,
  ADD COLUMN "unit_mass" DECIMAL(30, 15),
  ADD COLUMN "assembly_mass" DECIMAL(30, 15),
  ADD COLUMN "is_composite" BOOLEAN,
  ADD COLUMN "overall_length" DECIMAL(30, 15),
  ADD COLUMN "overall_width" DECIMAL(30, 15),
  ADD COLUMN "overall_height" DECIMAL(30, 15),
  ADD COLUMN "last_modified_at" TIMESTAMP(3),
  ADD COLUMN "level" INTEGER,
  ADD COLUMN "sort_order" INTEGER;

ALTER TABLE "subnodes"
  ADD CONSTRAINT "subnodes_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "subnodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "items"
  ALTER COLUMN "material" TYPE VARCHAR(300),
  ALTER COLUMN "finish" TYPE VARCHAR(300),
  ALTER COLUMN "item_type" TYPE VARCHAR(100),
  ALTER COLUMN "status" TYPE VARCHAR(100),
  ADD COLUMN "revision_applicability" VARCHAR(100),
  ADD COLUMN "unit_mass" DECIMAL(30, 15),
  ADD COLUMN "assembly_mass" DECIMAL(30, 15),
  ADD COLUMN "is_composite" BOOLEAN,
  ADD COLUMN "overall_length" DECIMAL(30, 15),
  ADD COLUMN "overall_width" DECIMAL(30, 15),
  ADD COLUMN "overall_height" DECIMAL(30, 15),
  ADD COLUMN "last_modified_at" TIMESTAMP(3),
  ADD COLUMN "level" INTEGER,
  ADD COLUMN "sort_order" INTEGER;
