-- Параметры решения (КК/УЛ) и способ закупки на уровне каждого КП

ALTER TABLE "quotations"
  ADD COLUMN "decision_type" VARCHAR(20),
  ADD COLUMN "procurement_method" VARCHAR(50);

-- Для уже зафиксированного решения переносим параметры на КП-победителя
UPDATE "quotations" q
SET "decision_type" = d."decision_type",
    "procurement_method" = d."procurement_method"
FROM "procurement_decisions" d
WHERE d."selected_quotation_id" = q."id";
