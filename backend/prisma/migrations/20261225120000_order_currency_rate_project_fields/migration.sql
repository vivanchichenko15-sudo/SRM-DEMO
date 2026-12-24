ALTER TABLE "projects" ADD COLUMN "customer" VARCHAR(300);
ALTER TABLE "projects" ADD COLUMN "team" VARCHAR(500);

ALTER TABLE "purchase_orders" ADD COLUMN "currency_rate" DECIMAL(15, 4);

UPDATE "purchase_orders" po
SET "currency_rate" = COALESCE(q."currency_rate", CASE WHEN UPPER(po."currency") = 'RUB' THEN 1 ELSE NULL END)
FROM "quotations" q
WHERE po."quotation_id" = q."id" AND po."currency_rate" IS NULL;

UPDATE "purchase_orders"
SET "currency_rate" = 1
WHERE UPPER("currency") = 'RUB' AND "currency_rate" IS NULL;
