CREATE TABLE "Sale" (
  "movementId" TEXT PRIMARY KEY REFERENCES "Movement"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "unit" "HarvestUnit" NOT NULL,
  "quantityMilli" BIGINT NOT NULL CHECK ("quantityMilli" BETWEEN 1 AND 1000000000),
  "unitGrams" INTEGER,
  "priceCents" BIGINT NOT NULL CHECK ("priceCents" BETWEEN 1 AND 99999999999),
  "confirmedShortage" BOOLEAN NOT NULL,
  CHECK (("unit" IN ('saco','caixa') AND "quantityMilli" % 1000 = 0 AND "unitGrams" IS NOT NULL AND "unitGrams" BETWEEN 1 AND 1000000)
      OR ("unit" IN ('kg','t') AND "unitGrams" IS NULL))
);
