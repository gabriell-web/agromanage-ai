BEGIN;
CREATE TYPE "MovementType" AS ENUM ('receita', 'despesa');

CREATE TABLE "Movement" (
    "id" TEXT NOT NULL,
    "farmId" TEXT NOT NULL,
    "type" "MovementType" NOT NULL,
    "amountCents" BIGINT NOT NULL CHECK ("amountCents" BETWEEN 1 AND 99999999999),
    "date" DATE NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "description" VARCHAR(100),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Movement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Movement_farmId_fkey" FOREIGN KEY ("farmId")
        REFERENCES "Farm"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "Movement_farmId_date_createdAt_idx" ON "Movement"("farmId", "date", "createdAt");
COMMIT;
