CREATE TABLE "FarmSplit" (
  "farmId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "shares" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FarmSplit_pkey" PRIMARY KEY ("farmId", "version"),
  CONSTRAINT "FarmSplit_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "Farm"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
