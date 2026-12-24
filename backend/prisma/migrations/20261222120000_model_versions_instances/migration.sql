-- CreateTable
CREATE TABLE "model_generations" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "model_generations_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "models" ADD COLUMN "generation_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "model_generations_project_id_code_key" ON "model_generations"("project_id", "code");

-- CreateIndex
CREATE INDEX "model_generations_project_id_idx" ON "model_generations"("project_id");

-- AddForeignKey
ALTER TABLE "model_generations" ADD CONSTRAINT "model_generations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migrate existing models into "generation -> version" structure
DO $$
DECLARE
    r RECORD;
    v_digits TEXT;
    v_gen_code TEXT;
    v_version_code TEXT;
    v_gen_id TEXT;
    v_gen_name TEXT;
BEGIN
    FOR r IN
        SELECT m.id, m.project_id, m.code, p.code AS project_code
        FROM "models" m
        JOIN "projects" p ON p.id = m.project_id
        ORDER BY m.created_at ASC
    LOOP
        v_digits := regexp_replace(COALESCE(r.code, ''), '[^0-9.]+', '', 'g');
        v_digits := ltrim(v_digits, '.');
        v_gen_code := split_part(v_digits, '.', 1);
        v_version_code := split_part(v_digits, '.', 2);
        IF v_gen_code = '' THEN
            v_gen_code := '1';
        END IF;
        IF v_version_code = '' THEN
            v_version_code := '1';
        END IF;

        SELECT id INTO v_gen_id
        FROM "model_generations"
        WHERE project_id = r.project_id AND code = v_gen_code
        LIMIT 1;

        IF v_gen_id IS NULL THEN
            v_gen_id := gen_random_uuid()::text;
            v_gen_name := 'Модель ' || r.project_code || v_gen_code;
            INSERT INTO "model_generations" (id, project_id, code, name, created_at, updated_at)
            VALUES (v_gen_id, r.project_id, v_gen_code, v_gen_name, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
        END IF;

        UPDATE "models"
        SET generation_id = v_gen_id, code = v_version_code
        WHERE id = r.id;
    END LOOP;
END $$;

-- Restore uniqueness at version level
DROP INDEX "models_code_key";
ALTER TABLE "models" ALTER COLUMN "generation_id" SET NOT NULL;
CREATE UNIQUE INDEX "models_generation_id_code_key" ON "models"("generation_id", "code");
ALTER TABLE "models" ADD CONSTRAINT "models_generation_id_fkey" FOREIGN KEY ("generation_id") REFERENCES "model_generations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "model_instances" (
    "id" TEXT NOT NULL,
    "version_id" TEXT NOT NULL,
    "wave_id" TEXT,
    "code" VARCHAR(20) NOT NULL,
    "serial" VARCHAR(100) NOT NULL,
    "serial_is_manual" BOOLEAN NOT NULL DEFAULT false,
    "status" VARCHAR(50) NOT NULL DEFAULT 'planned',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "model_instances_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "model_instances_serial_key" ON "model_instances"("serial");

-- CreateIndex
CREATE UNIQUE INDEX "model_instances_version_id_code_key" ON "model_instances"("version_id", "code");

-- CreateIndex
CREATE INDEX "model_instances_version_id_idx" ON "model_instances"("version_id");

-- CreateIndex
CREATE INDEX "model_instances_wave_id_idx" ON "model_instances"("wave_id");

-- AddForeignKey
ALTER TABLE "model_instances" ADD CONSTRAINT "model_instances_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "models"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "model_instances" ADD CONSTRAINT "model_instances_wave_id_fkey" FOREIGN KEY ("wave_id") REFERENCES "waves"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Create instances for existing regular waves (actual batch of instances)
DO $$
DECLARE
    rec_model RECORD;
    rec_wave RECORD;
    i INTEGER;
    v_counter INTEGER;
    v_code TEXT;
    v_serial TEXT;
BEGIN
    FOR rec_model IN
        SELECT md.id, md.code AS version_code, g.code AS gen_code, p.code AS project_code
        FROM "models" md
        JOIN "model_generations" g ON g.id = md.generation_id
        JOIN "projects" p ON p.id = md.project_id
        ORDER BY md.created_at ASC
    LOOP
        v_counter := 0;
        FOR rec_wave IN
            SELECT id, instances_count
            FROM "waves"
            WHERE model_id = rec_model.id AND is_supplementary = false
            ORDER BY wave_number ASC
        LOOP
            IF rec_wave.instances_count > 0 THEN
                FOR i IN 1..rec_wave.instances_count LOOP
                    v_counter := v_counter + 1;
                    v_code := lpad(v_counter::text, 3, '0');
                    v_serial := rec_model.project_code || rec_model.gen_code || '.' || rec_model.version_code || '-' || v_code;
                    INSERT INTO "model_instances" (id, version_id, wave_id, code, serial, serial_is_manual, status, created_at, updated_at)
                    VALUES (gen_random_uuid()::text, rec_model.id, rec_wave.id, v_code, v_serial, false, 'planned', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    ON CONFLICT DO NOTHING;
                END LOOP;
            END IF;
        END LOOP;
    END LOOP;
END $$;
