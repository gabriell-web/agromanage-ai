BEGIN;
CREATE TYPE "InvitationStatus" AS ENUM ('pending', 'accepted', 'declined', 'cancelled', 'expired');
CREATE TABLE "FarmInvitation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "farmId" TEXT NOT NULL REFERENCES "Farm"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "senderId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "email" VARCHAR(254) NOT NULL,
    "role" "FarmRole" NOT NULL DEFAULT 'reader',
    "status" "InvitationStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "FarmInvitation_pending_key" ON "FarmInvitation"("farmId", "email") WHERE "status" = 'pending';
CREATE INDEX "FarmInvitation_email_status_expiresAt_idx" ON "FarmInvitation"("email", "status", "expiresAt");
CREATE INDEX "FarmInvitation_farmId_status_idx" ON "FarmInvitation"("farmId", "status");
COMMIT;
