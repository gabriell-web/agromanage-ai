CREATE TABLE "ProfilePhoto" (
    "userId" TEXT NOT NULL,
    "jpeg" BYTEA NOT NULL,
    CONSTRAINT "ProfilePhoto_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "ProfilePhoto_size" CHECK (octet_length("jpeg") BETWEEN 1 AND 90000),
    CONSTRAINT "ProfilePhoto_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);
