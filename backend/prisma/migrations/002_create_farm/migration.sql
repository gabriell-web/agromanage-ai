CREATE TABLE "Farm" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "crop" VARCHAR(80) NOT NULL,
    "municipality" VARCHAR(80) NOT NULL,
    "description" VARCHAR(100),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Farm_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Farm_ownerId_fkey" FOREIGN KEY ("ownerId")
        REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "Farm_ownerId_createdAt_idx" ON "Farm"("ownerId", "createdAt");
