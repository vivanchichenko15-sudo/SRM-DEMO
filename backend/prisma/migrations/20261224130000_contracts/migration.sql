-- Договоры: этап заключения договора, номер, дата получения и файлы (Excel/PDF)

CREATE TABLE "contracts" (
    "id" TEXT NOT NULL,
    "part_list_id" TEXT,
    "quotation_id" TEXT,
    "supplier_id" TEXT,
    "number" VARCHAR(100),
    "received_at" DATE,
    "status" VARCHAR(50) NOT NULL DEFAULT 'in_progress',
    "notes" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contracts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "contracts_part_list_id_key" ON "contracts"("part_list_id");
CREATE INDEX "contracts_supplier_id_idx" ON "contracts"("supplier_id");
CREATE INDEX "contracts_status_idx" ON "contracts"("status");

ALTER TABLE "contracts"
    ADD CONSTRAINT "contracts_part_list_id_fkey"
    FOREIGN KEY ("part_list_id") REFERENCES "part_lists"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "contracts"
    ADD CONSTRAINT "contracts_quotation_id_fkey"
    FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "contracts"
    ADD CONSTRAINT "contracts_supplier_id_fkey"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "contracts"
    ADD CONSTRAINT "contracts_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "procurement_files" ADD COLUMN "contract_id" TEXT;
CREATE INDEX "procurement_files_contract_id_idx" ON "procurement_files"("contract_id");

ALTER TABLE "procurement_files"
    ADD CONSTRAINT "procurement_files_contract_id_fkey"
    FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Создаём черновики договоров для Part List, по которым уже зафиксировано решение КК/УЛ
INSERT INTO "contracts" ("id", "part_list_id", "quotation_id", "supplier_id", "status", "created_at", "updated_at")
SELECT
    gen_random_uuid()::text,
    d."part_list_id",
    d."selected_quotation_id",
    q."supplier_id",
    'in_progress',
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "procurement_decisions" d
JOIN "quotations" q ON q."id" = d."selected_quotation_id"
LEFT JOIN "contracts" c ON c."part_list_id" = d."part_list_id"
WHERE c."id" IS NULL;
