BEGIN;
ALTER TABLE "Movement" ADD COLUMN "initialPaidCents" BIGINT
 CHECK ("initialPaidCents" IS NULL OR ("type" = 'despesa' AND "initialPaidCents" BETWEEN 0 AND "amountCents"));
CREATE TABLE "ExpensePayment" (
 "id" TEXT PRIMARY KEY,
 "movementId" TEXT NOT NULL REFERENCES "Movement"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "authorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "date" DATE NOT NULL,
 "amountCents" BIGINT NOT NULL CHECK ("amountCents" > 0),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ExpensePayment_movementId_date_idx" ON "ExpensePayment"("movementId","date");
COMMIT;
