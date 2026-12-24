-- Синхронизация строк Part List с выбранным КП-победителем

UPDATE "part_lists" pl
SET "selected_quotation_id" = d."selected_quotation_id"
FROM "procurement_decisions" d
WHERE d."part_list_id" = pl."id"
  AND pl."selected_quotation_id" IS NULL;

UPDATE "part_list_lines" l
SET "selected_quotation_id" = COALESCE(pl."selected_quotation_id", d."selected_quotation_id")
FROM "part_lists" pl
LEFT JOIN "procurement_decisions" d ON d."part_list_id" = pl."id"
WHERE l."part_list_id" = pl."id"
  AND COALESCE(pl."selected_quotation_id", d."selected_quotation_id") IS NOT NULL
  AND l."selected_quotation_id" IS DISTINCT FROM COALESCE(pl."selected_quotation_id", d."selected_quotation_id");
