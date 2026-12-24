ALTER TABLE "quotations" ADD COLUMN "currency_rate" DECIMAL(15,4);

UPDATE "quotations" AS q
SET "currency_rate" = CASE
  WHEN UPPER(q."currency") = 'RUB' THEN 1
  ELSE COALESCE(
    (
      SELECT NULLIF((s."value" -> 'rates' ->> UPPER(q."currency"))::numeric, 0)
      FROM "app_settings" AS s
      WHERE s."key" = 'currency-rates'
    ),
    CASE UPPER(q."currency")
      WHEN 'USD' THEN 80
      WHEN 'EUR' THEN 95
      WHEN 'CNY' THEN 12
      ELSE 1
    END
  )
END
WHERE q."currency_rate" IS NULL;
