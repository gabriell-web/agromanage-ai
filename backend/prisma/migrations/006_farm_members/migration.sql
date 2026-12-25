BEGIN;
CREATE TYPE "FarmRole" AS ENUM ('reader', 'contributor');

CREATE TABLE "FarmMember" (
    "farmId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "FarmRole" NOT NULL DEFAULT 'reader',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "FarmMember_pkey" PRIMARY KEY ("farmId", "userId"),
    CONSTRAINT "FarmMember_farmId_fkey" FOREIGN KEY ("farmId")
        REFERENCES "Farm"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FarmMember_userId_fkey" FOREIGN KEY ("userId")
        REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "FarmMember_userId_revokedAt_idx" ON "FarmMember"("userId", "revokedAt");
COMMIT;
