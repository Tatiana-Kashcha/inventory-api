-- CreateTable
CREATE TABLE "Product" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "nameLower" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "skuLower" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "balanceThousandths" BIGINT NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Product_skuLower_key" ON "Product"("skuLower");
