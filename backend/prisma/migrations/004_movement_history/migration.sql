BEGIN;
-- CreateTable
CREATE TABLE "MovementRevision" (
    "movementId" TEXT NOT NULL,
    "version" INTEGER NOT NULL CHECK ("version" > 0),
    "type" "MovementType" NOT NULL,
    "amountCents" BIGINT NOT NULL CHECK ("amountCents" BETWEEN 1 AND 99999999999),
    "date" DATE NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "description" VARCHAR(100),
    "changedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovementRevision_pkey" PRIMARY KEY ("movementId","version")
);

-- AddForeignKey
ALTER TABLE "MovementRevision" ADD CONSTRAINT "MovementRevision_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "Movement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
