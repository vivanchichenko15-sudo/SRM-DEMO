ALTER TABLE "purchase_orders" ADD COLUMN "customer" VARCHAR(300);
ALTER TABLE "purchase_orders" ADD COLUMN "team" VARCHAR(300);

UPDATE "purchase_orders" po
SET "customer" = p."customer"
FROM "part_lists" pl
JOIN "projects" p ON p."id" = pl."project_id"
WHERE po."part_list_id" = pl."id" AND po."customer" IS NULL;

UPDATE "purchase_orders" po
SET "team" = p."team"
FROM "part_lists" pl
JOIN "projects" p ON p."id" = pl."project_id"
WHERE po."part_list_id" = pl."id" AND po."team" IS NULL;
