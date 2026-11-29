CREATE TABLE "ProfilePhoto" (
    "userId" UUID NOT NULL,
    "bytes" BYTEA NOT NULL,
    CONSTRAINT "ProfilePhoto_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "ProfilePhoto_bytes_check" CHECK (octet_length("bytes") BETWEEN 1 AND 65536),
    CONSTRAINT "ProfilePhoto_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
