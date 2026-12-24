-- AlterTable
ALTER TABLE "part_list_lines" ADD COLUMN     "safety_factor" DECIMAL(10,4) NOT NULL DEFAULT 1,
ADD COLUMN     "total_quantity" INTEGER NOT NULL DEFAULT 0;

UPDATE "part_list_lines" SET "total_quantity" = "quantity";

-- AlterTable
ALTER TABLE "procurement_files" ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "quote_request_recipients" ADD COLUMN     "quotation_id" TEXT;

-- AddForeignKey
ALTER TABLE "quote_request_recipients" ADD CONSTRAINT "quote_request_recipients_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
