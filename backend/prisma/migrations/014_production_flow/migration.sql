BEGIN;
ALTER TABLE "Harvest"
  ADD COLUMN "kind" VARCHAR(20) NOT NULL DEFAULT 'colheita' CHECK ("kind" IN ('colheita','perda','consumo','doacao','ajuste')),
  ADD COLUMN "reason" VARCHAR(120);
ALTER TABLE "Sale"
  ADD COLUMN "harvestId" TEXT REFERENCES "Harvest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "initialReceivedCents" BIGINT CHECK ("initialReceivedCents" >= 0),
  ADD COLUMN "buyer" VARCHAR(80),
  ADD COLUMN "dueDate" DATE;
CREATE UNIQUE INDEX "Sale_harvestId_key" ON "Sale"("harvestId");
CREATE TABLE "Receipt" (
  "id" TEXT PRIMARY KEY,
  "saleId" TEXT NOT NULL REFERENCES "Sale"("movementId") ON DELETE RESTRICT ON UPDATE CASCADE,
  "authorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "date" DATE NOT NULL,
  "amountCents" BIGINT NOT NULL CHECK ("amountCents" > 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Receipt_saleId_date_idx" ON "Receipt"("saleId", "date");
COMMIT;
