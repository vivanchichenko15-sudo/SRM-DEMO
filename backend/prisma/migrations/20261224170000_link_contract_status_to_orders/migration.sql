-- Единый сквозной статус договора: перенос статусов договоров в заказы на закупку

-- Нормализация устаревших статусов договора в заказах
UPDATE "purchase_orders"
SET "contract_status" = 'in_progress'
WHERE "contract_status" = 'preparing';

UPDATE "purchase_orders"
SET "contract_status" = 'signed'
WHERE "contract_status" = 'registered_eis';

-- Перенос текущего статуса договора в связанные заказы
UPDATE "purchase_orders" po
SET "contract_status" = COALESCE(
  (SELECT c."status" FROM "contracts" c WHERE c."part_list_id" = po."part_list_id" LIMIT 1),
  (SELECT c."status" FROM "contracts" c WHERE c."quotation_id" = po."quotation_id" LIMIT 1),
  po."contract_status"
)
WHERE EXISTS (
  SELECT 1 FROM "contracts" c
  WHERE (po."part_list_id" IS NOT NULL AND c."part_list_id" = po."part_list_id")
     OR (po."quotation_id" IS NOT NULL AND c."quotation_id" = po."quotation_id")
);
