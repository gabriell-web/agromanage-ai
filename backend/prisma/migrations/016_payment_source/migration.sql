BEGIN;
CREATE TYPE "PaymentSource" AS ENUM ('FARM', 'PERSONAL');

-- NULL preserves payments whose source was not recorded.
ALTER TABLE "Movement"
  ADD COLUMN "initialSource" "PaymentSource",
  ADD COLUMN "initialPayerId" TEXT REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Movement_initial_source_check" CHECK (
    ("initialSource" IS NULL AND "initialPayerId" IS NULL) OR
    ("initialSource" IS NOT NULL AND COALESCE("initialPaidCents", 0) > 0
      AND ("initialSource" = 'PERSONAL') = ("initialPayerId" IS NOT NULL))
  );

ALTER TABLE "ExpensePayment"
  ADD COLUMN "source" "PaymentSource",
  ADD COLUMN "payerId" TEXT REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "ExpensePayment_source_check" CHECK (
    ("source" IS NULL AND "payerId" IS NULL) OR
    ("source" IS NOT NULL AND ("source" = 'PERSONAL') = ("payerId" IS NOT NULL))
  );
COMMIT;
