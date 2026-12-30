CREATE TYPE "HarvestUnit" AS ENUM ('saco','caixa','kg','t');
CREATE TABLE "Harvest" (
  "id" TEXT NOT NULL,
  "farmId" TEXT NOT NULL REFERENCES "Farm"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "authorId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "date" DATE NOT NULL,
  "unit" "HarvestUnit" NOT NULL,
  "quantityMilli" BIGINT NOT NULL,
  "unitGrams" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Harvest_pkey" PRIMARY KEY ("id"),
  CHECK ("quantityMilli" BETWEEN 1 AND 1000000000),
  CHECK (("unit" IN ('saco','caixa') AND "quantityMilli" % 1000 = 0 AND "unitGrams" IS NOT NULL AND "unitGrams" BETWEEN 1 AND 1000000)
      OR ("unit" IN ('kg','t') AND "unitGrams" IS NULL))
);
CREATE INDEX "Harvest_farmId_date_idx" ON "Harvest"("farmId","date");
