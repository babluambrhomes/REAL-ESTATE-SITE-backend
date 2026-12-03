-- CreateTable
CREATE TABLE "platforms" (
    "id" UUID NOT NULL,
    "singleton_key" TEXT NOT NULL DEFAULT 'MAIN',
    "name" TEXT NOT NULL,
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platforms_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "platforms_singleton_key_key" ON "platforms"("singleton_key");

-- CreateIndex
CREATE UNIQUE INDEX "platforms_owner_id_key" ON "platforms"("owner_id");

-- AddCheckConstraint
ALTER TABLE "platforms" ADD CONSTRAINT "platforms_singleton_key_check" CHECK ("singleton_key" = 'MAIN');

-- AddForeignKey
ALTER TABLE "platforms" ADD CONSTRAINT "platforms_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
