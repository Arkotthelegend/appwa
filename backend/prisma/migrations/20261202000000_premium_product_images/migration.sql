CREATE TABLE "PremiumProductImage" (
    "productId" UUID NOT NULL,
    "bytes" BYTEA NOT NULL,
    CONSTRAINT "PremiumProductImage_pkey" PRIMARY KEY ("productId"),
    CONSTRAINT "PremiumProductImage_size_check" CHECK (octet_length("bytes") BETWEEN 1 AND 262144),
    CONSTRAINT "PremiumProductImage_productId_fkey" FOREIGN KEY ("productId")
        REFERENCES "PremiumProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
