-- DropForeignKey
ALTER TABLE "batch_items" DROP CONSTRAINT "batch_items_item_id_fkey";

-- DropForeignKey
ALTER TABLE "purchase_order_items" DROP CONSTRAINT "purchase_order_items_item_id_fkey";

-- AlterTable
ALTER TABLE "batch_items" ADD COLUMN     "decimal_number" VARCHAR(200),
ADD COLUMN     "name" VARCHAR(500),
ADD COLUMN     "purchase_order_item_id" TEXT,
ALTER COLUMN "item_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "purchase_order_items" ADD COLUMN     "decimal_number" VARCHAR(200),
ADD COLUMN     "name" VARCHAR(500),
ADD COLUMN     "part_list_line_id" TEXT,
ADD COLUMN     "revision" VARCHAR(50),
ADD COLUMN     "unit_price" DECIMAL(15,2),
ALTER COLUMN "item_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "purchase_orders" ADD COLUMN     "currency" VARCHAR(10) NOT NULL DEFAULT 'RUB',
ADD COLUMN     "part_list_id" TEXT,
ADD COLUMN     "supplier_id" TEXT,
ADD COLUMN     "total_amount" DECIMAL(15,2);

-- AlterTable
ALTER TABLE "quotation_items" ADD COLUMN     "part_list_line_id" TEXT;

-- AlterTable
ALTER TABLE "quotations" ADD COLUMN     "part_list_id" TEXT,
ADD COLUMN     "quote_request_id" TEXT;

-- CreateTable
CREATE TABLE "part_lists" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "model_id" TEXT NOT NULL,
    "wave_id" TEXT,
    "number" VARCHAR(100) NOT NULL,
    "batch_size" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(50) NOT NULL DEFAULT 'draft',
    "deadline" DATE,
    "notes" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "part_lists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "part_list_lines" (
    "id" TEXT NOT NULL,
    "part_list_id" TEXT NOT NULL,
    "source_type" VARCHAR(20) NOT NULL,
    "source_id" TEXT,
    "source_path" VARCHAR(1000),
    "decimal_number" VARCHAR(200) NOT NULL,
    "name" VARCHAR(500) NOT NULL,
    "revision" VARCHAR(50),
    "item_type" VARCHAR(100),
    "material" VARCHAR(300),
    "finish" VARCHAR(300),
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "comment" TEXT,
    "sort_order" INTEGER,
    "selected_quotation_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "part_list_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_requests" (
    "id" TEXT NOT NULL,
    "part_list_id" TEXT NOT NULL,
    "number" VARCHAR(100) NOT NULL,
    "deadline" DATE,
    "status" VARCHAR(50) NOT NULL DEFAULT 'sent',
    "notes" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quote_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_request_recipients" (
    "id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'sent',
    "sent_at" TIMESTAMP(3),
    "responded_at" TIMESTAMP(3),
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quote_request_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procurement_files" (
    "id" TEXT NOT NULL,
    "part_list_id" TEXT,
    "quote_request_id" TEXT,
    "quotation_id" TEXT,
    "purchase_order_id" TEXT,
    "kind" VARCHAR(50) NOT NULL DEFAULT 'other',
    "file_name" VARCHAR(255) NOT NULL,
    "original_name" VARCHAR(500) NOT NULL,
    "mime_type" VARCHAR(200) NOT NULL,
    "size" INTEGER NOT NULL DEFAULT 0,
    "path" VARCHAR(500) NOT NULL,
    "uploaded_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "procurement_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_status_history" (
    "id" TEXT NOT NULL,
    "purchase_order_id" TEXT NOT NULL,
    "status" VARCHAR(50) NOT NULL,
    "comment" TEXT,
    "changed_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quote_request_recipients_request_id_supplier_id_key" ON "quote_request_recipients"("request_id", "supplier_id");

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_part_list_id_fkey" FOREIGN KEY ("part_list_id") REFERENCES "part_lists"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_quote_request_id_fkey" FOREIGN KEY ("quote_request_id") REFERENCES "quote_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_part_list_line_id_fkey" FOREIGN KEY ("part_list_line_id") REFERENCES "part_list_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_part_list_id_fkey" FOREIGN KEY ("part_list_id") REFERENCES "part_lists"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_part_list_line_id_fkey" FOREIGN KEY ("part_list_line_id") REFERENCES "part_list_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_items" ADD CONSTRAINT "batch_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_items" ADD CONSTRAINT "batch_items_purchase_order_item_id_fkey" FOREIGN KEY ("purchase_order_item_id") REFERENCES "purchase_order_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_lists" ADD CONSTRAINT "part_lists_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_lists" ADD CONSTRAINT "part_lists_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_lists" ADD CONSTRAINT "part_lists_wave_id_fkey" FOREIGN KEY ("wave_id") REFERENCES "waves"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_lists" ADD CONSTRAINT "part_lists_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_list_lines" ADD CONSTRAINT "part_list_lines_part_list_id_fkey" FOREIGN KEY ("part_list_id") REFERENCES "part_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_list_lines" ADD CONSTRAINT "part_list_lines_selected_quotation_id_fkey" FOREIGN KEY ("selected_quotation_id") REFERENCES "quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_part_list_id_fkey" FOREIGN KEY ("part_list_id") REFERENCES "part_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_request_recipients" ADD CONSTRAINT "quote_request_recipients_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "quote_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_request_recipients" ADD CONSTRAINT "quote_request_recipients_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_files" ADD CONSTRAINT "procurement_files_part_list_id_fkey" FOREIGN KEY ("part_list_id") REFERENCES "part_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_files" ADD CONSTRAINT "procurement_files_quote_request_id_fkey" FOREIGN KEY ("quote_request_id") REFERENCES "quote_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_files" ADD CONSTRAINT "procurement_files_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_files" ADD CONSTRAINT "procurement_files_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_status_history" ADD CONSTRAINT "purchase_order_status_history_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
