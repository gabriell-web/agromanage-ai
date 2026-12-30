BEGIN;
CREATE TABLE "LoginSession" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL,
  "lastActiveAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "mfa" TEXT CHECK ("mfa" IN ('pending','verified')),
  "metadata" TEXT
);
CREATE INDEX "LoginSession_userId_idx" ON "LoginSession" ("userId");
CREATE INDEX "LoginSession_expiresAt_idx" ON "LoginSession" ("expiresAt");
COMMIT;
